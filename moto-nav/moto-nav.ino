// Motorcycle display, version 9: ESP32-C3 + 2.8" ILI9341 screen with XPT2046 touch.
// Pages: navigation, routes, music, ride, bike, settings. The corner button opens them all.
// Button on the case: press to turn the screen off or on, hold to switch off.
//
// The ride, traffic and songs are DEMO data. Later, a Bluetooth part will fill in the
// same `ride` and `song` values from the phone, and the pages stay as they are.
// In the simulator, type these in the Serial Monitor:
//   n  jump to just before the next turn       b  drop or restore the phone
//   t  show how long one picture takes
//
// Wiring (screen pin -> ESP32-C3 pin)
//   VCC -> 3V3     GND -> GND
//   SCK, T_CLK -> 4     SDO, T_DO -> 5     SDI, T_DIN -> 6
//   CS -> 7   DC -> 3   RESET -> 10   T_CS -> 1
//   Button -> 0 and GND, with a 10k resistor from 0 to 3V3
//   LED (the backlight) -> collector of an S8550 transistor. Its emitter goes to
//   3V3 and its base to pin 2 through 1k, with 10k from pin 2 to 3V3.
//   The backlight can draw more than a pin can safely give, so don't skip it.
//   In the simulator, LED goes straight to 3V3.

#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ILI9341.h>
#include <XPT2046_Touchscreen.h>
#include <Preferences.h>
#include <esp_sleep.h>
#include <Fonts/FreeSans9pt7b.h>
#include <Fonts/FreeSansBold9pt7b.h>
#include <Fonts/FreeSansBold12pt7b.h>
#include <Fonts/FreeSansBold18pt7b.h>
#include <Fonts/FreeSansBold24pt7b.h>
#include "route.h"  // roads and three routes, made by make-route.js

const int SCK_PIN = 4, MISO_PIN = 5, MOSI_PIN = 6;
const int BUTTON_PIN = 0, LIGHT_PIN = 2;
Adafruit_ILI9341 tft(7, 3, 10);  // CS, DC, RESET
XPT2046_Touchscreen touch(1);    // T_CS

// Raw touch readings at the screen edges. Every panel differs a little: tap
// the corners, read the Serial Monitor, and put your own numbers here.
const int RAW_LEFT = 200, RAW_RIGHT = 3900, RAW_TOP = 200, RAW_BOTTOM = 3900;
// Velxio mixes up across and down when the screen part is turned sideways.
// Set this to false on the real screen.
const bool SIMULATOR = true;
const uint32_t HOLD_MS = 2000;  // hold the button this long to switch off

struct Point { float x, y; };
enum Align { LEFT, CENTRE, RIGHT };
enum PageName { MENU, NAV, ROUTE_LIST, MUSIC, RIDE, BIKE, SETTINGS };
int page = NAV;

const GFXfont *SMALL = &FreeSans9pt7b, *SMALL_BOLD = &FreeSansBold9pt7b, *MEDIUM = &FreeSansBold12pt7b,
              *LARGE = &FreeSansBold18pt7b, *HUGE_FONT = &FreeSansBold24pt7b;

// ---------- Settings that survive switching off ----------
Preferences memory;
float sinceFuel = 0, sinceService = 0;  // km
int limitKmh = 50, tankKm = 300, serviceKm = 5000, brightness = 100, alertM = 100;
bool dayMode = false, speedWarning = true;

void loadSettings() {
  memory.begin("bike");
  sinceFuel = memory.getFloat("fuel", 0);
  sinceService = memory.getFloat("service", 0);
  limitKmh = memory.getInt("limit", 50);
  tankKm = memory.getInt("tank", 300);
  serviceKm = memory.getInt("every", 5000);
  brightness = memory.getInt("bright", 100);
  alertM = memory.getInt("alert", 100);
  dayMode = memory.getBool("day", false);
  speedWarning = memory.getBool("warn", true);
}
void saveSettings() {
  memory.putFloat("fuel", sinceFuel);
  memory.putFloat("service", sinceService);
  memory.putInt("limit", limitKmh);
  memory.putInt("tank", tankKm);
  memory.putInt("every", serviceKm);
  memory.putInt("bright", brightness);
  memory.putInt("alert", alertM);
  memory.putBool("day", dayMode);
  memory.putBool("warn", speedWarning);
}

// ---------- Colours ----------
constexpr uint16_t rgb(int r, int g, int b) { return (r & 0xF8) << 8 | (g & 0xFC) << 3 | b >> 3; }
const uint16_t WHITE = 0xFFFF, BLUE = rgb(10, 100, 210), ALARM = rgb(198, 40, 40);  // white goes on top of these
uint16_t BG, INK, PANEL, LINE, GREY, PICKED, STREET, MAIN, SEA, DONE, RED;          // these change with day and night
uint16_t FLOW[3];                                                                   // clear, slow and heavy traffic
void setColours() {
  BG = dayMode ? rgb(244, 246, 248) : rgb(11, 15, 20);
  INK = dayMode ? 0x0000 : WHITE;
  PANEL = dayMode ? WHITE : rgb(27, 34, 43);
  LINE = dayMode ? rgb(200, 206, 212) : rgb(50, 60, 72);
  GREY = dayMode ? rgb(75, 84, 94) : rgb(169, 180, 192);
  PICKED = dayMode ? rgb(160, 205, 255) : rgb(27, 63, 102);
  STREET = dayMode ? rgb(221, 226, 231) : rgb(45, 58, 71);
  MAIN = dayMode ? rgb(188, 197, 206) : rgb(72, 88, 104);
  SEA = dayMode ? rgb(169, 211, 240) : rgb(12, 33, 54);
  DONE = dayMode ? rgb(141, 152, 163) : rgb(86, 98, 112);
  RED = dayMode ? rgb(195, 20, 20) : rgb(255, 98, 87);
  FLOW[0] = dayMode ? BLUE : rgb(80, 170, 255);
  FLOW[1] = dayMode ? rgb(168, 95, 0) : rgb(255, 176, 32);
  FLOW[2] = RED;
}

