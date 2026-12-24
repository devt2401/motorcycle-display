// Multi-use bike display for the LilyGO T-Display S3 (320 x 170).
//
// Apps: navigation, music, stopwatch. To add one, see "The app list" below.
// The ride and the songs are DEMO data, so everything works without GPS or WiFi.
//
// BOOT  press: next app      hold: day or night colours
// IO14  press: app action    hold: second app action
//         navigation: change screen  / restart the ride
//         music:      play or pause  / next song
//         stopwatch:  start or stop  / reset

#include <Arduino.h>
#include <TFT_eSPI.h>

const int PIN_POWER = 15;  // must be HIGH for the screen to work on battery
const int PIN_LIGHT = 38;
const int PIN_APP = 0;
const int PIN_ACTION = 14;

const float DEMO_SPEEDUP = 3.0;  // 1.0 = real time
const float ALERT_M = 40;        // highlight the turn from this distance
const float CRUISE_KMH = 21;
const float TURN_KMH = 10;

// ---------- Demo route: metres east / north of the start ----------
struct Point { float x, y; };
const Point route[] = {
  {0, 0}, {0, 180}, {140, 180}, {230, 270}, {230, 430}, {60, 430}, {60, 560}, {200, 640}
};
const int POINTS = sizeof(route) / sizeof(route[0]);
// Name of the road that starts at each point (the last point is the finish).
const char *roads[POINTS] = {
  "Start Road", "Mill Lane", "Canal Path", "Park Street",
  "Station Road", "Hill Road", "Bridge Way", "Finish"
};
float startOf[POINTS];  // distance along the route at each point

// ---------- What the screens draw ----------
struct Ride {
  float x, y, heading;  // heading in radians, 0 = north, clockwise
  float speedKmh;
  float done, left;     // metres
  float toTurn;         // metres to the next point
  float turnAngle;      // radians, positive = right
  int next;             // index of the next point
  float seconds;        // riding time
  bool arrived;
} ride;

TFT_eSPI tft;
TFT_eSprite s(&tft);

int navScreen = 0;  // 0 turn, 1 map, 2 speed
bool night = false;
uint16_t BG, FG, MUTED, LINE_C, ACCENT, ON_ACCENT;

void setColours() {
  BG = night ? TFT_BLACK : TFT_WHITE;
  FG = night ? TFT_WHITE : TFT_BLACK;
  MUTED = night ? s.color565(165, 172, 180) : s.color565(85, 92, 100);
  LINE_C = night ? s.color565(55, 60, 68) : s.color565(205, 210, 216);
  ACCENT = night ? s.color565(255, 190, 40) : s.color565(0, 95, 190);
  ON_ACCENT = night ? TFT_BLACK : TFT_WHITE;
}

float wrapAngle(float a) {
  while (a > PI) a -= TWO_PI;
  while (a < -PI) a += TWO_PI;
  return a;
}

float headingOf(int i) {
  return atan2f(route[i + 1].x - route[i].x, route[i + 1].y - route[i].y);
}

// ---------- Simulated ride ----------
void placeRider() {
  int i = 0;
  while (i < POINTS - 2 && ride.done >= startOf[i + 1]) i++;
  float t = (ride.done - startOf[i]) / (startOf[i + 1] - startOf[i]);
  ride.x = route[i].x + (route[i + 1].x - route[i].x) * t;
  ride.y = route[i].y + (route[i + 1].y - route[i].y) * t;
  ride.next = i + 1;
  ride.toTurn = startOf[i + 1] - ride.done;
  ride.left = startOf[POINTS - 1] - ride.done;
  ride.turnAngle = ride.next < POINTS - 1 ? wrapAngle(headingOf(i + 1) - headingOf(i)) : 0;
}

void restartRide() {
  ride = Ride();
  placeRider();
  ride.heading = headingOf(0);
}

