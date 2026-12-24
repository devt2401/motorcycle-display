# Motorcycle display

A 2.8 inch touchscreen for a motorcycle that shows directions, music and ride information. It runs on an ESP32-C3, takes power from the bike's USB port, and fits in a 3D-printed case of 119 × 64 × 17 mm.

**Status:** the code runs in the Velxio simulator with sample data. Nothing has been built yet, so the phone link, the case and outdoor use are untested.

[![The 2D model: display beside a linked phone](images/display.png)](https://devt2401.github.io/motorcycle-display/casing/)

**[Open the 2D model](https://devt2401.github.io/motorcycle-display/casing/)** · **[Run the code on Velxio](https://velxio.dev/project/af6da2a5-0477-4e1a-b1a1-70fcafb01b8a)** · [Read the code](moto-nav/moto-nav.ino) · [Build guide](build-guide.md) · [Changelog](CHANGELOG.md)

## 2D model

[Open it in your browser](https://devt2401.github.io/motorcycle-display/casing/), or download this repo and open `casing/index.html`. You can tap through the screens, press the power button, change the frame colour and take the display apart.

| Pulled apart | Cut through the middle |
| :-: | :-: |
| <img src="images/layers-apart.png" alt="Nine parts floating apart, from the front plate to the screws" width="360"> | <img src="images/layers-cut.png" alt="A slice through the case showing the parts inside" width="360"> |

Parts from front to back: front plate, clear film and seal, touchscreen, power button, ESP32-C3 and backlight switch, USB-C cable, frame with four nuts, back plate, four screws. Heights inside are estimates until real parts are measured.

<details>
<summary>All 16 screens and the back view</summary>

![Every screen in the design](images/screens.png)

![Back of the case with the mount](images/display-back.png)

Some settings shown here are in the design only. The [display code changelog](moto-nav/CHANGELOG.md) lists what works in the code.

</details>

## Try it

- **In the simulator:** open the [Velxio project](https://velxio.dev/project/af6da2a5-0477-4e1a-b1a1-70fcafb01b8a) and press Run, or load `moto-nav/moto-nav.vlx` into Velxio yourself.
- **On real parts:** follow the [build guide](build-guide.md). It covers parts, wiring, the case and fitting it to the bike.

Before uploading to a real board, set `SIMULATOR` to `false` in `moto-nav.ino`. Never connect 12 V to the board.

## What's in here

| Folder or file | What it is |
| :- | :- |
| `moto-nav/` | The display code (version 9), its road data and the Velxio project. `old/` has version 6 |
| `casing/` | The 2D design page, the case sizes in `case.js` and the 3D-print files in `print/` |
| `product/` | The finished display in 3D |
| `ride/` | A preview of the phone map and display running together. `draft/` is an unfinished rider's view |
| `app/` | An early phone app for fuel, parts and service records. On hold |
| `bike-nav.ino`, `model/` | The first version, made for a different board. Kept for reference |
| `images/` | Pictures of the 2D model |
| `CHANGELOG.md` | What changed, with a separate list for each part |
| `build-guide.md` | Parts, wiring, build steps, later features and practice tasks |

The 3D pages are online too: [finished display](https://devt2401.github.io/motorcycle-display/product/) and [ride preview](https://devt2401.github.io/motorcycle-display/ride/). They load Three.js from the internet.

## Changing things

| To change | Edit | Then run |
| :- | :- | :- |
| The code in the Velxio file | `moto-nav/moto-nav.ino` | `node moto-nav/make-simulation.js` |
| The case size | `casing/case.js` | `npm install manifold-3d`, then `node casing/make-print.mjs` |
| The roads and routes | `ride/city.js` | `node moto-nav/make-route.js`, then `node moto-nav/make-simulation.js` |

## Ideas for other bike electronics

None of these are built. Costs are rough estimates for parts.

| Idea | What it does | Main parts | Rough cost |
| :- | :- | :- | :- |
| Battery monitor | Warns before a weak battery leaves you stranded | ESP32, voltage sensor | ₹300–500 |
| RFID starter lock | The starter only works after you tap a card | Arduino Nano, RC522 reader, relay | ₹400–700 |
| Tilt and theft alarm | Sounds a buzzer if the parked bike is moved | MPU6050, buzzer | ₹400–600 |
| Parking light | Fades out slowly after you switch off | LED strip, MOSFET, light sensor | ₹200–400 |
| GPS tracker | Texts you the bike's location | GPS and 4G modules, SIM | ₹1,500–2,500 |
| Tyre pressure | Shows both tyres and warns when one is low | Bluetooth valve-cap sensors, ESP32 | ₹1,000–2,000 |
| Ride logger | Records lean angle, speed and route | MPU6050, GPS, memory card | ₹800–1,200 |
| Crash alert | Messages a contact unless you cancel in time | Motion sensor, phone link | ₹500–1,000 |

Suggested order: battery monitor, starter lock, then the alarm.

- A starter lock should only control the starter button circuit. It must never be able to cut the ignition or fuel while riding, and it needs a hidden bypass switch.
- Put a fuse close to the battery on every circuit, and use a 12 V to 5 V converter made for vehicles.
- Leave the brakes, ABS, headlight and engine wiring alone.
- Anything that stays on while parked needs a low-power sleep mode.

## Credits

Roads and coastline are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. Routes were made with Valhalla. Traffic, speed and songs are sample data.