// ---------- Drawing in strips ----------
// A full picture needs 150 KB, too much for this chip once Bluetooth is on.
// So each picture is drawn four times, and each time only one strip is kept.
const int STRIP_H = 60;
class Strip : public Adafruit_GFX {
 public:
  uint16_t pixels[320 * STRIP_H];
  int top = 0;  // screen row where this strip starts
  Strip() : Adafruit_GFX(320, 240) {}
  bool misses(int y1, int y2) { return y2 < top || y1 >= top + STRIP_H; }  // nothing to draw here
  void drawPixel(int16_t x, int16_t y, uint16_t c) override {
    y -= top;
    if (x >= 0 && x < 320 && y >= 0 && y < STRIP_H) pixels[y * 320 + x] = c;
  }
  void drawFastHLine(int16_t x, int16_t y, int16_t w, uint16_t c) override {
    y -= top;
    if (y < 0 || y >= STRIP_H) return;
    int end = min(320, x + w);
    for (int i = max(0, (int)x); i < end; i++) pixels[y * 320 + i] = c;
  }
  void drawFastVLine(int16_t x, int16_t y, int16_t h, uint16_t c) override { fillRect(x, y, 1, h, c); }
  void fillRect(int16_t x, int16_t y, int16_t w, int16_t h, uint16_t c) override {
    int end = min(top + STRIP_H, y + h);
    for (int row = max(top, (int)y); row < end; row++) drawFastHLine(x, row, w, c);
  }
};
Strip s;

void watchInputs();  // written further down. Called during slow jobs, so no tap is missed
void text(const String &t, int x, int y, const GFXfont *f, uint16_t c, Align align = LEFT) {
  watchInputs();
  if (s.misses(y - 80, y + 12)) return;
  int16_t bx, by;
  uint16_t w, h;
  s.setFont(f);
  s.setTextColor(c);
  s.setTextWrap(false);
  s.getTextBounds(t, 0, 0, &bx, &by, &w, &h);
  s.setCursor(align == LEFT ? x : align == CENTRE ? x - w / 2 : x - w, y);  // y = bottom of the letters
  s.print(t);
}
void box(int x, int y, int w, int h, uint16_t c, int r = 10) {
  watchInputs();
  if (!s.misses(y, y + h)) s.fillRoundRect(x, y, w, h, r, c);
}
void dot(int x, int y, int r, uint16_t c) {
  if (!s.misses(y - r, y + r)) s.fillCircle(x, y, r, c);
}
void triangle(float x1, float y1, float x2, float y2, float x3, float y3, uint16_t c) {
  s.fillTriangle(lroundf(x1), lroundf(y1), lroundf(x2), lroundf(y2), lroundf(x3), lroundf(y3), c);
}
void thickLine(float x1, float y1, float x2, float y2, float w, uint16_t c) {
  if (s.misses(min(y1, y2) - w, max(y1, y2) + w)) return;
  float dx = x2 - x1, dy = y2 - y1, len = hypotf(dx, dy);
  if (len >= 0.5f) {
    float nx = -dy / len * w / 2, ny = dx / len * w / 2;
    triangle(x1 + nx, y1 + ny, x1 - nx, y1 - ny, x2 + nx, y2 + ny, c);
    triangle(x1 - nx, y1 - ny, x2 + nx, y2 + ny, x2 - nx, y2 - ny, c);
  }
  if (w >= 4) { dot(x1, y1, w / 2, c); dot(x2, y2, w / 2, c); }
}
bool inside(int x, int y, int left, int top, int w, int h) { return x >= left && x < left + w && y >= top && y < top + h; }

// ---------- The ride ----------
int chosen = 0;  // which route
struct Ride {
  float done, speedKmh, topKmh, heading, zoom;  // metres, km/h, radians clockwise from north, pixels per metre
  float x, y, toTurn, minutes;
  int step, level;  // next turn, and the traffic here
  bool arrived;
} ride;
const Route &trip() { return routes[chosen]; }
const Step &nextStep() { return trip().steps[ride.step]; }

Point placeAt(const Route &r, float at) {
  at = constrain(at, 0.0f, (float)r.metres);
  int i = 0;
  while (i < r.pointCount - 2 && r.points[i + 1].at <= at) i++;
  const RoutePoint &a = r.points[i], &b = r.points[i + 1];
  float t = b.at > a.at ? (at - a.at) / (b.at - a.at) : 0;
  return {a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t};
}
int trafficAt(const Route &r, float at) {
  int i = 0;
  while (i < r.trafficCount - 1 && at >= r.traffic[i].end) i++;
  return r.traffic[i].level;
}
float minutesLeft() {
  const Route &r = trip();
  int i = 1;
  while (i < r.timeCount - 1 && ride.done > r.times[i].at) i++;
  const TimeMark &a = r.times[i - 1], &b = r.times[i];
  return a.minutes + ((float)b.minutes - a.minutes) * (ride.done - a.at) / max(1.0f, (float)(b.at - a.at));
}
float wrapAngle(float a) {
  while (a > PI) a -= TWO_PI;
  while (a < -PI) a += TWO_PI;
  return a;
}
float roadDirection() {
  float at = min(ride.done, trip().metres - 12.0f);
  Point a = placeAt(trip(), at - 5), b = placeAt(trip(), at + 12);
  return atan2f(b.x - a.x, a.y - b.y);
}
float wantedZoom() { return constrain(60 / max(1.0f, ride.toTurn), 0.24f, 0.45f); }  // closer in near a turn

