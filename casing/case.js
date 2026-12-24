// Case geometry in millimetres, measured from the centre of the case.
// Change a number here, then run: node case.js  (checks it, then rewrites casing-cut.svg)
const CASE = {
  w: 119, h: 64, r: 8,            // outside
  front: 2, sheet: 3,             // thickness: front plate, every other layer
  lip: 1.2,                       // how much smaller the front plate is, so the frame shows around it
  cavX: -4.2, cavW: 87.6, cavH: 51, cavR: 1.5,   // space for the 86 x 50 screen module
  winW: 59.6, winH: 45.2, winR: 2,               // opening over the picture
  btnX: 49.5, btnBody: 12.6, btnCap: 12.4,       // 12 x 12 mm push switch and its round cap
  legW: 15, legH: 7,                             // opening for the switch legs and wires
  screwX: 53.5, screwY: 26, screwD: 3.2, nut: 5.7, // M3 screws from the back, nuts hidden behind the front plate
  mountX: 19, mountY: 15, mountD: 5,             // AMPS mount pattern, 38 x 30
  cableX: 20, cableW: 5
};
const f = n => +n.toFixed(3);
const rrect = (w, h, r, x = 0, y = 0) => `M${f(x-w/2+r)} ${f(y-h/2)}H${f(x+w/2-r)}A${f(r)} ${f(r)} 0 0 1 ${f(x+w/2)} ${f(y-h/2+r)}V${f(y+h/2-r)}A${f(r)} ${f(r)} 0 0 1 ${f(x+w/2-r)} ${f(y+h/2)}H${f(x-w/2+r)}A${f(r)} ${f(r)} 0 0 1 ${f(x-w/2)} ${f(y+h/2-r)}V${f(y-h/2+r)}A${f(r)} ${f(r)} 0 0 1 ${f(x-w/2+r)} ${f(y-h/2)}Z`;
const hole = (x, y, d) => `M${f(x-d/2)} ${f(y)}a${d/2} ${d/2} 0 1 0 ${d} 0a${d/2} ${d/2} 0 1 0 ${-d} 0Z`;
const corners = (x, y) => [[-x, -y], [x, -y], [x, y], [-x, y]];
const four = (x, y, d) => corners(x, y).map(p => hole(...p, d)).join('');
// Six-sided pocket that stops an M3 nut from turning. `size` is measured flat to flat.
const hex = (x, y, size) => 'M' + [0, 1, 2, 3, 4, 5].map(i => { const a = i*Math.PI/3 + Math.PI/2, r = size/Math.sqrt(3); return `${f(x+r*Math.cos(a))} ${f(y+r*Math.sin(a))}`; }).join('L') + 'Z';