void updateRide(float dt) {
  if (ride.arrived) return;
  dt *= DEMO_SPEEDUP;
  float target = ride.toTurn < 25 ? TURN_KMH : CRUISE_KMH;
  ride.speedKmh += (target - ride.speedKmh) * min(1.0f, dt * 0.8f);
  ride.done += ride.speedKmh / 3.6f * dt;
  ride.seconds += dt;
  if (ride.done >= startOf[POINTS - 1]) {
    ride.done = startOf[POINTS - 1];
    ride.arrived = true;
    ride.speedKmh = 0;
  }
  placeRider();
  float turn = wrapAngle(headingOf(ride.next - 1) - ride.heading);
  ride.heading = wrapAngle(ride.heading + turn * min(1.0f, dt * 2.0f));
}

// ---------- Drawing helpers ----------
void text(const String &t, int x, int y, const GFXfont *f, uint16_t c, uint8_t datum) {
  s.setFreeFont(f);
  s.setTextColor(c);
  s.setTextDatum(datum);
  s.drawString(t, x, y);
}

String metres(float m) {
  if (m >= 1000) return String(m / 1000, 1) + " km";
  int step = m > 100 ? 10 : 5;
  return String((int)(ceilf(m / step) * step)) + " m";
}

String clockText(int sec) {
  char out[12];
  snprintf(out, sizeof(out), "%d:%02d", sec / 60, sec % 60);
  return out;
}

const char *turnWords(float a) {
  float d = fabsf(a) * RAD_TO_DEG;
  if (d < 20) return "Go straight";
  if (d < 60) return a > 0 ? "Bear right" : "Bear left";
  if (d < 130) return a > 0 ? "Turn right" : "Turn left";
  return a > 0 ? "Sharp right" : "Sharp left";
}

// Road going up from the bottom, then bending towards the turn.
void turnArrow(int cx, int cy, int r, float a, uint16_t c, uint16_t bg) {
  float w = r * 0.32f;
  float dx = sinf(a), dy = -cosf(a);
  float bx = cx - dx * r * 0.35f, by = cy + r * 0.05f;
  float ex = bx + dx * r * 0.62f, ey = by + dy * r * 0.62f;
  s.drawWideLine(bx, cy + r * 0.9f, bx, by, w, c, bg);
  s.drawWideLine(bx, by, ex, ey, w, c, bg);
  float tip = r * 0.52f, half = r * 0.46f;
  s.fillTriangle(ex + dx * tip, ey + dy * tip,
                 ex - dy * half, ey + dx * half,
                 ex + dy * half, ey - dx * half, c);
}

void finishFlag(int cx, int cy, int r, uint16_t c) {
  s.fillRect(cx - r / 2, cy - r * 0.8, 5, r * 1.7, c);
  int q = r / 4;
  for (int row = 0; row < 3; row++)
    for (int col = 0; col < 4; col++)
      if ((row + col) % 2 == 0)
        s.fillRect(cx - r / 2 + 5 + col * q, cy - r * 0.8 + row * q, q, q, c);
}

void nextSymbol(int cx, int cy, int r, uint16_t c, uint16_t bg) {
  if (ride.next == POINTS - 1) finishFlag(cx, cy, r, c);
  else turnArrow(cx, cy, r, ride.turnAngle, c, bg);
}

void stat(const char *label, const String &value, int x) {
  text(label, x, 128, &FreeSans9pt7b, MUTED, TL_DATUM);
  text(value, x, 147, &FreeSansBold12pt7b, FG, TL_DATUM);
}

String minutesLeft() {
  return String(max(1, (int)ceilf(ride.left / (CRUISE_KMH / 3.6f) / 60))) + " min";
}