void placeRider() {
  const Route &r = trip();
  ride.step = 0;
  while (ride.step < r.stepCount - 1 && r.steps[ride.step].at <= ride.done + 2) ride.step++;
  ride.toTurn = max(0.0f, r.steps[ride.step].at - ride.done);
  ride.level = trafficAt(r, ride.done);
  ride.minutes = minutesLeft();
  Point p = placeAt(r, ride.done);
  ride.x = p.x;
  ride.y = p.y;
}
void startRide(int which) {
  chosen = which;
  ride = Ride();
  placeRider();
  ride.heading = roadDirection();
  ride.zoom = wantedZoom();
}
void updateRide(float dt) {
  if (ride.arrived) return;
  const float usual[] = {42, 24, 12};  // km/h in clear, slow and heavy traffic
  float target = usual[ride.level];
  Turn turn = nextStep().turn;
  if (ride.toTurn < 40 && (turn == TURN_LEFT || turn == TURN_RIGHT || turn == ROUNDABOUT || turn == ARRIVE)) target = min(target, 18.0f);
  ride.speedKmh += (target - ride.speedKmh) * min(1.0f, dt);
  ride.topKmh = max(ride.topKmh, ride.speedKmh);
  float km = ride.speedKmh / 3600 * dt;
  ride.done += km * 1000;
  sinceFuel += km;
  sinceService += km;
  if (ride.done >= trip().metres) {
    ride.done = trip().metres;
    ride.speedKmh = 0;
    ride.arrived = true;
  }
  placeRider();
  ride.heading = wrapAngle(ride.heading + wrapAngle(roadDirection() - ride.heading) * min(1.0f, dt * 3));
  ride.zoom += (wantedZoom() - ride.zoom) * min(1.0f, dt * 2);
}
bool tooFast() { return speedWarning && ride.speedKmh > limitKmh; }

String distanceText(float m) {
  if (m >= 1000) return String(m / 1000, 1) + " km";
  return String((int)ceilf(m / 10) * 10) + " m";
}
const char *turnWords(Turn t) {
  const char *words[] = {"Turn left", "Turn right", "Keep left", "Keep right", "Roundabout", "Arriving"};
  return words[t];
}

// ---------- Icons ----------
void turnArrow(Turn t, float cx, float cy, float k, uint16_t c) {
  float f = (t == TURN_LEFT || t == KEEP_LEFT) ? -k : k, w = 17 * k;  // a left arrow is a right arrow flipped over
  if (t == ARRIVE) {
    dot(cx, cy - 12 * k, 32 * k, c);
    triangle(cx - 28 * k, cy + 4 * k, cx + 28 * k, cy + 4 * k, cx, cy + 46 * k, c);
    dot(cx, cy - 12 * k, 12 * k, BLUE);
  } else if (t == ROUNDABOUT) {
    thickLine(cx - 4 * k, cy + 46 * k, cx - 4 * k, cy + 26 * k, w, c);
    for (int a = 90; a <= 330; a += 15) dot(cx - 4 * k + 21 * k * cosf(a * DEG_TO_RAD), cy + 5 * k + 21 * k * sinf(a * DEG_TO_RAD), w / 2, c);
    triangle(cx + 14 * k, cy - 24 * k, cx + 14 * k, cy + 18 * k, cx + 44 * k, cy - 3 * k, c);
  } else if (t == KEEP_LEFT || t == KEEP_RIGHT) {
    thickLine(cx - 12 * f, cy + 46 * k, cx - 12 * f, cy + 16 * k, w, c);
    thickLine(cx - 12 * f, cy + 16 * k, cx + 10 * f, cy - 8 * k, w, c);
    triangle(cx - 10 * f, cy - 22 * k, cx + 26 * f, cy + 10 * k, cx + 31 * f, cy - 31 * k, c);
  } else {
    thickLine(cx - 20 * f, cy + 46 * k, cx - 20 * f, cy + 3 * k, w, c);
    thickLine(cx - 20 * f, cy + 3 * k, cx + 12 * f, cy + 3 * k, w, c);
    triangle(cx + 12 * f, cy - 21 * k, cx + 12 * f, cy + 27 * k, cx + 46 * f, cy + 3 * k, c);
  }
}
void iconNav(int x, int y, uint16_t c) { triangle(x, y - 13, x - 11, y + 11, x, y + 5, c); triangle(x, y - 13, x + 11, y + 11, x, y + 5, c); }
void iconMusic(int x, int y, uint16_t c) {
  dot(x - 6, y + 8, 4, c);
  dot(x + 7, y + 5, 4, c);
  thickLine(x - 3, y + 8, x - 3, y - 9, 3, c);
  thickLine(x + 10, y + 5, x + 10, y - 12, 3, c);
  thickLine(x - 3, y - 8, x + 10, y - 11, 5, c);
}
void iconRide(int x, int y, uint16_t c) {
  for (int a = 140; a <= 400; a += 10) dot(x + lroundf(12 * cosf(a * DEG_TO_RAD)), y + lroundf(12 * sinf(a * DEG_TO_RAD)), 2, c);
  thickLine(x, y + 4, x + 5, y - 4, 4, c);
}
void iconFuel(int x, int y, uint16_t c) { dot(x, y + 5, 9, c); triangle(x, y - 13, x - 8, y + 1, x + 8, y + 1, c); }
void iconSettings(int x, int y, uint16_t c, uint16_t hole) {
  for (int a = 0; a < 360; a += 45) thickLine(x, y, x + 11 * cosf(a * DEG_TO_RAD), y + 11 * sinf(a * DEG_TO_RAD), 5, c);
  dot(x, y, 9, c);
  dot(x, y, 4, hole);
}
void iconPower(int x, int y, uint16_t c) {
  for (int a = -50; a <= 230; a += 10) dot(x + lroundf(11 * cosf(a * DEG_TO_RAD)), y + lroundf(11 * sinf(a * DEG_TO_RAD)), 2, c);
  thickLine(x, y - 13, x, y - 2, 4, c);
}
void iconRoutes(int x, int y, uint16_t c) {
  thickLine(x, y + 12, x, y + 3, 4, c);
  thickLine(x, y + 3, x - 8, y - 6, 4, c);
  thickLine(x, y + 3, x + 8, y - 6, 4, c);
  triangle(x - 14, y - 6, x - 2, y - 6, x - 8, y - 14, c);
  triangle(x + 2, y - 6, x + 14, y - 6, x + 8, y - 14, c);
}
void menuButton() {
  box(8, 184, 52, 48, PANEL);
  for (int i = 0; i < 4; i++) s.fillRect(24 + i % 2 * 12, 198 + i / 2 * 12, 8, 8, INK);
}

