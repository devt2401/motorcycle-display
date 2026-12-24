# Case and 2D model changelog

Open `index.html` in a browser to use the 2D model. The case has not been printed yet.

All of this work was done on 22 December 2026. Newest first.

## Layer by layer view

### Added
- Nine parts, from the front plate to the screws, with sizes and how each one fits
- Three ways to look inside: pull apart, peel from the front and cut through

### Changed
- The flat-sheet drawings are marked as only for laser cutting

Heights and positions of the parts inside are estimates until real parts are measured.

## 3D-print files

### Added
- Front plate, frame and two back plates (plain, or with mount holes) as STL files in `print/`
- `make-print.mjs`, which makes those files from the sizes in `case.js`

## Design 8

### Added
- Real roads from Bandstand to Marine Drive, three routes and sample traffic
- Speed on the navigation page

### Changed
- Directions and map share one full page
- One corner button replaces the six tabs
- The power button is gloss black with a white symbol

## Design 7

### Added
- Settings with eight sections
- Clock and touch lock

Call alerts, quiet ride and saved rides are switches in the design only. They aren't in the display code.

## Design 6

### Changed
- New case, 119 × 64 × 17 mm, with a gloss black front, a metal-look frame and no screws on the front
- Silver, graphite and copper frame colours

### Added
- Power button, and back and side views

## Design 4

### Added
- A phone linked to the display, with a way to see what happens when Bluetooth drops

## Design 3

### Added
- First flat case, 106 × 70 × 18 mm, planned around an all-in-one ESP32 touchscreen board
- `casing-cut.svg`, the full-size cutting file