// ---------- Screens ----------
void drawTurn() {
  bool alert = ride.toTurn <= ALERT_M;
  uint16_t panel = alert ? ACCENT : BG;
  uint16_t ink = alert ? ON_ACCENT : FG;
  s.fillRect(0, 0, 320, 118, panel);
  nextSymbol(58, 58, 48, ink, panel);

  bool finish = ride.next == POINTS - 1;
  text(metres(ride.toTurn), 122, 10, &FreeSansBold24pt7b, ink, TL_DATUM);
  text(finish ? "Finish ahead" : turnWords(ride.turnAngle), 122, 58, &FreeSans12pt7b, ink, TL_DATUM);
  if (!finish) text(roads[ride.next], 122, 86, &FreeSansBold12pt7b, ink, TL_DATUM);

  s.drawFastHLine(0, 118, 320, LINE_C);
  stat("km/h", String((int)roundf(ride.speedKmh)), 14);
  stat("Left", metres(ride.left), 106);
  stat("Time", minutesLeft(), 220);
}

void drawMap() {
  const int cx = 214, cy = 118;  // rider position on screen
  const float scale = 0.55;      // pixels per metre
  float c = cosf(ride.heading), n = sinf(ride.heading);
  int px[POINTS], py[POINTS];
  for (int i = 0; i < POINTS; i++) {
    float dx = route[i].x - ride.x, dy = route[i].y - ride.y;
    px[i] = cx + (dx * c - dy * n) * scale;
    py[i] = cy - (dx * n + dy * c) * scale;
  }
  for (int i = 0; i < POINTS - 1; i++)
    s.drawWideLine(px[i], py[i], px[i + 1], py[i + 1], 9, i < ride.next - 1 ? LINE_C : ACCENT, BG);
  s.drawWideLine(px[ride.next - 1], py[ride.next - 1], cx, cy, 9, LINE_C, BG);
  s.fillCircle(px[POINTS - 1], py[POINTS - 1], 9, FG);
  s.fillCircle(px[POINTS - 1], py[POINTS - 1], 4, BG);

  s.fillCircle(cx, cy, 15, BG);
  s.fillTriangle(cx, cy - 13, cx - 10, cy + 10, cx + 10, cy + 10, FG);

  s.fillRect(0, 0, 108, 170, BG);
  s.drawFastVLine(108, 0, 170, LINE_C);
  nextSymbol(54, 44, 34, FG, BG);
  text(metres(ride.toTurn), 54, 88, &FreeSansBold12pt7b, FG, TC_DATUM);
  text(String((int)roundf(ride.speedKmh)), 54, 119, &FreeSansBold12pt7b, FG, TC_DATUM);
  text("km/h", 54, 145, &FreeSans9pt7b, MUTED, TC_DATUM);
}

void drawSpeed() {
  s.setTextColor(FG);
  s.setTextDatum(TR_DATUM);
  s.setTextFont(8);  // 75 px digits
  s.drawString(String((int)roundf(ride.speedKmh)), 196, 22);
  text("km/h", 212, 72, &FreeSansBold12pt7b, MUTED, TL_DATUM);

  s.drawFastHLine(0, 118, 320, LINE_C);
  float avg = ride.seconds > 1 ? ride.done / ride.seconds * 3.6f : 0;
  stat("Ridden", String(ride.done / 1000, 2) + " km", 14);
  stat("Average", String(avg, 1), 132);
  stat("Time", clockText(ride.seconds), 232);
}

void drawArrived() {
  finishFlag(62, 80, 56, ACCENT);
  text("You have arrived", 118, 36, &FreeSansBold12pt7b, FG, TL_DATUM);
  text(String(ride.done / 1000, 2) + " km ridden", 118, 70, &FreeSans12pt7b, FG, TL_DATUM);
  text("Hold IO14 to restart", 118, 108, &FreeSans9pt7b, MUTED, TL_DATUM);
}

void drawNav() {
  if (ride.arrived) drawArrived();
  else if (navScreen == 0) drawTurn();
  else if (navScreen == 1) drawMap();
  else drawSpeed();
}
void navPress() { navScreen = (navScreen + 1) % 3; }
void navHold() { restartRide(); }