// ---------- The map ----------
// prepareMap() works out once where everything is on the screen. The strips
// then only draw the lines that touch them.
struct ScreenLine { int16_t x1, y1, x2, y2; uint16_t colour; uint8_t width; };
const int MAX_LINES = 800;
ScreenLine lines[MAX_LINES];
int lineCount = 0;
struct Edge { int16_t x1, y1, x2, y2; } shore[COAST];
int shoreCount = 0;
struct View { float cx, cy, scale, turnCos, turnSin, x, y; int right; } view;

void setView(float cx, float cy, float scale, float heading, float x, float y, int right) {
  view = {cx, cy, scale, cosf(heading) * scale, sinf(heading) * scale, x, y, right};
}
Point toScreen(float x, float y) {
  x -= view.x;
  y -= view.y;
  return {view.cx + x * view.turnCos + y * view.turnSin, view.cy - x * view.turnSin + y * view.turnCos};
}
void addLine(Point a, Point b, uint16_t colour, int width) {
  if (lineCount == MAX_LINES || max(a.x, b.x) < -8 || min(a.x, b.x) > view.right + 8 || max(a.y, b.y) < -8 || min(a.y, b.y) > 248) return;
  lines[lineCount++] = {(int16_t)lroundf(a.x), (int16_t)lroundf(a.y), (int16_t)lroundf(b.x), (int16_t)lroundf(b.y), colour, (uint8_t)width};
}
void addStreets(const Street *list, int count, uint16_t colour, int width, int limit) {
  int reach = 250 / view.scale, x = view.x, y = view.y;  // metres from the rider that can still be on screen
  for (int i = 0; i < count && lineCount < limit; i++) {
    if (i % 512 == 0) watchInputs();
    const Street &r = list[i];
    if (max(r.x1, r.x2) < x - reach || min(r.x1, r.x2) > x + reach || max(r.y1, r.y2) < y - reach || min(r.y1, r.y2) > y + reach) continue;
    addLine(toScreen(r.x1, r.y1), toScreen(r.x2, r.y2), colour, width);
  }
}
// One colour for the whole route, or its traffic colours when `plain` is 0
void addRoute(const Route &r, int width, uint16_t plain, float done) {
  Point a = toScreen(r.points[0].x, r.points[0].y);
  for (int i = 1; i < r.pointCount; i++) {
    float from = r.points[i - 1].at, to = r.points[i].at;
    Point b = toScreen(r.points[i].x, r.points[i].y);
    uint16_t colour = plain ? plain : FLOW[trafficAt(r, (from + to) / 2)];
    if (plain || done <= from) addLine(a, b, colour, width);
    else if (done >= to) addLine(a, b, DONE, width);
    else {
      Point here = toScreen(ride.x, ride.y);
      addLine(a, here, DONE, width);
      addLine(here, b, colour, width);
    }
    a = b;
  }
}
void prepareCoast() {
  shoreCount = 0;
  for (int i = 0; i < COAST; i++) {
    Point a = toScreen(coast[i].x1, coast[i].y1), b = toScreen(coast[i].x2, coast[i].y2);
    if (max(a.y, b.y) < 0 || min(a.y, b.y) > 240) continue;
    shore[shoreCount++] = {(int16_t)lroundf(a.x), (int16_t)lroundf(a.y), (int16_t)lroundf(b.x), (int16_t)lroundf(b.y)};
  }
}
void prepareMap() {
  lineCount = 0;
  if (page == NAV) {
    setView(160, 160, ride.zoom, ride.heading, ride.x, ride.y, 320);
    addStreets(sideStreets, SIDE_STREETS, STREET, 4, 450);
    addStreets(mainRoads, MAIN_ROADS, MAIN, 6, 600);
    addRoute(trip(), 13, BG, 0);
    addRoute(trip(), 9, 0, ride.done);
  } else {  // the whole city, with all three routes
    setView(34, 118, 0.0158f, 0, 0, 0, 104);
    for (int i = 0; i < ROUTES; i++) if (i != chosen) addRoute(routes[i], 3, DONE, 0);
    addRoute(trip(), 5, 0, 0);
  }
  prepareCoast();
}
void drawMap() {
  s.fillRect(0, 0, view.right, 240, SEA);
  // Along each row, the land starts and stops wherever the coast crosses it
  for (int y = s.top; y < s.top + STRIP_H; y++) {
    int cross[24], n = 0;
    for (int i = 0; i < shoreCount && n < 24; i++) {
      const Edge &e = shore[i];
      if ((e.y1 <= y) == (e.y2 <= y)) continue;
      int x = e.x1 + (int32_t)(y - e.y1) * (e.x2 - e.x1) / (e.y2 - e.y1), k = n++;
      while (k > 0 && cross[k - 1] > x) { cross[k] = cross[k - 1]; k--; }
      cross[k] = x;
    }
    for (int i = 0; i + 1 < n; i += 2) {
      int from = constrain(cross[i], 0, view.right), to = constrain(cross[i + 1], 0, view.right);
      s.drawFastHLine(from, y, to - from, BG);
    }
  }
  for (int i = 0; i < lineCount; i++) {
    if (i % 64 == 0) watchInputs();
    thickLine(lines[i].x1, lines[i].y1, lines[i].x2, lines[i].y2, lines[i].width, lines[i].colour);
  }
}
void trafficBar(const Route &r, int x, int y, int w, int h, float from) {
  float start = from, k = w / max(1.0f, r.metres - from);
  for (int i = 0; i < r.trafficCount; i++) {
    if (r.traffic[i].end <= from) continue;
    int a = lroundf((start - from) * k), b = lroundf((r.traffic[i].end - from) * k);
    s.fillRect(x + a, y, b - a, h, FLOW[r.traffic[i].level]);
    start = r.traffic[i].end;
  }
}

