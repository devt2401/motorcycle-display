// Puts moto-nav.ino and its wiring into one file that Velxio can open.
// Run after changing the sketch: node make-simulation.js
const fs = require('fs'), path = require('path');
const wires = [
  ['3V3.2', 'VCC', '#ff0000'], ['GND.1', 'GND', '#000000'], ['7', 'CS', '#00aaff'], ['10', 'RST', '#cc0000'],
  ['3', 'D/C', '#00cc00'], ['6', 'MOSI', '#ff8800'], ['4', 'SCK', '#ffdd00'], ['3V3.1', 'LED', '#ffffff'],
  ['5', 'MISO', '#ffaa44'], ['4', 'T_CLK', '#ffdd00'], ['1', 'T_CS', '#bb66ff'], ['6', 'T_DIN', '#ff8800'], ['5', 'T_DO', '#ffaa44'],
  ['0', '1.l', '#22ccaa', 'power'], ['GND.1', '2.l', '#000000', 'power']
];
const end = (componentId, pinName) => ({componentId, pinName, x: 0, y: 0});
const project = {
  format: 'velxio-project', version: 1, exportedAt: new Date().toISOString(), name: 'Motorcycle display',
  boards: [{
    id: 'esp32-c3', name: 'ESP32-C3', boardKind: 'esp32-c3', x: 160, y: 370, activeFileGroupId: 'group-esp32-c3',
    languageMode: 'arduino', serialBaudRate: 115200,
    libraries: ['Adafruit ILI9341', 'Adafruit GFX Library', 'Adafruit BusIO', 'XPT2046_Touchscreen']
  }],
  fileGroups: {'group-esp32-c3': [{name: 'sketch.ino', content: fs.readFileSync(path.join(__dirname, 'moto-nav.ino'), 'utf8')}, {name: 'route.h', content: fs.readFileSync(path.join(__dirname, 'route.h'), 'utf8')}]},
  components: [{id: 'tft', metadataId: 'pro-ili9341-touch', x: 80, y: 20, properties: {rotation: 90}},
    {id: 'power', metadataId: 'pushbutton', x: 420, y: 400, properties: {color: 'red'}}],
  wires: wires.map(([pin, partPin, color, part = 'tft'], i) => ({id: 'w' + i, start: end('esp32-c3', pin), end: end(part, partPin), waypoints: [], color})),
  activeBoardId: 'esp32-c3'
};
fs.writeFileSync(path.join(__dirname, 'moto-nav.vlx'), JSON.stringify(project, null, 2));
console.log('moto-nav.vlx written');
