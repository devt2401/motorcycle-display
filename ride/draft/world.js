// The street seen from the rider's seat. Units are centimetres; the rider sits at x 0 and looks towards -z.
// Traffic keeps left, as in India. The street is generic, not a copy of a real Mumbai road.
export function makeWorld(THREE, gl) {
  const GROUND = -105, HAZE = '#59586a', world = new THREE.Scene(), eye = new THREE.PerspectiveCamera(60, 1, 40, 60000);
  world.fog = new THREE.Fog(HAZE, 3500, 21000);
  const rnd = (s => () => (s = s*16807 % 2147483647)/2147483647)(4021), pick = a => a[Math.floor(rnd()*a.length)];
  const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = gl.capabilities.getMaxAnisotropy(); return t; };
  const M = (o) => new THREE.MeshStandardMaterial({roughness: .8, ...o});
  const add = (geo, mat, parent = world, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const block = (w, h, l, mat, parent, x, y, z) => add(new THREE.BoxGeometry(w, h, l), mat, parent, x, y, z);

  world.add(new THREE.HemisphereLight('#9fb2dc', '#6a5648', 1.9));
  const dusk = new THREE.DirectionalLight('#ffb27c', 1.5); dusk.position.set(-5, 3, -8); world.add(dusk);
  const back = new THREE.DirectionalLight('#aebfe6', 1.1); back.position.set(3, 6, 8); world.add(back);

  // Sky, with the last light on the horizon
  const sky = add(new THREE.SphereGeometry(50000, 32, 24), new THREE.MeshBasicMaterial({side: THREE.BackSide, fog: false, map: paint(16, 512, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); [[0, '#0f1a33'], [.3, '#22335a'], [.42, '#5a6288'], [.475, '#b98573'], [.497, '#e2a06c'], [.505, HAZE], [1, HAZE]].forEach(([p, c]) => a.addColorStop(p, c)); g.fillStyle = a; g.fillRect(0, 0, w, h); })}));
  sky.position.y = 48;

  // One 9 m length of road, repeated: left edge at -210, centre reservation at 610
  const ROAD = 820, asphalt = paint(1024, 1024, (g, w, h) => {
    g.fillStyle = '#3a3b40'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) { const v = 40+rnd()*48; g.fillStyle = `rgba(${v},${v},${v+4},.45)`; g.fillRect(rnd()*w, rnd()*h, 2, 2); }
    for (const x of [.13, .37, .63, .87]) { const a = g.createLinearGradient((x-.07)*w, 0, (x+.07)*w, 0); a.addColorStop(0, '#0000'); a.addColorStop(.5, '#0003'); a.addColorStop(1, '#0000'); g.fillStyle = a; g.fillRect(0, 0, w, h); }
    g.fillStyle = '#d8d5c8'; g.fillRect(.5*w-7, 0, 14, h*.36); g.fillRect(.985*w, 0, 9, h); g.fillRect(.012*w, 0, 9, h);
    g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 900; i++) { g.fillStyle = '#8888'; g.fillRect(rnd()*w, rnd()*h, 5*rnd(), 9*rnd()); }
  });
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping; asphalt.repeat.set(1, 34);
  const LEN = 30600, flat = (w, mat, x, y) => { const m = add(new THREE.PlaneGeometry(w, LEN), mat, world, x, GROUND+y, 2000-LEN/2); m.rotation.x = -Math.PI/2; return m; };
  const far = asphalt.clone(); far.needsUpdate = true;
  flat(ROAD, M({map: asphalt, roughness: .62, metalness: .05}), 200, 0); flat(ROAD, M({map: far, roughness: .62, metalness: .05}), 1100, 0);
  flat(20000, M({color: '#33333a'}), 0, -12);
  // Painted kerbs and footpaths
  const kerb = paint(64, 256, (g) => { g.fillStyle = '#d9a514'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#17181a'; g.fillRect(0, 128, 64, 128); }); kerb.wrapS = kerb.wrapT = THREE.RepeatWrapping;
  const kerbs = []; const kerbAt = (x, w) => { const side = kerb.clone(); side.repeat.set(LEN/200, 1); side.rotation = 0; side.center.set(0, 0);
    const t = paint(256, 64, g => { g.fillStyle = '#c99a1c'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#1c1d20'; g.fillRect(128, 0, 128, 64); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(LEN/200, 1); kerbs.push(t);
    const s = M({map: t}), top = M({color: '#5f5d60'}); add(new THREE.BoxGeometry(w, 18, LEN), [s, s, top, top, top, top], world, x, GROUND+9, 2000-LEN/2); };
  kerbAt(-420, 400); kerbAt(650, 70); kerbAt(1720, 400);

  // Buildings: shops below, flats above
  const front = (seed) => { const wall = pick(['#8d8073', '#757a80', '#94806a', '#6f7a74', '#8a6e66', '#9a9184']), cells = [];
    for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) cells.push([x, y, rnd() > .56, pick(['#ffd592', '#ffe9c4', '#ffc774', '#dfeaff'])]);
    const signs = Array.from({length: 3}, () => pick(['#b3261e', '#0f5f8c', '#1b7a4a', '#c77712', '#5b3b86']));
    const draw = glow => paint(512, 1024, (g, w, h) => {
      g.fillStyle = glow ? '#000' : wall; g.fillRect(0, 0, w, h);
      if (!glow) { for (let i = 0; i < 120; i++) { g.fillStyle = '#0000000b'; g.fillRect(rnd()*w, rnd()*h, 10+rnd()*40, 40+rnd()*200); } }
      for (const [x, y, on, c] of cells) { const X = 18+x*98, Y = 30+y*114;
        if (glow) { if (on) { g.fillStyle = c; g.fillRect(X+10, Y+8, 62, 66); g.fillStyle = '#0009'; g.fillRect(X+39, Y+8, 3, 66); g.fillRect(X+10, Y+8, 62*((x*7+y*3)%5)/9, 66); } }
        else { g.fillStyle = '#0003'; g.fillRect(X, Y+92, 86, 14); g.fillStyle = '#2a2f36'; g.fillRect(X+10, Y+8, 62, 66); g.fillStyle = '#cfc8ba'; g.fillRect(X+4, Y+76, 76, 6); g.strokeStyle = '#2226'; g.lineWidth = 2; for (let i = 0; i < 9; i++) g.strokeRect(X+4+i*8.5, Y+58, 8, 22); if ((x+y)%4 === 0) { g.fillStyle = '#bdbcb6'; g.fillRect(X+54, Y+82, 26, 18); g.fillStyle = '#7776'; g.beginPath(); g.arc(X+67, Y+91, 7, 0, 7); g.fill(); } } }
      signs.forEach((c, i) => { const X = 8+i*168; g.fillStyle = glow ? c : '#24262a'; g.fillRect(X, 846, 160, 34); if (glow) { g.fillStyle = '#fff6'; for (let j = 0; j < 7; j++) g.fillRect(X+14+j*19, 857, 9+(j*5)%8, 12); g.fillStyle = i === seed%3 ? '#1a1510' : '#ffe2ad'; g.fillRect(X+6, 888, 148, 130); g.fillStyle = '#0007'; for (let j = 0; j < 5; j++) g.fillRect(X+12+j*30, 930+(j*13)%30, 20, 90); } else { g.fillStyle = '#3b3d41'; g.fillRect(X+4, 884, 152, 140); } });
    });
    const map = draw(false), emissiveMap = draw(true); return M({map, emissiveMap, emissive: '#ffffff', emissiveIntensity: 1.15, roughness: .9}); };
  const walls = [0, 1, 2, 3, 4, 5].map(front), roof = M({color: '#3a3a40'}), moving = [];
  const roll = (o, span) => moving.push({o, span});
  for (const s of [-1, 1]) { let z = 1200; while (z > -23000) { const w = 900+rnd()*700, h = 900+rnd()*1500, deep = 1200, geo = new THREE.BoxGeometry(deep, h, w), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i)*Math.max(1, Math.round(w/1000)), uv.getY(i)*h/2400);
    const m = pick(walls); m.map.wrapS = m.emissiveMap.wrapS = THREE.RepeatWrapping; const b = add(geo, [m, m, roof, roof, m, m], world, s < 0 ? -640-deep/2-rnd()*120 : 1940+deep/2+rnd()*120, GROUND+h/2, z-w/2); roll(b, 24200); z -= w+60+rnd()*260; } }

  // Trees, street lamps and their light
  const bark = M({color: '#3d3128'}), leaves = [M({color: '#26382a'}), M({color: '#2f4230'})];
  const leafy = new THREE.IcosahedronGeometry(1, 2), p = leafy.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1+.13*Math.sin(x*9+y*5)*Math.cos(z*8-y*4); p.setXYZ(i, x*n, y*n, z*n); } leafy.computeVertexNormals();
  for (let i = 0; i < 16; i++) { const t = new THREE.Group(), h = 330+rnd()*140; add(new THREE.CylinderGeometry(11, 17, h, 10), bark, t, 0, h/2); for (let j = 0; j < 6; j++) { const r = 95+rnd()*75; add(leafy, pick(leaves), t, (rnd()-.5)*220, h+(rnd()-.2)*150, (rnd()-.5)*220).scale.set(r, r*.8, r); } t.position.set(i % 2 ? 1630 : -330, GROUND+18, 600-i*1460-rnd()*400); world.add(t); roll(t, 24200); }
  const spot = paint(128, 128, g => { const a = g.createRadialGradient(64, 64, 0, 64, 64, 64); a.addColorStop(0, '#fff'); a.addColorStop(.12, '#ffffffb0'); a.addColorStop(.4, '#ffffff24'); a.addColorStop(1, '#fff0'); g.fillStyle = a; g.fillRect(0, 0, 128, 128); });
  const glow = (c, size, parent, x, y, z, k = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: spot, color: new THREE.Color(c).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); s.scale.setScalar(size); s.position.set(x, y, z); parent.add(s); return s; };
  const pole = M({color: '#4a4e55', metalness: .6, roughness: .5}), head = new THREE.MeshBasicMaterial({color: new THREE.Color('#ffc987').multiplyScalar(5), fog: false}), pool = new THREE.MeshBasicMaterial({map: spot, color: '#7a4f24', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false});
  for (let i = 0; i < 9; i++) { const l = new THREE.Group(); l.position.set(650, GROUND, 900-i*2700); add(new THREE.CylinderGeometry(7, 11, 850, 12), pole, l, 0, 425); for (const s of [-1, 1]) { const arm = add(new THREE.CylinderGeometry(4, 5, 260, 8), pole, l, s*120, 868); arm.rotation.z = Math.PI/2-s*.12; block(80, 9, 28, pole, l, s*262, 890, 0); block(64, 4, 22, head, l, s*262, 883, 0); glow('#ffb566', 460, l, s*262, 880, 0, 1.3); const f = add(new THREE.PlaneGeometry(1300, 1900), pool, l, s*380, 2.5); f.rotation.x = -Math.PI/2; } world.add(l); roll(l, 24300); }

  // Traffic
  const glass = M({color: '#0c1118', roughness: .12, metalness: .4}), tyre = M({color: '#0e0e10', roughness: .95}), red = new THREE.MeshBasicMaterial({color: new THREE.Color('#ff2a1c').multiplyScalar(2.6)}), white = new THREE.MeshBasicMaterial({color: new THREE.Color('#fff2d6').multiplyScalar(6)}), plate = new THREE.MeshBasicMaterial({color: '#b9b6a8'});
  const wide = (pts, w, bevel) => { const s = new THREE.Shape(pts.map(q => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(s, {depth: w-2*bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 8}); g.translate(0, 0, -(w-2*bevel)/2); g.rotateY(-Math.PI/2); return g; };
  const shell = wide([[-198, 34], [-200, 72], [-184, 86], [-105, 94], [-62, 136], [62, 138], [118, 97], [188, 90], [198, 66], [198, 34]], 166, 7), panes = wide([[-92, 97], [-58, 129], [58, 131], [100, 97]], 169, 2), rear = new THREE.PlaneGeometry(122, 56);
  const wheels = (o, x, zs, r) => { for (const s of [-1, 1]) for (const z of zs) { const w = add(new THREE.CylinderGeometry(r, r, 20, 24), tyre, o, s*x, r, z); w.rotation.z = Math.PI/2; } };
  const car = (paintwork, roofColour, oncoming) => { const o = new THREE.Group(), body = M({color: paintwork, metalness: .35, roughness: .32}); add(shell, body, o); add(panes, glass, o); const r = add(rear, glass, o, 0, 117.500, 97); r.rotation.x = -Math.PI/2+Math.atan2(41, 56); wheels(o, 74, [-122, 122], 31);
    if (roofColour) block(140, 5, 118, M({color: roofColour, roughness: .4}), o, 0, 146, 0);
    for (const s of [-1, 1]) { block(30, 15, 6, red, o, s*62, 78, 204); if (!oncoming) glow('#ff3422', 95, o, s*62, 78, 212, .8); else { block(30, 13, 6, white, o, s*60, 70, -206); glow('#fff0d2', 330, o, s*60, 70, -216, 1.5); } } block(50, 11, 3, plate, o, 0, 58, 207); block(150, 10, 5, tyre, o, 0, 42, 206);
    if (oncoming) o.rotation.y = Math.PI; world.add(o); return o; };
  const bus = () => { const o = new THREE.Group(), side = M({color: '#a81a1c', roughness: .35, metalness: .2}), tail = paint(512, 768, g => { g.fillStyle = '#a81a1c'; g.fillRect(0, 0, 512, 768); g.fillStyle = '#10151d'; g.beginPath(); g.roundRect(46, 86, 420, 210, 22); g.fill(); g.fillStyle = '#ffdf9e'; g.fillRect(120, 30, 272, 40); g.fillStyle = '#7c1113'; g.fillRect(46, 420, 420, 190); g.fillStyle = '#5d0c0e'; for (let i = 0; i < 8; i++) g.fillRect(70, 440+i*20, 372, 7); g.fillStyle = '#d9d4c4'; g.fillRect(190, 660, 132, 40); });
    block(245, 270, 940, side, o, 0, 178, 0); block(249, 88, 860, glass, o, 0, 232, 0); add(new THREE.PlaneGeometry(243, 268), M({map: tail, roughness: .4}), o, 0, 178, 471); wheels(o, 108, [-290, 270], 46); for (const s of [-1, 1]) { block(22, 46, 5, red, o, s*100, 92, 472); glow('#ff3422', 120, o, s*100, 92, 480, .8); } world.add(o); return o; };
  const traffic = [{o: car('#121315', '#e0a512'), x: 20, z: -1900, lead: true}, {o: bus(), x: 400, z: -3600, v: .93}, {o: car('#a9adb3'), x: 390, z: -1300, v: 1.04}, {o: car('#5d1f24'), x: 10, z: -4600, v: 1.02}, {o: car('#1f3a5c'), x: 395, z: -6900, v: .97}, {o: car('#c9c7c0'), x: 5, z: -8200, v: 1},
    {o: car('#d9d8d3', null, true), x: 900, z: -5200, v: -1}, {o: car('#121315', '#e0a512', true), x: 1290, z: -9000, v: -.9}, {o: car('#7e868f', null, true), x: 905, z: -14000, v: -1.05}, {o: car('#2b2d31', null, true), x: 1285, z: -17500, v: -.95}];

  // The street is drawn to its own picture first, so it can go out of focus when the rider looks down
  const pic = new THREE.WebGLRenderTarget(8, 8, {type: THREE.HalfFloatType, samples: 4});
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({depthTest: false, depthWrite: false, uniforms: {t: {value: pic.texture}, r: {value: 0}, px: {value: new THREE.Vector2()}},
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D t; uniform float r; uniform vec2 px;
      void main(){ vec3 c = min(texture2D(t, u).rgb, vec3(12.)); if (r > .4) { float n = 1.; for (int i = 1; i < 56; i++) { float a = float(i)*2.39996, q = sqrt(float(i)/56.)*r; c += min(texture2D(t, u+vec2(cos(a), sin(a))*q*px).rgb, vec3(12.)); n += 1.; } c /= n; }
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`}));
  screen.frustumCulled = false; screen.renderOrder = -10; screen.visible = false;
  const size = new THREE.Vector2();
  return {
    screen, scene: world,
    // step: metres travelled; pace: rider speed in m/s; dt: ride seconds since the last frame
    move(step, pace, dt) {
      const s = step*100; asphalt.offset.y = (asphalt.offset.y+s/900) % 1; far.offset.y = asphalt.offset.y; for (const t of kerbs) t.offset.x = (t.offset.x-s/200) % 1;
      for (const m of moving) { m.o.position.z += s; if (m.o.position.z > 2300) m.o.position.z -= m.span; }
      for (const c of traffic) {
        if (c.lead) { const want = -(850+pace*165); c.z += (want-c.z)*(1-Math.exp(-dt*.9)); }   // The taxi ahead keeps a sensible gap
        else { c.z += s-c.v*(c.v < 0 ? 1050 : Math.max(pace, 1.5)*100)*dt; if (c.z > 1800) c.z = c.v < 0 ? -17000-rnd()*4000 : -7000-rnd()*4000; if (c.z < -21000) c.z = -7000; }
        c.o.position.set(c.x, GROUND, c.z);
      }
      // Cars in the same lane never overlap
      for (const a of traffic) for (const b of traffic) if (a !== b && Math.abs(a.x-b.x) < 60 && a.v !== -1 && a.z > b.z && a.z-b.z < 900 && !(b.lead)) b.z = a.z-900;
    },
    draw(cam, blur) {
      gl.getDrawingBufferSize(size); if (pic.width !== size.x || pic.height !== size.y) pic.setSize(size.x, size.y);
      eye.position.copy(cam.position); eye.quaternion.copy(cam.quaternion); eye.fov = cam.fov; eye.aspect = cam.aspect; eye.updateProjectionMatrix();
      const shadows = gl.shadowMap.needsUpdate; gl.setRenderTarget(pic); gl.render(world, eye); gl.setRenderTarget(null); gl.shadowMap.needsUpdate = shadows;
      screen.material.uniforms.r.value = blur*size.y/800; screen.material.uniforms.px.value.set(1/size.x, 1/size.y);
    }
  };
}