// ---------- Navigation ----------
void drawNav() {
  drawMap();
  dot(160, 160, 15, WHITE);
  triangle(160, 150, 168, 168, 160, 164, BLUE);
  triangle(160, 150, 152, 168, 160, 164, BLUE);
  box(8, 8, 304, 64, BLUE);
  if (ride.arrived) {
    text("You have arrived", 24, 36, MEDIUM, WHITE);
    text("Tap here to ride again", 24, 60, SMALL, WHITE);
  } else {
    turnArrow(nextStep().turn, 42, 37, 0.5f, WHITE);
    text(distanceText(ride.toTurn), 78, 41, LARGE, WHITE);
    text(nextStep().road, 78, 63, SMALL_BOLD, WHITE);
  }
  box(8, 122, 66, 54, tooFast() ? ALARM : PANEL);
  text(String((int)lroundf(ride.speedKmh)), 41, 150, MEDIUM, tooFast() ? WHITE : INK, CENTRE);
  text("km/h", 41, 168, SMALL, tooFast() ? WHITE : INK, CENTRE);
  menuButton();
  const char *flow[] = {"Clear", "Slow", "Heavy"};
  box(68, 184, 184, 48, PANEL);
  text(String((int)ceilf(ride.minutes)) + " min", 82, 212, MEDIUM, INK);
  if (!ride.arrived) text(flow[ride.level], 238, 211, SMALL_BOLD, FLOW[ride.level], RIGHT);
  trafficBar(trip(), 82, 221, 156, 4, ride.done);
  box(260, 184, 52, 48, PANEL);
  iconRoutes(286, 208, INK);
}
void tapNav(int x, int y) {
  if (x >= 254 && y >= 176) page = ROUTE_LIST;
  else if (y < 80 && ride.arrived) startRide(chosen);
}

// ---------- Routes ----------
void drawRoutes() {
  drawMap();
  s.fillRect(104, 0, 216, 240, BG);
  Point a = placeAt(trip(), 0), b = placeAt(trip(), trip().metres);
  a = toScreen(a.x, a.y);
  b = toScreen(b.x, b.y);
  dot(a.x, a.y, 5, WHITE);
  dot(a.x, a.y, 3, BLUE);
  dot(b.x, b.y, 6, INK);
  dot(b.x, b.y, 2, BG);
  for (int i = 0; i < ROUTES; i++) {
    const Route &r = routes[i];
    int y = 8 + i * 58;
    box(112, y, 200, 54, i == chosen ? PICKED : PANEL);
    text(String(r.minutes) + " min", 124, y + 23, MEDIUM, INK);
    text(String(r.metres / 1000.0f, 1) + " km", 302, y + 22, SMALL, INK, RIGHT);
    text(String("via ") + r.via, 124, y + 42, SMALL, INK);
    trafficBar(r, 124, y + 48, 178, 3, 0);
  }
  box(112, 184, 200, 48, BLUE);
  text("Start", 212, 214, MEDIUM, WHITE, CENTRE);
}
void tapRoutes(int x, int y) {
  if (x < 108) return;
  if (y >= 180) page = NAV;
  else if (y / 58 < ROUTES && y / 58 != chosen) startRide(y / 58);
}

// ---------- Music ----------
struct Song { const char *title, *artist; int seconds; uint16_t back, art, sun; };
const Song songs[] = {
  {"Demo Song", "Test Artist", 45, rgb(42, 22, 17), rgb(226, 96, 47), rgb(255, 196, 107)},
  {"Second Song", "Sample Band", 60, rgb(15, 37, 35), rgb(43, 156, 143), rgb(216, 240, 168)},
  {"Last Song", "Example Singer", 50, rgb(38, 31, 12), rgb(196, 160, 40), rgb(255, 240, 190)}
};
const int SONGS = sizeof(songs) / sizeof(songs[0]);
int song = 0;
float songAt = 0;
bool playing = true;

void changeSong(int by) { song = (song + by + SONGS) % SONGS; songAt = 0; playing = true; }
void updateMusic(float dt) {
  if (playing) songAt += dt;
  if (songAt >= songs[song].seconds) changeSong(1);
}
void drawMusic() {
  const Song &now = songs[song];
  if (!dayMode) s.fillRect(0, 0, 320, 240, now.back);
  box(16, 16, 128, 128, now.art, 12);
  dot(80, 74, 31, now.sun);
  s.fillRect(16, 98, 128, 34, now.back);  // the ground under the sun
  box(16, 98, 128, 46, now.back, 12);
  text(now.title, 158, 72, MEDIUM, INK);
  text(now.artist, 158, 98, SMALL, GREY);
  box(16, 160, 288, 6, LINE, 3);
  box(16, 160, max(6, (int)(288 * songAt / now.seconds)), 6, dayMode ? BLUE : now.sun, 3);
  menuButton();
  box(68, 184, 72, 48, PANEL);
  box(148, 184, 84, 48, BLUE);
  box(240, 184, 72, 48, PANEL);
  s.fillRect(91, 197, 5, 22, INK);
  triangle(117, 197, 117, 218, 99, 208, INK);
  if (playing) { s.fillRect(180, 197, 7, 22, WHITE); s.fillRect(193, 197, 7, 22, WHITE); }
  else triangle(181, 196, 181, 220, 201, 208, WHITE);
  triangle(263, 197, 263, 218, 281, 208, INK);
  s.fillRect(284, 197, 5, 22, INK);
}
void tapMusic(int x, int y) {
  if (y < 176) return;
  if (x < 144) changeSong(-1);
  else if (x < 236) playing = !playing;
  else changeSong(1);
}

