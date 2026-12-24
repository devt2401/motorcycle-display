// Turns case.js into files for a 3D printer (STL, millimetres).
// Needs one library: npm install manifold-3d     Then run: node make-print.mjs
import {createRequire} from 'module';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import Module from 'manifold-3d';
const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, 'case.js'), 'utf8').split("if (typeof module")[0];
const {c, D} = new Function(src + ';return {c: CASE, D: depth()}')();
const wasm = await Module(); wasm.setup();
const {Manifold, CrossSection} = wasm;

const FIT = 0.15;            // extra room on each side, because printed holes come out small
const plate = (w, h, r, x = 0, y = 0) => CrossSection.square([w-2*r, h-2*r], true).offset(r, 'Round', 2, 96).translate([x, y]);
const rod = (d, len, x, y, z, sides = 64) => Manifold.cylinder(len, d/2, d/2, sides).translate([x, y, z]);
const at = (x, y) => [[-x, -y], [x, -y], [x, y], [-x, y]];
const cut = (body, tools) => body.subtract(Manifold.union(tools));

// Everything is modelled in its place in the case: x and y from the centre, z = 0 at the back, D at the front.
const backT = c.sheet, faceT = c.front, frameT = D-backT-faceT, E = .02;

// 1. Frame: the four middle layers as one piece
const nutT = 2.6;            // an M3 nut is 2.4 mm thick
const frame = cut(plate(c.w, c.h, c.r).extrude(frameT).translate([0, 0, backT]), [
  plate(c.cavW+2*FIT, c.cavH+2*FIT, c.cavR, c.cavX).extrude(frameT+2).translate([0, 0, backT-1]),
  plate(c.btnBody+2*FIT, c.btnBody+2*FIT, .5, c.btnX).extrude(frameT+2).translate([0, 0, backT-1]),
  // Side opening for the switch legs and wires, in the layer against the back plate
  plate(c.btnX+c.legW/2-c.cavX, c.legH, .5, (c.btnX+c.legW/2+c.cavX)/2).extrude(c.sheet+1).translate([0, 0, backT-1]),
  // Cable gap at the bottom edge
  plate(c.cableW+2*FIT, 12, .3, c.cableX, -c.h/2).extrude(c.sheet+1).translate([0, 0, backT-1]),
  ...at(c.screwX, c.screwY).flatMap(([x, y]) => [
    rod(c.screwD+2*FIT, frameT+2, x, y, backT-1),
    rod((c.nut+2*FIT)/Math.cos(Math.PI/6), nutT+1, x, y, D-faceT-nutT, 6)
  ])
]);
// 2. Front plate, glued on. Its edge is softened with a small slope
const bevel = .5, fw = c.w-2*c.lip, fh = c.h-2*c.lip, fr = c.r-c.lip;
const face = cut(Manifold.hull([plate(fw, fh, fr).extrude(faceT-bevel), plate(fw-2*bevel, fh-2*bevel, fr-bevel).extrude(faceT)]).translate([0, 0, D-faceT]), [
  Manifold.hull([plate(c.winW, c.winH, c.winR, c.cavX).extrude(E).translate([0, 0, D-faceT-1]), plate(c.winW, c.winH, c.winR, c.cavX).extrude(E).translate([0, 0, D-.6])]),
  Manifold.hull([plate(c.winW, c.winH, c.winR, c.cavX).extrude(E).translate([0, 0, D-.6-E]), plate(c.winW+2, c.winH+2, c.winR+1, c.cavX).extrude(E).translate([0, 0, D+.4])]),
  rod(c.btnCap+2*FIT+.3, faceT+2, c.btnX, 0, D-faceT-1, 128)
]);
// 3. Back plate, plain or with the four mount holes. Print one of them
const plain = cut(plate(c.w, c.h, c.r).extrude(backT), at(c.screwX, c.screwY).map(([x, y]) => rod(c.screwD+2*FIT, backT+2, x, y, -1)));
const back = cut(plain, [
  ...at(c.mountX, c.mountY).map(([x, y]) => rod(c.mountD+2*FIT, backT+2, x, y, -1))
]);

const flip = m => m.rotate([180, 0, 0]);
const parts = {'1-front-plate': flip(face), '2-frame': flip(frame), '3-back-plate-plain': plain, '3-back-plate-mount-holes': back};
function stl(m) {
  const g = m.getMesh(), n = g.triVerts.length/3, b = Buffer.alloc(84+50*n); b.writeUInt32LE(n, 80);
  const v = i => [0, 1, 2].map(k => g.vertProperties[i*g.numProp+k]);
  for (let t = 0; t < n; t++) { const [p, q, r] = [0, 1, 2].map(k => v(g.triVerts[t*3+k])), u = q.map((a, i) => a-p[i]), w = r.map((a, i) => a-p[i]);
    const N = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]], L = Math.hypot(...N) || 1;
    [...N.map(a => a/L), ...p, ...q, ...r].forEach((a, i) => b.writeFloatLE(a, 84+t*50+i*4)); }
  return b;
}
// Checks before writing: right size, one solid piece, and no part running into another
const near = (a, b, what) => { if (Math.abs(a-b) > .02) throw Error(`${what}: ${a} should be ${b}`); };
for (const [name, m] of Object.entries(parts)) {
  const b = m.boundingBox(), size = [0, 1, 2].map(i => b.max[i]-b.min[i]), pieces = m.decompose().length;
  if (m.status() !== 'NoError' && m.status() !== 0) throw Error(name+' is not solid: '+m.status());
  if (pieces !== 1) throw Error(name+' is in '+pieces+' pieces');
  fs.writeFileSync(path.join(here, 'print', name+'.stl'), stl(m.translate([0, 0, -b.min[2]])));
  console.log(`${name}.stl  ${size.map(s => s.toFixed(1)).join(' x ')} mm, ${(m.volume()/1000).toFixed(1)} cm3, about ${(m.volume()/1000*1.24).toFixed(0)} g if solid`);
}
const all = Manifold.union([face, frame, back]).boundingBox();
near(all.max[0]-all.min[0], c.w, 'width'); near(all.max[1]-all.min[1], c.h, 'height'); near(all.max[2]-all.min[2], D, 'depth');
for (const [a, b] of [[face, frame], [frame, back], [face, back]]) if (a.intersect(b).volume() > .01) throw Error('Two parts overlap');
// The screen module and the switch must drop in
const module_ = plate(86, 50, .3, c.cavX).extrude(frameT).translate([0, 0, backT]), sw = plate(12, 12, .2, c.btnX).extrude(frameT).translate([0, 0, backT]);
for (const [name, m] of [['screen module', module_], ['switch', sw]]) if (frame.intersect(m).volume() > .01) throw Error('No room for the '+name);
console.log(`Fits together: ${c.w} x ${c.h} x ${D} mm. The screen module and switch have room.`);
