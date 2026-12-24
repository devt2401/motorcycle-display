# Display code changelog

Run the current version: [Motorcycle display on Velxio](https://velxio.dev/project/af6da2a5-0477-4e1a-b1a1-70fcafb01b8a)

Versions 1 to 6 were numbered afterwards, and some numbers were design work only. That is why the code skips 2, 3, 7 and 8. All versions use sample data and have run only in the simulator.

## Version 9, 22 December 2026

Files: `moto-nav.ino`, `route.h`, `moto-nav.vlx`

### Added
- Map with real roads from OpenStreetMap, on the same page as the directions
- Three routes from Bandstand to Marine Drive, with sample traffic
- Speed on the navigation page
- Menu with large icons, opened from the corner button
- Two settings pages: brightness, colours, turn alert distance, speed warning, speed limit, full tank, service distance and touch lock
- `make-route.js`, which turns the road data into `route.h`
- Serial Monitor keys `n` (next turn) and `t` (drawing time)

### Changed
- The bottom tabs are gone, so each page has more room
- The ride page has a round speed dial
- A press of the power button also unlocks touch

### Fixed
- Very quick taps were missed

## Version 6, 22 December 2026

Files: `old/moto-nav-v6.ino.txt`, `old/moto-nav-v6.vlx`

### Added
- Power button: press for screen off or on, hold for two seconds to switch off
- Screen off button on the bike page

### Changed
- Larger bottom tabs

## Version 5, 22 December 2026

The files for this version weren't kept. Its features are in version 6.

### Added
- Bike page with fuel range and service reminder
- Speed limit warning
- Day and night colours
- Turn alerts on the other pages
- "Phone disconnected" message when the link drops

## Version 4, 22 December 2026

The files for this version weren't kept.

### Changed
- New code for an ESP32-C3 with a separate 2.8 inch touchscreen, which costs less
- Pages for directions, map, music and speed, opened by touch

## Version 1, 22 December 2026

File: `../bike-nav.ino`

### Added
- First code, for the LilyGO T-Display S3 and its two buttons
- Navigation with a made-up ride, music and a stopwatch