// ---------- Ride ----------
const int DIAL_DOTS = 91, DIAL_MAX = 120;  // the dial goes up to 120 km/h
Point dial[DIAL_DOTS];
void makeDial() {
  for (int i = 0; i < DIAL_DOTS; i++) {
    float a = (135 + i * 270.0f / (DIAL_DOTS - 1)) * DEG_TO_RAD;
    dial[i] = {160 + 96 * cosf(a), 116 + 96 * sinf(a)};
  }
}
void drawRide() {
  uint16_t c = tooFast() ? RED : FLOW[0];
  int full = constrain((int)lroundf(ride.speedKmh / DIAL_MAX * (DIAL_DOTS - 1)), 0, DIAL_DOTS - 1);
  for (int i = DIAL_DOTS - 1; i >= 0; i--) dot(lroundf(dial[i].x), lroundf(dial[i].y), 6, i <= full ? c : LINE);
  s.setTextSize(2);  // double-size letters
  text(String((int)lroundf(ride.speedKmh)), 156, 138, HUGE_FONT, tooFast() ? RED : INK, CENTRE);
  s.setTextSize(1);
  text(tooFast() ? "Slow down" : "km/h", 160, 164, SMALL_BOLD, tooFast() ? RED : GREY, CENTRE);
  menuButton();
  text(String(ride.done / 1000, 1) + " km ridden", 160, 214, SMALL_BOLD, INK, CENTRE);
  dot(284, 206, 26, rgb(211, 47, 47));  // looks like a road sign. Tap it to change the limit
  dot(284, 206, 19, WHITE);
  text(String(limitKmh), 283, 212, SMALL_BOLD, 0x0000, CENTRE);
}
void tapRide(int x, int y) {
  if (x < 250 || y < 170) return;
  limitKmh = limitKmh >= 120 ? 20 : limitKmh + 10;
  saveSettings();
}

// ---------- Bike ----------
void drawGauge(int y, const char *label, const char *lowLabel, float left, float full, const char *button) {
  bool low = left < full * 0.15f;
  box(8, y, 304, 80, PANEL);
  text(low ? lowLabel : label, 22, y + 25, low ? SMALL_BOLD : SMALL, low ? RED : GREY);
  text(String((int)max(0.0f, left)) + " km", 22, y + 57, LARGE, INK);
  box(22, y + 67, 276, 5, LINE, 2);
  box(22, y + 67, max(5, (int)(276 * constrain(left / full, 0.0f, 1.0f))), 5, low ? RED : FLOW[0], 2);
  box(204, y + 10, 98, 48, PICKED);
  text(button, 253, y + 39, SMALL_BOLD, INK, CENTRE);
}
void drawBike() {
  drawGauge(8, "Fuel left", "Fuel low", tankKm - sinceFuel, tankKm, "Filled up");
  drawGauge(96, "Service in", "Service soon", serviceKm - sinceService, serviceKm, "Serviced");
  menuButton();
}
void tapBike(int x, int y) {
  if (x < 198 || y > 176) return;
  if (y < 92) sinceFuel = 0;
  else sinceService = 0;
  saveSettings();
}

// ---------- Settings: two pages of four rows ----------
int settingsPage = 0;
bool locked = false;  // touch ignored until the power button is pressed
void setLight(int percent) { analogWrite(LIGHT_PIN, 255 - 255 * percent / 100); }  // LOW means bright

const char *rowNames[2][4] = {{"Brightness", "Colours", "Turn alert", "Speed warning"}, {"Speed limit", "Full tank, km", "Service, km", "Lock touch"}};
bool hasSteps(int p, int row) { return p == 0 ? row == 0 : row < 3; }  // rows with - and + buttons
String rowValue(int p, int row) {
  if (p == 0) {
    if (row == 0) return String(brightness) + "%";
    if (row == 1) return dayMode ? "Day" : "Night";
    if (row == 2) return alertM ? String(alertM) + " m" : String("Off");
    return speedWarning ? "On" : "Off";
  }
  if (row == 0) return String(limitKmh);
  if (row == 1) return String(tankKm);
  if (row == 2) return String(serviceKm);
  return "Lock now";
}
void chevron(int x, int y, int way, uint16_t c) {
  thickLine(x - 4 * way, y - 8, x + 4 * way, y, 4, c);
  thickLine(x + 4 * way, y, x - 4 * way, y + 8, 4, c);
}
void drawSettings() {
  box(8, 2, 46, 40, PANEL);
  chevron(31, 22, -1, INK);
  text("Settings", 66, 30, MEDIUM, INK);
  box(180, 2, 46, 40, PANEL);
  chevron(203, 22, -1, settingsPage ? INK : LINE);
  text(String(settingsPage + 1) + "/2", 246, 28, SMALL, GREY, CENTRE);
  box(266, 2, 46, 40, PANEL);
  chevron(289, 22, 1, settingsPage ? LINE : INK);
  for (int i = 0; i < 4; i++) {
    int y = 47 + i * 48;
    box(8, y, 304, 44, PANEL);
    text(rowNames[settingsPage][i], 20, y + 28, SMALL, INK);
    if (hasSteps(settingsPage, i)) {
      box(154, y, 50, 44, PICKED);
      s.fillRect(170, y + 20, 18, 4, INK);
      box(262, y, 50, 44, PICKED);
      s.fillRect(278, y + 20, 18, 4, INK);
      s.fillRect(285, y + 13, 4, 18, INK);
      text(rowValue(settingsPage, i), 233, y + 28, SMALL_BOLD, INK, CENTRE);
    } else {
      text(rowValue(settingsPage, i), 284, y + 28, SMALL_BOLD, INK, RIGHT);
      chevron(298, y + 22, 1, GREY);
    }
  }
}
void changeSetting(int row, int by) {
  if (settingsPage == 0) {
    if (row == 0) { brightness = constrain(brightness + by * 20, 20, 100); setLight(brightness); }
    if (row == 1) { dayMode = !dayMode; setColours(); }
    if (row == 2) alertM = alertM == 0 ? 50 : alertM == 50 ? 100 : alertM == 100 ? 200 : 0;
    if (row == 3) speedWarning = !speedWarning;
  } else {
    if (row == 0) limitKmh = constrain(limitKmh + by * 10, 20, 120);
    if (row == 1) tankKm = constrain(tankKm + by * 10, 100, 600);
    if (row == 2) serviceKm = constrain(serviceKm + by * 500, 1000, 9500);
    if (row == 3) { locked = true; page = NAV; }
  }
  saveSettings();
}
void tapSettings(int x, int y) {
  if (y < 45) {
    if (x < 60) page = MENU;
    else if (x > 172) settingsPage = x > 246;
    return;
  }
  int row = min(3, (y - 45) / 48);
  if (!hasSteps(settingsPage, row)) changeSetting(row, 1);
  else if (x >= 150 && x < 208) changeSetting(row, -1);
  else if (x >= 258) changeSetting(row, 1);
}