// ---------- Music app ----------
struct Song { const char *title, *artist; int seconds; uint16_t colour; };
const Song songs[] = {
  {"Demo Song One", "Test Artist", 45, 0xE2C6},
  {"A Longer Demo Title That Scrolls", "Sample Band", 60, 0x2C9F},
  {"Last Demo Song", "Example Singer", 50, 0x3D8E}
};
const int SONGS = sizeof(songs) / sizeof(songs[0]);
int song = 0;
float songAt = 0;  // seconds into the song
bool playing = true;

void musicPress() { playing = !playing; }
void musicHold() { song = (song + 1) % SONGS; songAt = 0; playing = true; }

void updateMusic(float dt) {
  if (!playing) return;
  songAt += dt;
  if (songAt >= songs[song].seconds) musicHold();
}

void drawMusic() {
  const Song &now = songs[song];

  // Stand-in for album art
  s.fillRect(14, 14, 96, 96, now.colour);
  s.fillCircle(62, 62, 34, TFT_BLACK);
  s.fillCircle(62, 62, 11, now.colour);

  // Titles wider than the space slide past, and stay inside the window
  const int x = 126, w = 182;
  s.setFreeFont(&FreeSansBold12pt7b);
  int wide = s.textWidth(now.title);
  int shift = wide > w ? (int)(songAt * 35) % (wide + 40) : 0;
  s.setViewport(x, 14, w, 32);
  text(now.title, -shift, 2, &FreeSansBold12pt7b, FG, TL_DATUM);
  if (wide > w) text(now.title, wide + 40 - shift, 2, &FreeSansBold12pt7b, FG, TL_DATUM);
  s.resetViewport();
  text(now.artist, x, 48, &FreeSans9pt7b, MUTED, TL_DATUM);

  if (playing) {
    s.fillRect(x, 78, 9, 30, FG);
    s.fillRect(x + 16, 78, 9, 30, FG);
  } else {
    s.fillTriangle(x, 78, x, 108, x + 26, 93, FG);
  }
  text(playing ? "Playing" : "Paused", x + 40, 86, &FreeSans9pt7b, FG, TL_DATUM);

  s.fillRect(14, 126, 292, 6, LINE_C);
  s.fillRect(14, 126, 292 * songAt / now.seconds, 6, ACCENT);
  text(clockText(songAt), 14, 143, &FreeSans9pt7b, MUTED, TL_DATUM);
  text(clockText(now.seconds), 306, 143, &FreeSans9pt7b, MUTED, TR_DATUM);
}

// ---------- Stopwatch app ----------
float watchTime = 0;
bool watchOn = false;

void watchPress() { watchOn = !watchOn; }
void watchHold() { watchOn = false; watchTime = 0; }
void updateWatch(float dt) { if (watchOn) watchTime += dt; }

void drawWatch() {
  s.setTextColor(FG);
  s.setTextDatum(MC_DATUM);
  s.setTextFont(8);
  s.drawString(clockText(watchTime), 160, 72);
  const char *hint = watchOn ? "IO14: stop" : watchTime > 0 ? "IO14: start    Hold: reset" : "IO14: start";
  text(hint, 160, 143, &FreeSans9pt7b, MUTED, TC_DATUM);
}

// ---------- The app list ----------
// One row per app: what to draw, and what IO14 does when pressed or held.
// To add an app, write those three functions and add a row.
struct App { void (*draw)(); void (*press)(); void (*hold)(); };
const App apps[] = {
  {drawNav, navPress, navHold},
  {drawMusic, musicPress, musicHold},
  {drawWatch, watchPress, watchHold}
};
const int APPS = sizeof(apps) / sizeof(apps[0]);
int app = 0;

// Turns still show while you are in another app.
void drawTurnBanner() {
  s.fillRect(0, 118, 320, 52, ACCENT);
  nextSymbol(30, 144, 21, ON_ACCENT, ACCENT);
  bool finish = ride.next == POINTS - 1;
  text(finish ? "Finish" : turnWords(ride.turnAngle), 62, 134, &FreeSansBold12pt7b, ON_ACCENT, TL_DATUM);
  text(metres(ride.toTurn), 308, 134, &FreeSansBold12pt7b, ON_ACCENT, TR_DATUM);
}

