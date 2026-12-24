// Turns the OpenStreetMap roads used in the 3D preview into route.h for the display.
// Run: node make-route.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const CITY = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ride/city.js'), 'utf8') + ';CITY');
// "M" starts a line, "l" moves by an amount. Returns lists of [x, y]
const lines = d => d.split('M').slice(1).map(s => { const n = s.match(/-?\d+/g).map(Number); let x = n[0], y = n[1]; const out = [[x, y]]; for (let i = 2; i+1 < n.length; i += 2) { x += n[i]; y += n[i+1]; out.push([x, y]); } return out; });
const off = (p, a, b) => { const dx = b[0]-a[0], dy = b[1]-a[1], L = dx*dx+dy*dy, t = L ? Math.min(1, Math.max(0, ((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L)) : 0; return Math.hypot(p[0]-a[0]-dx*t, p[1]-a[1]-dy*t); };
// Drops points that are within `tol` metres of a straight line
const thin = (p, tol, keep = () => false) => { if (p.length < 3) return p; let far = -1, at = 0; for (let i = 1; i < p.length-1; i++) { const e = keep(p[i]) ? 1e9 : off(p[i], p[0], p.at(-1)); if (e > far) { far = e; at = i; } } return far <= tol ? [p[0], p.at(-1)] : [...thin(p.slice(0, at+1), tol, keep).slice(0, -1), ...thin(p.slice(at), tol, keep)]; };
const KINDS = {left: 'TURN_LEFT', right: 'TURN_RIGHT', slightL: 'KEEP_LEFT', slightR: 'KEEP_RIGHT', round: 'ROUNDABOUT', arrive: 'ARRIVE'};
const routes = CITY.routes.map(r => {
  const p = []; for (let i = 0; i < r.pts.length; i += 2) p.push([r.pts[i], r.pts[i+1]]);
  const cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i-1]+Math.hypot(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]));
  const scale = r.len/cum.at(-1), all = p.map((q, i) => [...q, cum[i]*scale, false]);
  for (const cut of [...r.seg.slice(1).map(s => s[1]), ...r.steps.slice(0, -1).map(s => s.at)]) { const i = all.findIndex(q => q[2] >= cut); if (Math.abs(all[i][2]-cut) < 1) { all[i][3] = true; continue; } const a = all[i-1], b = all[i], t = (cut-a[2])/(b[2]-a[2]); all.splice(i, 0, [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, cut, true]); }
  return {...r, all, small: thin(all, 6, q => q[3])};
});
const every = routes.flatMap(r => r.all), cells = new Set(every.map(q => Math.round(q[0]/80)+','+Math.round(q[1]/80)));
const close = q => { for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (cells.has((Math.round(q[0]/80)+i)+','+(Math.round(q[1]/80)+j))) return true; return false; };
const pack = (list, tol) => { const out = []; for (const l of list) { const p = thin(l, tol); for (let i = 1; i < p.length; i++) if (close(p[i-1]) || close(p[i])) out.push([...p[i-1], ...p[i]]); } return out; };
const minor = pack(Object.values(CITY.tiles).flatMap(lines), 8).filter(s => Math.hypot(s[0]-s[2], s[1]-s[3]) > 25), major = pack(lines(CITY.roads), 6);
const land = lines(CITY.land).map(l => thin(l, 12)).filter(l => l.length > 2);
const int = n => Math.round(n), rows = (a, n, f) => { let s = ''; for (let i = 0; i < a.length; i += n) s += '  ' + a.slice(i, i+n).map(f).join(',') + ',\n'; return s; };
let h = `// Made by make-route.js from OpenStreetMap data (c) OpenStreetMap contributors. Don't edit by hand.
// x is metres east and y is metres south. Traffic and times are SAMPLE data.
#pragma once
#include <Arduino.h>

enum Turn : uint8_t { TURN_LEFT, TURN_RIGHT, KEEP_LEFT, KEEP_RIGHT, ROUNDABOUT, ARRIVE };
struct RoutePoint { int16_t x, y; uint16_t at; };                    // at = metres from the start
struct Step { Turn turn; const char *road; uint16_t at; };
struct Traffic { uint8_t level; uint16_t end; };                     // 0 clear, 1 slow, 2 heavy
struct TimeMark { uint16_t at; uint8_t minutes; };                   // minutes left at that point
struct Street { int16_t x1, y1, x2, y2; };
struct Route {
  const char *via; uint16_t metres; uint8_t minutes, delay;
  const RoutePoint *points; int pointCount;
  const Step *steps; int stepCount;
  const Traffic *traffic; int trafficCount;
  const TimeMark *times; int timeCount;
};

`;
routes.forEach((r, i) => {
  h += `const RoutePoint points${i}[] = {\n${rows(r.small, 8, q => `{${int(q[0])},${int(q[1])},${int(q[2])}}`)}};\n`;
  h += `const Step steps${i}[] = {\n${r.steps.map(s => `  {${KINDS[s.k]}, "${s.road}", ${int(s.at)}},`).join('\n')}\n};\n`;
  h += `const Traffic traffic${i}[] = {${r.seg.map(s => `{${s[0]},${int(s[2])}}`).join(',')}};\n`;
  h += `const TimeMark times${i}[] = {${[[0, r.min], ...r.steps.slice(0, -1).map(s => [s.d, s.min]), [r.len, 0]].map(q => `{${int(q[0])},${int(q[1])}}`).join(',')}};\n\n`;
});
const n = a => `sizeof(${a}) / sizeof(${a}[0])`;
h += `const Route routes[] = {\n${routes.map((r, i) => `  {"${r.via}", ${int(r.len)}, ${r.min}, ${r.min-r.free}, points${i}, ${n('points'+i)}, steps${i}, ${n('steps'+i)}, traffic${i}, ${n('traffic'+i)}, times${i}, ${n('times'+i)}},`).join('\n')}\n};\nconst int ROUTES = ${routes.length};\n\n`;
const seg = s => `{${s.map(int).join(',')}}`;
h += `const Street mainRoads[] = {\n${rows(major, 8, seg)}};\nconst int MAIN_ROADS = ${major.length};\nconst Street sideStreets[] = {\n${rows(minor, 8, seg)}};\nconst int SIDE_STREETS = ${minor.length};\n\n`;
const edges = land.flatMap(l => l.map((q, i) => [...q, ...l[(i+1)%l.length]]));
h += `// Edges of the land. Everything outside them is sea\nconst Street coast[] = {\n${rows(edges, 8, seg)}};\nconst int COAST = ${edges.length};\n`;
fs.writeFileSync(path.join(__dirname, 'route.h'), h);
console.log(routes.map(r => r.small.length), 'route points;', major.length, 'main,', minor.length, 'side,', edges.length, 'coast;', (h.length/1024).toFixed(0), 'KB; land rings', land.length, 'max', Math.max(...every.flatMap(q => [Math.abs(q[0]), Math.abs(q[1])])), Math.max(...edges.flat().map(Math.abs)));
