# Motorcycle display: features and build guide

A 2.8 inch touchscreen for a motorcycle that shows directions, music and ride information, powered from the bike's USB port. The electronics cost about ₹1,150–1,450. The code runs in the Velxio simulator with sample data. Nothing has been built yet, so the Bluetooth link, the case and outdoor use are still untested.

The [2D design page](casing/index.html) shows the finished look and all sizes. The case is ready to 3D print from the files listed at the end.

## What it does now

| Part | What it does |
| :- | :- |
| Directions | One page with the map, turn arrow, distance, road name, speed, time left and traffic |
| Map | Three sample routes from Bandstand to Marine Drive on real roads, which you can compare and switch between |
| Music | Song and artist, with large previous, play and next buttons |
| Ride | A round speed dial and distance ridden. It turns red with "Slow down" above a limit you set |
| Bike | Fuel range and distance to the next service. Settings has brightness, day or night colours, turn alerts, speed limit, tank and service distances, and touch lock |
| Turn alert | A blue bar on the music, ride and bike pages when a turn is close. You choose 50, 100 or 200 m, or off |
| Lost phone | "Phone disconnected" replaces old directions if the phone link drops |
| Power button | Press to turn the screen off or on, or to unlock touch. Hold for two seconds to switch off |

The ride, traffic, speed and songs are sample data. Fuel range is worked out from distance ridden since you tapped "Filled up", so it is an estimate and not a tank reading.

## Parts to buy