// The frame with the cable: one outline that runs around the outside, up the cable
// gap and around the inside, with a side pocket for the switch legs.
function cableFrame(c) {
  const W = c.w/2, H = c.h/2, r = c.r, q = c.cavR, a = c.cableX + c.cableW/2, b = c.cableX - c.cableW/2;
  const L = f(c.cavX - c.cavW/2), R = f(c.cavX + c.cavW/2), h = c.cavH/2, P = f(c.btnX + c.legW/2), g = c.legH/2;
  return `M${a} ${H}H${W-r}A${r} ${r} 0 0 0 ${W} ${H-r}V${r-H}A${r} ${r} 0 0 0 ${W-r} ${-H}H${r-W}A${r} ${r} 0 0 0 ${-W} ${r-H}V${H-r}A${r} ${r} 0 0 0 ${r-W} ${H}H${b}`
    + `V${h}H${f(L+q)}A${q} ${q} 0 0 1 ${L} ${h-q}V${q-h}A${q} ${q} 0 0 1 ${f(L+q)} ${-h}H${f(R-q)}A${q} ${q} 0 0 1 ${R} ${q-h}V${-g}H${P}V${g}H${R}V${h-q}A${q} ${q} 0 0 1 ${f(R-q)} ${h}H${a}Z`
    + four(c.screwX, c.screwY, c.screwD);
}
function layers(c = CASE) {
  const out = rrect(c.w, c.h, c.r), screws = four(c.screwX, c.screwY, c.screwD);
  const inside = rrect(c.cavW, c.cavH, c.cavR, c.cavX) + rrect(c.btnBody, c.btnBody, .5, c.btnX);
  return [
    {name: 'Front plate', count: 1, t: c.front, note: 'Gloss black, glued on', d: rrect(c.w-2*c.lip, c.h-2*c.lip, c.r-c.lip) + rrect(c.winW, c.winH, c.winR, c.cavX) + hole(c.btnX, 0, c.btnCap)},
    {name: 'Nut frame', count: 1, t: c.sheet, note: 'Holds four M3 nuts', d: out + inside + corners(c.screwX, c.screwY).map(p => hex(...p, c.nut)).join('')},
    {name: 'Frame', count: 2, t: c.sheet, note: 'Room for the screen', d: out + inside + screws},
    {name: 'Cable frame', count: 1, t: c.sheet, note: 'Cable gap and switch wires', d: cableFrame(c)},
    {name: 'Back plate', count: 1, t: c.sheet, note: 'Four screws, four mount bolts', d: out + screws + four(c.mountX, c.mountY, c.mountD)}
  ];
}
const depth = (c = CASE) => layers(c).reduce((n, l) => n + l.t*l.count, 0);

// Smallest amount of material left between neighbouring cuts
function walls(c = CASE) {
  const W = c.w/2, H = c.h/2, cavL = c.cavX - c.cavW/2, cavR = c.cavX + c.cavW/2, nutR = c.nut/Math.sqrt(3);
  const cornerWall = c.r - Math.hypot(c.screwX - (W-c.r), c.screwY - (H-c.r)) - nutR;
  const toCorner = (x, y) => Math.hypot(Math.max(0, Math.abs(c.screwX) - x), Math.max(0, c.screwY - y)) - nutR;
  return {
    'cavity to left edge': cavL + W, 'cavity to top edge': H - c.cavH/2,
    'cavity to switch': c.btnX - c.btnBody/2 - cavR, 'switch to right edge': W - c.btnX - c.btnBody/2,
    'switch legs to right edge': W - c.btnX - c.legW/2,
    'nut to rounded corner': cornerWall, 'nut to screen cavity': toCorner(-cavL, c.cavH/2),
    'nut to switch': c.screwY - nutR - c.btnBody/2,
    'window to switch cap': c.btnX - c.btnCap/2 - (c.cavX + c.winW/2),
    'cap to front plate edge': W - c.lip - c.btnX - c.btnCap/2
  };
}
if (typeof module !== 'undefined') {
  const thin = Object.entries(walls()).filter(([, mm]) => mm < 1.8);
  for (const [name, mm] of Object.entries(walls())) console.log(mm.toFixed(2).padStart(6), 'mm ', name);
  if (thin.length) throw Error('Too thin: ' + thin.map(x => x[0]).join(', '));
  // Red lines are cuts. The 2 mm front plate sits apart, because it comes from its own sheet.
  const all = layers().flatMap(l => Array(l.count).fill(l)), cw = CASE.w + 6, ch = CASE.h + 6, W = cw*2 + 6, H = ch*3 + 6;
  const body = all.map((l, i) => `  <path id="layer-${i+1}-${l.name.toLowerCase().replace(' ', '-')}-${l.t}mm" transform="translate(${6 + CASE.w/2 + (i%2)*cw} ${6 + CASE.h/2 + Math.floor(i/2)*ch})" d="${l.d}"/>`).join('\n');
  require('fs').writeFileSync(require('path').join(__dirname, 'casing-cut.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" fill="none" stroke="#f00" stroke-width="0.1">\n${body}\n</svg>\n`);
  console.log(`casing-cut.svg: ${all.length} layers, sheet ${W} x ${H} mm, case ${CASE.w} x ${CASE.h} x ${depth()} mm`);
}