// ---------- Phone link ----------
// Directions and music come from the phone. If nothing arrives for five
// seconds, those pages say so instead of showing an old turn.
bool demoPhoneOn = true;
uint32_t lastNews = 0;
bool linked() { return millis() - lastNews < 5000; }
void drawLost() {
  text("Phone disconnected", 160, 92, MEDIUM, INK, CENTRE);
  text("Reconnects when in range", 160, 122, SMALL, GREY, CENTRE);
  menuButton();
}

// ---------- All screens ----------
void setScreen(bool on);  // written further down, with the power button
void drawMenu() {
  const char *names[] = {"Navigate", "Music", "Ride", "Bike", "Settings", "Screen off"};
  const uint16_t colours[] = {BLUE, rgb(194, 65, 12), rgb(15, 118, 110), rgb(161, 98, 7), rgb(86, 97, 109), rgb(70, 73, 78)};
  text("All screens", 16, 25, SMALL_BOLD, INK);
  text(linked() ? "Phone linked" : "No phone", 304, 25, SMALL, GREY, RIGHT);
  for (int i = 0; i < 6; i++) {
    int x = 8 + i % 3 * 104, y = 36 + i / 3 * 102, cx = x + 48, cy = y + 38;
    box(x, y, 96, 94, PANEL);
    dot(cx, cy, 25, colours[i]);
    if (i == 0) iconNav(cx, cy, WHITE);
    if (i == 1) iconMusic(cx, cy, WHITE);
    if (i == 2) iconRide(cx, cy, WHITE);
    if (i == 3) iconFuel(cx, cy, WHITE);
    if (i == 4) iconSettings(cx, cy, WHITE, colours[i]);
    if (i == 5) iconPower(cx, cy, WHITE);
    text(names[i], cx, y + 82, SMALL_BOLD, INK, CENTRE);
  }
}
void tapMenu(int x, int y) {
  if (y < 32) return;
  const int opens[] = {NAV, MUSIC, RIDE, BIKE, SETTINGS, MENU};
  int i = min(2, x / 107) + (y >= 134 ? 3 : 0);
  page = opens[i];
  if (i == 5) setScreen(false);
}

// ---------- The page list ----------
// One row per page, in the same order as PageName: what to draw, what a tap does,
// whether it needs the phone, and whether it has the corner button. To add a page,
// write its two functions, add a row and a name, and give it a place in the menu.
struct Page { void (*draw)(); void (*tap)(int x, int y); bool needsPhone, corner; };
const Page pages[] = {
  {drawMenu, tapMenu, false, false},
  {drawNav, tapNav, true, true},
  {drawRoutes, tapRoutes, true, false},
  {drawMusic, tapMusic, true, true},
  {drawRide, tapRide, false, true},
  {drawBike, tapBike, false, true},
  {drawSettings, tapSettings, false, false}
};
bool lost() { return pages[page].needsPhone && !linked(); }

bool askOff = false;  // true while the button is being held
void drawPage() {
  if (askOff) {
    text("Keep holding", 160, 112, MEDIUM, INK, CENTRE);
    text("to switch off", 160, 140, MEDIUM, INK, CENTRE);
    return;
  }
  if (lost()) drawLost();
  else pages[page].draw();
  // The next turn, shown on top of these pages when it is close
  if ((page == MUSIC || page == RIDE || page == BIKE) && linked() && !ride.arrived && ride.toTurn <= alertM) {
    s.fillRect(0, 0, 320, 44, BLUE);
    turnArrow(nextStep().turn, 26, 20, 0.34f, WHITE);
    text(turnWords(nextStep().turn), 56, 30, MEDIUM, WHITE);
    text(distanceText(ride.toTurn), 308, 30, MEDIUM, WHITE, RIGHT);
  }
  if (locked) {
    s.fillRect(0, 180, 320, 60, BLUE);
    text("Touch locked", 160, 206, SMALL_BOLD, WHITE, CENTRE);
    text("Press the button to unlock", 160, 227, SMALL, WHITE, CENTRE);
  }
}

// Remembers a tap until loop() is ready for it. draw() also calls this between
// strips, so a quick tap is not missed while the picture is being sent.
bool tapWaiting = false;
TS_Point tapRaw;
void watchTouch() {
  static bool wasDown = false;
  static uint32_t lastTap = 0;
  bool down = touch.touched();
  if (down && !wasDown && millis() - lastTap > 150) {
    lastTap = millis();
    tapRaw = touch.getPoint();
    tapWaiting = true;
  }
  wasDown = down;
}