| Part | Rough price | Check before buying |
| :- | :- | :- |
| [ESP32-C3 SuperMini](https://robocraze.com/products/esp32-c3-mini-development-board-unsoldered) | ₹250–350 | USB-C |
| [2.8 inch SPI touchscreen](https://robocraze.com/products/2-8-inch-spi-tft-touchscreen-module-240-320-resolution) | ₹900–1,100 | ILI9341 screen, XPT2046 touch, and the word "touch" in the listing |
| 12 × 12 mm push switch with a round cap | ₹10–20 | Cap diameter, because the case hole is 12.4 mm |
| S8550 transistor, one 1k and two 10k resistors | Check locally | The order of the transistor's legs, from its datasheet |
| Thin USB-C cable | Check locally | No thicker than 3 mm where it passes through the case |
| 3D-printed case, clear film, four M3 × 14 screws and nuts, and a mount if you want one | Get a quote | Buy these only after the screen passes the sunlight test |

Prices were checked during planning in 2026 and will change.

## Wiring

| Screen pin | ESP32-C3 pin |
| :- | :- |
| VCC | 3V3 |
| GND | GND |
| SCK and T_CLK | 4 |
| SDO (MISO) and T_DO | 5 |
| SDI (MOSI) and T_DIN | 6 |
| CS | 7 |
| DC | 3 |
| RESET | 10 |
| T_CS | 1 |

**Power button:** connect one side to pin 0 and the other to GND. Add a 10k resistor from pin 0 to 3V3.

**Backlight:** connect the screen's LED pin to the transistor's collector, and the emitter to 3V3. Connect the base to pin 2 through the 1k resistor, and add a 10k resistor from pin 2 to 3V3. The backlight may need more current than a pin can safely supply, so don't wire LED straight to a pin.

**Never connect 12 V to the board.** If the bike has a round 12 V socket, use a 12 V to 5 V USB adapter.

## Step-by-step build

### Stage 1: try it online

1.  Open the [Motorcycle display project on Velxio](https://velxio.dev/project/af6da2a5-0477-4e1a-b1a1-70fcafb01b8a) and sign in.
2.  If the link doesn't work, open [Velxio's ESP32-C3 example](https://velxio.dev/example/c3-ili9341), choose File, then open moto-nav.vlx from the moto-nav folder.
3.  Press Run and wait a minute or two for it to build.
4.  Tap the corner button to see all screens. Press the red button, then hold it. In the Serial Monitor, type n to jump to the next turn, b to see the lost phone message, or t to see the drawing speed.

### Stage 2: test the real parts on a desk

1.  Buy only the ESP32-C3 and the screen.
2.  In Arduino IDE, install ESP32 board support and choose an ESP32C3 board. Turn on "USB CDC On Boot" so the Serial Monitor works.
3.  Install the Adafruit GFX, Adafruit ILI9341 and XPT2046\_Touchscreen libraries.
4.  Unplug the USB cable and wire the screen using the table above. For this first test, connect LED to 3V3.
5.  Check that 3V3 and GND are not touching, then plug in USB.
6.  Open moto-nav.ino, keeping route.h in the same folder. Change SIMULATOR to false, and upload it.
7.  Tap near each corner and read the raw numbers in the Serial Monitor. Put them in RAW\_LEFT, RAW\_RIGHT, RAW\_TOP and RAW\_BOTTOM, then upload again.
8.  Take the screen outside at midday. If you can't read it, choose a brighter screen before spending more. A different screen means a different case.

### Stage 3: add the power button

1.  Unplug USB, then move LED from 3V3 to the transistor circuit.
2.  Add the push switch and its resistor.
3.  Test a short press, a two-second hold, and a press to start again.
4.  Leave it running for an hour and check that nothing gets hot.

### Stage 4: get directions from the phone

1.  Try [CatDrive](https://github.com/maisonsmd/esp32-google-maps), an open-source Android app and ESP32 program that sends Google Maps directions over Bluetooth. Test it by itself with the Pixel 9a first.
2.  Note which values arrive: turn, distance, road and arrival time.
3.  Copy only its Bluetooth part into our code, and use those values to fill in the ride data. The pages can stay as they are.
4.  Turn the phone's Bluetooth off and confirm that "Phone disconnected" appears.

CatDrive hasn't been tested with this phone, board or screen, so expect some work here. The real street map and the music controls need separate work.

### Stage 5: make the case

1.  Measure the screen board, picture area, switch and cable with a ruler or calipers. Compare them with the sizes on the design page.
2.  Print only the front plate first. It is small and quick, and shows whether the window and button line up.
3.  Stack the screen, the ESP32 and the wiring and measure the height. The space inside is 12 mm deep. Solder wires directly if tall pins don't fit.
4.  If something doesn't fit, change its number in case.js and run make-print.mjs with Node.js to make new print files. It stops if the parts no longer fit together.
5.  Print the frame and one back plate: plain, or with mount holes. Use PETG or ASA, because PLA can soften in the sun. Use 0.2 mm layers and 4 walls. The files are already the right way up.
6.  Sand the front plate and spray it gloss black. Paint the frame silver, graphite or copper, or print it in that colour.

### Stage 6: put it together

1.  Fix clear film behind the window and add a thin seal around it.
2.  Press the four M3 nuts into the front of the frame.
3.  Test the screws and nuts, then glue on the front plate. Keep glue away from the threads and the button.
4.  Fit the screen, switch, ESP32 and cable. Tie the cable inside so a pull can't reach the solder.
5.  If you use the back plate with mount holes, bolt the mount on and check that no bolt touches the electronics.
6.  Close the back with the four M3 × 14 screws.

### Stage 7: fit it to the motorcycle

1.  Use a handlebar clamp or a padded base strapped to the tank. A suction pad alone can let go, so add a safety tether as well.
2.  Turn the handlebars fully both ways. The cable must not pull, catch or block a control.
3.  Prefer a USB port that switches off with the key. A small amount of power is still used when the display is off.
4.  Test it with the engine running while parked, then on a short, familiar ride. Set the route before you move.
5.  Check the screws, mount and temperature after each early ride. Keep it out of the rain, because the button gap isn't waterproof.

## Features to add later

| Feature | What it needs |
| :- | :- |
| Google Maps directions and real music controls | Bluetooth code and an Android app. Do this first |
| Automatic brightness | A light sensor and a small wiring change |
| Call alerts | The phone link, showing only the caller's name |
| Phone app | Ride history, fuel use, parts changes and reminders for oil, chain, brake pads and tyres. Set aside for now |
| Real street map | The phone drawing small map pictures, or a stronger board with OpenStreetMap files on a memory card |
| Crash alert | A motion sensor, a cancel countdown, and a lot of testing for false alarms |
| Tyre pressure | Bluetooth sensors with a signal the ESP32 can read |
| Theft alert | A motion sensor for a nearby alert. Alerts from far away also need a mobile connection |
| Wireless updates | Wi-Fi and a safe way to recover from a failed update |
| Fleet dashboard | A server and accounts. Only worth it if you sell to delivery or rental companies |

The ESP32-C3 has few spare pins, so adding several sensors would mean moving to a larger board such as an ESP32-S3.

## What a Raspberry Pi would add

  - Real Google Maps and YouTube Music through Android Auto, using open-source software such as [LIVI](https://f-io.github.io/LIVI/)
  - A larger, sharper screen
  - A dashcam or rear camera with recording
  - Voice control
  - Large offline maps and longer ride recordings

It would also cost more, use more power, start more slowly and make more heat. It needs a proper shutdown when the key is turned off, a new case and mostly new software. Selling a product with Android Auto generally needs Google's approval.

Build the ESP32 version first. Move to a Pi only if you want the full Google Maps screen or cameras.

## Learn the code

These 21 videos are in your YouTube Watch Later in this order. They were chosen by title and channel, not watched in full.

| Videos | Topic | Where you'll see it in moto-nav.ino |
| :- | :- | :- |
| [1](https://www.youtube.com/watch?v=6oCtmunfXB4), [2](https://www.youtube.com/watch?v=IzLD6f8cDHs) | The ESP32-C3 board | Pin numbers at the top |
| [3](https://www.youtube.com/watch?v=BLrHTHUjPuw), [4](https://www.youtube.com/watch?v=YUqiPSJu8sI) | Variables, if and loops | loop() and drawMenu() |
| [5](https://www.youtube.com/watch?v=JaQeOcQeP3k) | Functions | drawMusic() and tapMusic() |
| [6](https://www.youtube.com/watch?v=qLAVgrEo2qw), [7](https://www.youtube.com/watch?v=oKXP1HZ8xIs) | Arrays and structs | songs[], Song and Ride |
| [8](https://www.youtube.com/watch?v=BYKQ9rk0FEQ) | Timing with millis() | watchButton() and loop() |
| [9](https://www.youtube.com/watch?v=slzcWKWCMBg), [10](https://www.youtube.com/watch?v=_8H2n0nDfd4) | Pointers, classes and objects | The pages[] list, tft and touch |
| [11](https://www.youtube.com/watch?v=0nVNwozXsIc), [12](https://www.youtube.com/watch?v=4DtuOeeYHys), [13](https://www.youtube.com/watch?v=J209od-7Cxc), [14](https://www.youtube.com/watch?v=QZbgPHvLfGw) | Screen wiring, drawing and touch | setup(), the draw functions and handleTap() |
| [15](https://www.youtube.com/watch?v=YOjgZUg_skU) | Deep sleep | switchOff() |
| [16](https://www.youtube.com/watch?v=0Yvd_k0hbVs), [17](https://www.youtube.com/watch?v=bleMd7QEXfQ), [18](https://www.youtube.com/watch?v=qGODX6ALO_U) | Bluetooth and Google Maps directions | Not written yet |
| [19](https://www.youtube.com/watch?v=700pc6zDfTg) | Offline maps | A later feature |
| [20](https://www.youtube.com/watch?v=6rmErwU5E-k), [21](https://www.youtube.com/watch?v=wzGCh0NFeAs) | Soldering and case design | Stages 3 and 5 of the build |

### Practice tasks

Do these in Velxio, one at a time. Guess what will happen before you press Run.

1.  **Change a value.** In updateRide(), change the 42 in usual\[\] to 70 and open the Ride page. The speed should turn red above the limit of 50.
2.  **Change a list.** Add a fourth row to songs\[\]. You don't need to change SONGS, because the code counts the rows.
3.  **Change a rule.** In changeSong(), make the previous button restart a song that has played for more than three seconds.
4.  **Draw something.** In drawMusic(), show how many seconds of the song have played.
5.  **Handle a tap.** Make a tap on the speed reset the ride.
6.  **Build a page.** Write drawTimer() and tapTimer() for a stopwatch, add its name to PageName and a row to pages\[\], and open it from drawMenu() and tapMenu().
7.  **Start from an empty file.** Make one button change the text on the screen, without copying. Then add a second page.

When you can do the last two without help, you can write a new page for this project yourself. Bluetooth is harder, so leave it until then.

## Files on your computer

  - bike-nav/moto-nav/moto-nav.ino: the display code, with its road data in route.h
  - bike-nav/moto-nav/moto-nav.vlx: the Velxio project
  - bike-nav/casing/case.js: the case sizes
  - bike-nav/casing/print: the 3D-print files (STL), with casing-cut.svg beside the folder if you ever want to laser-cut it
