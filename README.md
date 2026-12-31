# Motorcycle display

I'm designing a small touchscreen for the fuel tank of my motorcycle. It shows directions, music and ride information while the phone stays in my pocket, and it's powered from the bike's USB port. It uses an ESP32-C3 and a 2.8 inch screen, in a 3D-printed case of 119 × 64 × 17 mm.

I haven't built it yet. The code runs in the Velxio simulator with sample data, so the phone link, the case and riding with it in the sun are all untested.

[![The 2D model: display beside a linked phone](images/display.png)](https://devt2401.github.io/motorcycle-display/casing/)

Try the [2D model](https://devt2401.github.io/motorcycle-display/casing/) in your browser, or [run the code on Velxio](https://velxio.dev/project/af6da2a5-0477-4e1a-b1a1-70fcafb01b8a). Parts and wiring are in the [build guide](build-guide.md).

## 2D model

In the [2D model](https://devt2401.github.io/motorcycle-display/casing/) you can tap through the screens, press the power button, change the frame colour and take the display apart.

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

## Using the code

Press Run in the Velxio project, or load `moto-nav/moto-nav.vlx` into Velxio yourself.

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
| `build-guide.md` | Parts, wiring, build steps and features to add later |

The 3D pages are online too: [finished display](https://devt2401.github.io/motorcycle-display/product/) and [ride preview](https://devt2401.github.io/motorcycle-display/ride/). They load Three.js from the internet.

## Changing things

| To change | Edit | Then run |
| :- | :- | :- |
| The code in the Velxio file | `moto-nav/moto-nav.ino` | `node moto-nav/make-simulation.js` |
| The case size | `casing/case.js` | `npm install manifold-3d`, then `node casing/make-print.mjs` |
| The roads and routes | `ride/city.js` | `node moto-nav/make-route.js`, then `node moto-nav/make-simulation.js` |

## Credits

Roads and coastline are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. Routes were made with Valhalla. Traffic, speed and songs are sample data.