// Everything is drawn in memory first. Sending it to the screen is the slow
// part, so each row gets a checksum and only rows that changed are sent.
void sendChanges() {
  static uint32_t sent[170];
  const uint32_t *pixels = (const uint32_t *)s.getPointer();
  int first = -1;  // start of the current run of changed rows
  for (int y = 0; y <= 170; y++) {
    bool changed = false;
    if (y < 170) {
      uint32_t sum = 2166136261u;
      for (int i = 0; i < 160; i++) sum = (sum ^ *pixels++) * 16777619u;
      changed = sum != sent[y];
      sent[y] = sum;
    }
    if (changed && first < 0) first = y;
    if (!changed && first >= 0) {
      s.pushSprite(0, first, 0, first, 320, y - first);
      first = -1;
    }
  }
}

void draw() {
  s.fillSprite(BG);
  apps[app].draw();
  if (app != 0 && !ride.arrived && ride.toTurn <= ALERT_M) drawTurnBanner();
  sendChanges();
}

// ---------- Buttons ----------
// The chip runs onAppPress / onActionPress the instant a button goes down (an
// "interrupt"), so a quick tap is remembered even while the screen is drawing.
struct Button {
  int pin;
  volatile bool tapped;  // set by the interrupt
  bool down;
  bool held;
  uint32_t since;

  int read() {  // 0 = nothing, 1 = short press, 2 = hold
    uint32_t t = millis();
    if (!down) {
      if (tapped && t - since > 60) {  // ignore contact bounce after a release
        down = true;
        held = false;
        since = t;
      }
      tapped = false;
      return 0;
    }
    bool pushed = digitalRead(pin) == LOW;
    if (pushed && !held && t - since > 800) {
      held = true;
      return 2;
    }
    if (!pushed && t - since > 20) {
      down = false;
      tapped = false;
      since = t;
      return held ? 0 : 1;
    }
    return 0;
  }
};
Button appButton = {PIN_APP, false, false, false, 0};
Button actionButton = {PIN_ACTION, false, false, false, 0};

void IRAM_ATTR onAppPress() { appButton.tapped = true; }
void IRAM_ATTR onActionPress() { actionButton.tapped = true; }

void setup() {
  Serial.begin(115200);
  pinMode(PIN_POWER, OUTPUT);
  digitalWrite(PIN_POWER, HIGH);
  pinMode(PIN_APP, INPUT_PULLUP);
  pinMode(PIN_ACTION, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(PIN_APP), onAppPress, FALLING);
  attachInterrupt(digitalPinToInterrupt(PIN_ACTION), onActionPress, FALLING);

  tft.init();
  tft.setRotation(3);
  if (!s.createSprite(320, 170)) Serial.println("Not enough memory for the screen buffer");
  pinMode(PIN_LIGHT, OUTPUT);
  digitalWrite(PIN_LIGHT, HIGH);

  startOf[0] = 0;
  for (int i = 1; i < POINTS; i++)
    startOf[i] = startOf[i - 1] + hypotf(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
  setColours();
  restartRide();
  Serial.println("Bike display ready (demo data)");
}

void loop() {
  static uint32_t last = millis();

  // 1. Read the buttons
  int a = appButton.read();
  if (a == 1) app = (app + 1) % APPS;
  if (a == 2) { night = !night; setColours(); }

  int b = actionButton.read();
  if (b == 1) apps[app].press();
  if (b == 2) apps[app].hold();
  if (a || b) Serial.printf("app=%d navScreen=%d playing=%d night=%d\n", app, navScreen, playing, night);

  // 2. Update every app, then 3. draw the open one, about 15 times a second
  uint32_t now = millis();
  if (now - last >= 66) {
    float dt = min((now - last) / 1000.0f, 0.5f);  // seconds since last time
    last = now;
    updateRide(dt);
    updateMusic(dt);
    updateWatch(dt);
    draw();
  }
  delay(2);  // let the chip rest
}