// Same idea for the button on the case. It joins its pin to GND when pressed.
bool pressWaiting = false;
uint32_t downSince = 0;  // 0 = not being pressed
bool buttonDown() { return digitalRead(BUTTON_PIN) == LOW; }
void watchButton() {
  if (buttonDown()) {
    if (!downSince) downSince = millis();
  } else if (downSince) {
    uint32_t held = millis() - downSince;
    if (held > 30 && held < HOLD_MS) pressWaiting = true;  // under 30 ms is only a contact bouncing
    downSince = 0;
  }
}

void watchInputs() { watchTouch(); watchButton(); }

// Sending pixels to the screen is slow, so unchanged strips are skipped.
uint32_t sent[240 / STRIP_H];
int pictureMs = 0;
void draw() {
  uint32_t began = millis();
  if ((page == NAV || page == ROUTE_LIST) && !lost()) prepareMap();
  for (int i = 0; i < 240 / STRIP_H; i++) {
    watchInputs();
    s.top = i * STRIP_H;
    s.fillRect(0, 0, 320, 240, BG);
    drawPage();
    watchInputs();
    uint32_t sum = 2166136261u;
    for (uint16_t p : s.pixels) sum = (sum ^ p) * 16777619u;
    if (sum == sent[i]) continue;
    sent[i] = sum;
    for (int y = 0; y < STRIP_H; y += 15) {
      tft.drawRGBBitmap(0, s.top + y, s.pixels + y * 320, 320, 15);
      watchInputs();
    }
  }
  pictureMs = millis() - began;
}

// ---------- Screen and power ----------
// With the screen off, the ride and phone link carry on.
bool screenOn = true;
void setScreen(bool on) {
  screenOn = on;
  Serial.println(on ? "Screen on" : "Screen off");
  if (on) {
    tft.sendCommand(ILI9341_DISPON);
    memset(sent, 0, sizeof(sent));  // forget the old picture, so all of it is sent
    draw();
    setLight(brightness);
  } else {
    setLight(0);
    tft.fillScreen(0);
    tft.sendCommand(ILI9341_DISPOFF);
  }
}

// Off means deep sleep: the chip stops, and the button starts it again.
void switchOff() {
  askOff = false;
  locked = false;
  saveSettings();
  setScreen(false);
  Serial.println("Switched off");
  while (buttonDown()) delay(10);  // or the held button would wake it at once
  delay(50);
  if (SIMULATOR) {                 // the simulator only pretends to sleep
    while (!buttonDown()) delay(10);
    while (buttonDown()) delay(10);
    setScreen(true);
  } else {
    tft.sendCommand(ILI9341_SLPIN);
    esp_deep_sleep_enable_gpio_wakeup(1ULL << BUTTON_PIN, ESP_GPIO_WAKEUP_GPIO_LOW);
    esp_deep_sleep_start();
  }
  downSince = 0;
  pressWaiting = false;
}

void handleButton() {
  uint32_t held = downSince ? millis() - downSince : 0;
  if (held >= HOLD_MS) { switchOff(); return; }
  askOff = held > 600;
  if (!pressWaiting) return;
  pressWaiting = false;
  if (locked) { locked = false; Serial.println("Unlocked"); }
  else setScreen(!screenOn);
}

void handleTap() {
  if (!tapWaiting) return;
  tapWaiting = false;
  if (locked) return;
  if (!screenOn) { setScreen(true); return; }  // the first tap only wakes the screen
  int across = SIMULATOR ? tapRaw.y : tapRaw.x;
  int down = SIMULATOR ? tapRaw.x : tapRaw.y;
  int x = constrain(map(across, RAW_LEFT, RAW_RIGHT, 0, 319), 0, 319);
  int y = constrain(map(down, RAW_TOP, RAW_BOTTOM, 0, 239), 0, 239);
  if (inside(x, y, 0, 176, 66, 64) && (pages[page].corner || lost())) page = MENU;
  else if (!lost()) pages[page].tap(x, y);
  Serial.printf("raw %d,%d  screen %d,%d  page %d  route %d  song %d  playing %d  limit %d\n", tapRaw.x, tapRaw.y, x, y, page, chosen, song, playing, limitKmh);
}

void readKeys() {
  if (!Serial.available()) return;
  int key = Serial.read();
  if (key == 'b') demoPhoneOn = !demoPhoneOn;
  if (key == 't') Serial.printf("One picture takes %d ms, with %d map lines\n", pictureMs, lineCount);
  if (key == 'n' && !ride.arrived) {
    ride.done = max(ride.done, nextStep().at - 150.0f);
    if (ride.toTurn <= 150) ride.done = nextStep().at;  // already close, so take the turn
    placeRider();
    ride.heading = roadDirection();
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(LIGHT_PIN, OUTPUT);
  digitalWrite(LIGHT_PIN, HIGH);  // backlight stays off until there is a picture
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  loadSettings();
  setColours();
  makeDial();
  SPI.begin(SCK_PIN, MISO_PIN, MOSI_PIN);
  tft.begin();
  tft.setRotation(1);
  touch.begin();
  touch.setRotation(1);
  startRide(0);
  lastNews = millis();
  setScreen(true);
  while (buttonDown()) delay(10);  // the press that switched it on is not a new press
  downSince = 0;
  pressWaiting = false;
  Serial.println("Motorcycle display ready (demo data)");
}

void loop() {
  static uint32_t last = millis(), drawn = 0;
  watchInputs();                                 // 1. taps and the button
  handleTap();
  handleButton();
  readKeys();
  uint32_t now = millis();
  float dt = min((now - last) / 1000.0f, 0.5f);  // seconds since last time
  last = now;
  if (demoPhoneOn) lastNews = now;               // 2. demo data
  updateRide(dt);
  updateMusic(dt);
  static float savedAt = sinceService;           // keep the distances every km
  if (fabsf(sinceService - savedAt) >= 1) { savedAt = sinceService; saveSettings(); }
  if (screenOn && now - drawn >= 100) { drawn = now; draw(); }  // 3. picture
  delay(5);
}
