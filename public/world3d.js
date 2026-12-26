// Our little world, in real 3D (Three.js). Same API as the 2D Scene module:
// mount(container, opts), setAlbums(albums, coverUrl), setIdeasCount(n), setTime(tod), fit(), unmount().
import * as THREE from './vendor/three.min.js';

const TOD = {
  morning: { top: '#ffc4ad', bottom: '#fff3e4', sun: '#ffe2b8', sunI: 2.6, hemiSky: '#ffe9dc', hemiGround: '#b5d9a8', hemiI: 1.7, sunPos: [-22, 14, 10], fog: '#fde6d8' },
  day:     { top: '#8fc8f2', bottom: '#e9f6ff', sun: '#fff6e0', sunI: 2.9, hemiSky: '#eef6ff', hemiGround: '#b8dcaa', hemiI: 1.75, sunPos: [10, 26, 12], fog: '#e3f1fb' },
  evening: { top: '#8a74c4', bottom: '#f7b9a8', sun: '#ffb48a', sunI: 2.5, hemiSky: '#f3d4ee', hemiGround: '#b3c9a6', hemiI: 1.65, sunPos: [22, 13, 10], fog: '#e8b7b6' },
  night:   { top: '#0b1233', bottom: '#2d376f', sun: '#b9c6ff', sunI: .7, hemiSky: '#6c7bc8', hemiGround: '#2c4446', hemiI: .95, sunPos: [16, 22, -14], fog: '#262f62' },
};

let renderer, scene, camera, container, labelLayer, raf = 0, clock, handlers = {}, names = ['Me', 'You'];
let tod = 'day', world, lights = {}, sky, stars, sunMesh, road, avatars, swing, pup, nailong, bigNailong, punch, playground, balloon, clouds = [], smoke = [];
let clockFaces = [], clockCanvas, clockTex, clockTimer, mailFlag, letter, windows = [], lampLight, lampBulb;
let pinsGroup, pins = [], labels = [], tappables = [], hovered = null, ro;
const mats = {};
const R = 28; // island radius
const PLAY = { x: -7.7, z: -1.9, ry: .1, s: .9 }; // playground centre, right beside the tree swing

// ---------- helpers ----------
const mat = (color, o = {}) => {
  const k = color + JSON.stringify(o);
  return mats[k] ||= new THREE.MeshStandardMaterial({ color, roughness: .82, metalness: 0, ...o });
};
function mesh(geo, color, o = {}) {
  const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color, o.mat) : color);
  m.castShadow = o.cast !== false; m.receiveShadow = !!o.receive;
  if (o.pos) m.position.set(...o.pos);
  if (o.rot) m.rotation.set(...o.rot);
  if (o.scale) (typeof o.scale === 'number' ? m.scale.setScalar(o.scale) : m.scale.set(...o.scale));
  return m;
}
const group = (...kids) => { const g = new THREE.Group(); kids.forEach(k => k && g.add(k)); return g; };
const sph = (r, w = 24, h = 18) => new THREE.SphereGeometry(r, w, h);
const sphP = (...a) => new THREE.SphereGeometry(...a);
const cap = (r, l, s = 6) => new THREE.CapsuleGeometry(r, l, s, 16);
const cyl = (rt, rb, h, s = 20) => new THREE.CylinderGeometry(rt, rb, h, s);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rbox = (w, h, d, r = .08) => {
  // soft-cornered box: a box with bevelled edges via ExtrudeGeometry
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - r * 2, bevelEnabled: true, bevelThickness: r, bevelSize: r * .6, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(d - r * 2) / 2);
  return g;
};
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = () => matchMedia('(pointer: coarse)').matches;

// ---------- sky ----------
function makeSky() {
  const geo = new THREE.SphereGeometry(400, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y * 1.6 + .25, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, .8)), 1.0); }',
  });
  return new THREE.Mesh(geo, m);
}
function makeStars() {
  const n = 600, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * Math.PI * 2, v = Math.random() * .9 + .08, r = 300;
    pos.set([Math.cos(u) * Math.cos(v) * r, Math.sin(v) * r, Math.sin(u) * Math.cos(v) * r], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: .9 }));
}

// ---------- island ----------
function makeIsland() {
  const g = new THREE.Group();
  // grass top: a slightly domed disc
  const top = new THREE.CylinderGeometry(R, R * .97, 1.2, 64, 3);
  const grass = mesh(top, '#a8db94', { receive: true, cast: false, pos: [0, -.6, 0] });
  g.add(grass);
  // soft grassy lip
  g.add(mesh(new THREE.TorusGeometry(R * .985, .32, 10, 64), '#93c683', { rot: [Math.PI / 2, 0, 0], pos: [0, -.12, 0], receive: true, cast: false }));
  // dirt & rocks underneath (floating island)
  const under = new THREE.ConeGeometry(R * .97, 9, 14, 3);
  const p = under.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); if (y > 4.4) continue;
    const j = Math.sin(i * 12.9898) * 43758.5453; const n = (j - Math.floor(j)) - .5;
    p.setX(i, p.getX(i) * (1 + n * .14)); p.setZ(i, p.getZ(i) * (1 + n * .14)); p.setY(i, y + n * .6);
  }
  under.computeVertexNormals();
  g.add(mesh(under, '#b98a68', { rot: [Math.PI, 0, 0], pos: [0, -5.7, 0], mat: { flatShading: true }, cast: false }));
  g.add(mesh(new THREE.ConeGeometry(R * .8, 4, 12, 1), '#9b6f54', { rot: [Math.PI, .3, 0], pos: [0, -9.6, 0], mat: { flatShading: true }, cast: false }));
  // little hills on the island
  g.add(mesh(sph(4.2, 32, 16), '#a9d79a', { scale: [1.35, .4, .8], pos: [-2.1, -.6, -7.9], receive: true, cast: false }));
  g.add(mesh(sph(3.6, 32, 16), '#a2d293', { scale: [1, .42, .75], pos: [7, -.7, -12], receive: true, cast: false }));
  // flowers & tufts
  const cols = ['#f6a5b5', '#ffffff', '#f9d48a', '#c3a6f0'];
  for (let i = 0; i < 200; i++) {
    const a = i * 2.39996, r = Math.sqrt((i + .5) / 200) * (R - 1);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(roadDist(x, z)) < 1.4 || onPlayground(x, z) || inArea(x, z)) continue;
    if (i % 3 === 0) {
      g.add(mesh(cyl(.02, .02, .3, 4), '#5f8f5f', { pos: [x, .15, z], cast: false }));
      g.add(mesh(sph(.11, 8, 6), cols[i % 4], { pos: [x, .32, z], cast: false }));
    } else {
      g.add(mesh(new THREE.ConeGeometry(.09, .32, 4), '#7fb873', { pos: [x, .14, z], rot: [0, i, .2], cast: false }));
    }
  }
  return g;
}

// ---------- road ----------
const ROAD_PTS = [[-16.5, 6.25], [-14.25, 5.75], [-9.4, 4.5], [-5, 6.5], [-.6, 4.25], [3.5, 2], [7, 3.25], [10.25, .75], [12, -1.5]];
function roadCurve() {
  return new THREE.CatmullRomCurve3(ROAD_PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', .5);
}
let curve, roadSamples = [];
function roadDist(x, z) {
  let best = 1e9;
  for (const p of roadSamples) best = Math.min(best, Math.hypot(p.x - x, p.z - z));
  return best;
}
function makeRoad() {
  curve = roadCurve();
  // the path carries straight on from the first point to the island's edge
  const p0 = curve.getPointAt(0), t0 = curve.getTangentAt(0), ext = [];
  for (let k = 29; k >= 1; k--) ext.push(p0.clone().addScaledVector(t0, -k * .35));
  roadSamples = [...ext, ...curve.getSpacedPoints(200)];
  const tans = roadSamples.map((_, i) => i < ext.length ? t0 : curve.getTangentAt((i - ext.length) / 200));
  const g = new THREE.Group();
  const ribbon = (w, y, color) => {
    const n = roadSamples.length, pos = [], idx = [];
    for (let i = 0; i < n; i++) {
      const t = tans[i], p = roadSamples[i];
      const nx = -t.z, nz = t.x;
      pos.push(p.x + nx * w / 2, y, p.z + nz * w / 2, p.x - nx * w / 2, y, p.z - nz * w / 2);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat(color, { side: THREE.DoubleSide })); m.receiveShadow = true; return m;
  };
  g.add(ribbon(2.1, .03, '#d9c2a6'));
  g.add(ribbon(1.8, .05, '#f1dfca'));
  const dash = box(.34, .02, .08);
  for (let i = 5; i < roadSamples.length - 4; i += 7) {
    const p = roadSamples[i], t = tans[i];
    g.add(mesh(dash, '#ffffff', { pos: [p.x, .07, p.z], rot: [0, -Math.atan2(t.z, t.x), 0], cast: false, receive: true }));
  }
  return g;
}

// ---------- landmarks ----------
function tappable(obj, act, label, extra = {}) {
  obj.userData = { ...obj.userData, act, label, base: obj.scale.x, island: building, ...extra };
  obj.traverse(o => { if (o.isMesh) o.userData.root = obj; });
  tappables.push(obj);
  return obj;
}
function sitOnSwing() { nailong.position.set(0, -2.36, -.05); nailong.rotation.set(0, Math.PI / 2 - .25, 0); }
function makeTree() {
  const t = new THREE.Group();
  t.add(mesh(cyl(.28, .42, 3.4, 10), '#8a5c3c', { pos: [0, 1.7, 0] }));
  t.add(mesh(cyl(.13, .16, 2.2, 8), '#8a5c3c', { pos: [.95, 3.15, 0], rot: [0, 0, Math.PI / 2.3] }));
  const leaf = mat('#8fca7d'), leaf2 = mat('#7dbb6c');
  [[0, 4.4, 0, 1.9], [-1.2, 3.9, .3, 1.3], [1.4, 4.1, -.2, 1.45], [.3, 5.4, .1, 1.3], [-.5, 4.6, -1, 1.2], [.7, 4.4, 1, 1.15]].forEach(([x, y, z, r], i) =>
    t.add(mesh(new THREE.IcosahedronGeometry(r, 2), i % 2 ? leaf2 : leaf, { pos: [x, y, z] })));
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, y = 3.6 + (i % 5) * .45, r = 1.7 + (i % 3) * .25;
    t.add(mesh(sph(.13, 8, 6), '#f6a5b5', { pos: [Math.cos(a) * r * .9, y, Math.sin(a) * r * .9], cast: false }));
  }
  // swing hangs from the branch
  swing = new THREE.Group(); swing.position.set(1.55, 3.45, 0);
  const rope = cyl(.025, .025, 2.4, 5);
  swing.add(mesh(rope, '#6b4a3a', { pos: [0, -1.2, -.42] }), mesh(rope, '#6b4a3a', { pos: [0, -1.2, .42] }));
  swing.add(mesh(rbox(.7, .1, 1.1, .04), '#b9806a', { pos: [0, -2.4, 0] }));
  nailong = makeNailong(); sitOnSwing();
  { const seat = new THREE.Object3D(); seat.name = 'swingSeat'; seat.position.copy(nailong.position); swing.add(seat); }
  swing.add(tappable(nailong, 'nailong', null));
  t.add(swing);
  return t;
}
// Nailong plush: one smooth egg shape (tall dome head flowing into a pear body),
// big dark eyes set wide, open pink smile, cream belly, stubby arms and feet with brown claws.
const NL_PROFILE = [[0, 0], [.4, .02], [.57, .12], [.63, .3], [.64, .5], [.62, .72], [.6, .92], [.59, 1.08], [.55, 1.26], [.47, 1.43], [.34, 1.56], [.17, 1.64], [0, 1.66]];
const NL_Z = .92; // front-to-back squash
function nlRadius(y) {
  for (let i = 1; i < NL_PROFILE.length; i++) {
    const [r0, y0] = NL_PROFILE[i - 1], [r1, y1] = NL_PROFILE[i];
    if (y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0 || 1);
  }
  return 0;
}
function onNailong(x, y, out = .01) { // a point on the front surface at height y, sideways offset x
  const r = nlRadius(y), zr = r * NL_Z;
  const z = Math.sqrt(Math.max(0, 1 - (x / r) ** 2)) * zr;
  return [x, y, z + out];
}
function makeNailong() {
  const n = new THREE.Group(), Y = '#f6cc3a', CLAW = '#8a5a3c';
  const curvePts = new THREE.SplineCurve(NL_PROFILE.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(60);
  curvePts[0].x = 0; curvePts[curvePts.length - 1].x = 0;
  const body = mesh(new THREE.LatheGeometry(curvePts, 48), Y, { scale: [1, 1, NL_Z] });
  n.add(body);
  // cream belly: a big soft oval on the lower front
  const belly = mesh(sph(.36, 28, 20), '#fbf0d6', { scale: [1, 1.15, .34], cast: false });
  belly.position.set(...onNailong(0, .48, -.07)); belly.rotation.x = -.12; n.add(belly);
  // eyes: wide apart, dark eyes with a white rim and a tiny shine
  [-1, 1].forEach(sd => {
    const [x, y, z] = onNailong(sd * .3, 1.12, 0);
    const eye = new THREE.Group(); eye.position.set(x, y, z); eye.rotation.y = sd * .5;
    eye.add(mesh(sph(.135, 20, 14), '#f7f6ef', { scale: [1, 1.05, .35], cast: false }));
    eye.add(mesh(sph(.115, 20, 14), '#1e1a1d', { scale: [1, 1.05, .35], pos: [0, 0, .012], cast: false }));
    eye.add(mesh(sph(.07, 16, 12), '#111111', { scale: [1, 1.05, .35], pos: [0, 0, .024], cast: false }));
    eye.add(mesh(sph(.018, 8, 6), '#ffffff', { pos: [-.022 * sd, .03, .04], cast: false }));
    n.add(eye);
  });
  // open smile: a half-moon of dark pink with a lighter tongue
  const mouth = new THREE.Group(); mouth.position.set(...onNailong(0, .96, .005));
  mouth.add(new THREE.Mesh(new THREE.CircleGeometry(.11, 24, Math.PI, Math.PI), new THREE.MeshStandardMaterial({ color: '#b8344e', roughness: .7 })));
  const tongue = new THREE.Mesh(new THREE.CircleGeometry(.06, 20, Math.PI, Math.PI), new THREE.MeshStandardMaterial({ color: '#f08aa0', roughness: .7 }));
  tongue.position.set(0, -.045, .003); tongue.scale.set(1.15, .6, 1); mouth.add(tongue);
  mouth.scale.set(1.25, .8, 1); mouth.position.y += .02; n.add(mouth);
  // stubby arms sticking out, with little brown claws
  [-1, 1].forEach(sd => {
    const arm = new THREE.Group(); arm.position.set(sd * .6, .74, .12); arm.rotation.z = sd * .95; arm.rotation.y = sd * -.35;
    arm.add(mesh(cap(.13, .26), Y, { pos: [0, -.2, 0] }));
    for (let k = -1; k <= 1; k++) arm.add(mesh(sph(.032, 8, 6), CLAW, { pos: [k * .045, -.42, .04], cast: false }));
    n.add(arm);
  });
  // feet poking forward, brown claws on the tips
  [-1, 1].forEach(sd => {
    const ft = new THREE.Group(); ft.position.set(sd * .26, .1, .42);
    ft.add(mesh(sph(.16, 18, 14), Y, { scale: [1, .8, 1.05] }));
    for (let k = -1; k <= 1; k++) ft.add(mesh(sph(.032, 8, 6), CLAW, { pos: [k * .06, -.03, .16], cast: false }));
    n.add(ft);
  });
  // little tail
  n.add(mesh(sph(.14, 14, 10), '#ecbb2c', { scale: [.8, .8, 1.3], pos: [0, .2, -.6] }));
  n.scale.setScalar(.8);
  return n;
}
// Puppy plush: big head with brown patches over the eyes and ears, a white blaze down the middle,
// white muzzle with a round black nose, long floppy brown ears, and a chunky white body. Faces +z.
function makePup() {
  const p = new THREE.Group(), W = '#fbf8f2', B = '#a8642d', BD = '#8f5225';
  // chunky body and thick legs
  p.add(mesh(cap(.3, .32), W, { rot: [Math.PI / 2, 0, 0], pos: [0, .5, -.12], scale: [1, 1, 1.05] }));
  [[-.17, .1], [.17, .1], [-.17, -.36], [.17, -.36]].forEach(([x, z]) => p.add(mesh(cap(.12, .2), W, { pos: [x, .22, z] })));
  [[-.17, .1], [.17, .1]].forEach(([x, z]) => p.add(mesh(sph(.13, 12, 10), W, { scale: [1, .55, 1.25], pos: [x, .06, z + .04] })));
  const tail = new THREE.Group(); tail.name = 'tail'; tail.position.set(0, .68, -.5);
  tail.add(mesh(cap(.06, .18), W, { rot: [-.6, 0, 0], pos: [0, .1, -.05] }));
  p.add(tail);
  // head (as big as the body)
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 1.02, .16);
  const R0 = .43;
  head.add(mesh(sph(R0, 32, 24), W));
  // brown patches: everything above the eyes except a white blaze strip down the middle
  const gap = .23, patchMat = mat(B);
  [[Math.PI / 2 + gap, Math.PI - gap], [3 * Math.PI / 2, Math.PI - gap]].forEach(([ps, pl]) => {
    const g = new THREE.SphereGeometry(R0 + .012, 32, 20, ps, pl, 0, Math.PI * .6);
    const m = new THREE.Mesh(g, patchMat); m.castShadow = true; head.add(m);
  });
  // white muzzle and black nose
  head.add(mesh(sph(.24, 24, 18), W, { scale: [1.15, .85, 1], pos: [0, -.14, .3] }));
  head.add(mesh(sph(.075, 16, 12), '#141012', { scale: [1.25, .9, .9], pos: [0, -.06, .53], mat: { roughness: .35 } }));
  head.add(mesh(sph(.02, 6, 4), '#ffffff', { pos: [-.03, -.03, .6], cast: false }));
  // eyes sit inside the brown patches
  [-1, 1].forEach(sd => {
    head.add(mesh(sph(.05, 14, 10), '#1a1214', { pos: [sd * .17, .04, .4], scale: [1, 1.1, .7], mat: { roughness: .3 }, cast: false }));
    head.add(mesh(sph(.014, 6, 4), '#ffffff', { pos: [sd * .17 - .015, .065, .44], cast: false }));
  });
  // long floppy ears
  [-1, 1].forEach(sd => {
    const ear = mesh(sph(.2, 20, 16), BD, { scale: [.42, 1.25, .8], pos: [sd * .4, -.1, -.02], rot: [0, 0, sd * .18] });
    ear.name = 'ear'; head.add(ear);
  });
  p.add(head);
  p.scale.setScalar(.95);
  return p;
}
// Big Nailong: the same plush, giant size. The inner group squashes when he bounces.
function makeBigNailong() {
  const inner = makeNailong(), g = new THREE.Group();
  inner.name = 'jelly'; inner.scale.setScalar(1); g.add(inner);
  g.scale.setScalar(1.75);
  return g;
}
// Punch, the baby macaque who takes his orangutan plush everywhere. Both sit facing +z, Punch hugging it.
function makePunch() {
  const g = new THREE.Group(), F = '#b08d68', FD = '#957352', SK = '#f0b9a4', O = '#c8652c', OD = '#b05524', OF = '#e9c49c';
  const limb = (parent, a, b, rad, col) => { // a soft limb from point a to point b
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B), m = mesh(cap(rad, len), col);
    m.position.copy(A).lerp(B, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); parent.add(m); return m;
  };
  const eyes = (head, x, y, z, rad) => [-1, 1].forEach(sd => {
    head.add(mesh(sph(rad, 14, 10), '#1c1416', { pos: [sd * x, y, z], scale: [1, 1.1, .6], mat: { roughness: .3 }, cast: false }));
    head.add(mesh(sph(rad * .28, 6, 4), '#ffffff', { pos: [sd * x - rad * .3, y + rad * .4, z + rad * .55], cast: false }));
  });
  // the plush: shaggy orange, bigger than he is, long floppy arms
  const o = new THREE.Group(); o.name = 'plush'; o.position.set(.34, 0, 0); o.rotation.set(0, -.12, -.08); g.add(o);
  o.add(mesh(sph(.36, 24, 18), O, { scale: [1, 1.15, .85], pos: [0, .4, 0] }));
  limb(o, [.3, .62, .05], [.5, .12, .24], .085, OD); limb(o, [-.26, .6, .12], [-.3, .2, .36], .085, OD);
  [-1, 1].forEach(sd => { limb(o, [sd * .2, .14, .12], [sd * .3, .11, .46], .1, OD); o.add(mesh(sph(.095, 12, 10), OF, { pos: [sd * .3, .12, .58], scale: [1, 1.1, .6] })); });
  o.add(mesh(sph(.085, 12, 10), OF, { pos: [.51, .07, .26] }));
  const oh = new THREE.Group(); oh.position.set(0, .98, .03); o.add(oh);
  oh.add(mesh(sph(.33, 28, 20), O));
  oh.add(mesh(sph(.23, 24, 18), OF, { scale: [1.05, .85, .5], pos: [0, .05, .23], cast: false }));
  oh.add(mesh(sph(.19, 24, 18), OF, { scale: [1.15, .8, .75], pos: [0, -.12, .26], cast: false }));
  eyes(oh, .09, .07, .335, .036);
  oh.add(mesh(new THREE.TorusGeometry(.075, .012, 6, 16, Math.PI), '#7a4a34', { pos: [0, -.1, .4], rot: [.15, 0, Math.PI], cast: false }));
  for (let k = -1; k <= 1; k++) oh.add(mesh(new THREE.ConeGeometry(.05, .2, 8), OD, { pos: [k * .07, .36, 0], rot: [0, 0, -k * .5] })); // tuft
  // Punch himself
  const m = new THREE.Group(); m.name = 'punch'; m.position.set(-.26, 0, .1); m.rotation.y = .3; g.add(m);
  m.add(mesh(sph(.25, 24, 18), F, { scale: [1, 1.15, .95], pos: [0, .28, 0] }));
  m.add(mesh(sph(.17, 20, 14), '#d9c0a0', { scale: [1, 1.2, .5], pos: [0, .28, .15], cast: false }));
  [-1, 1].forEach(sd => { limb(m, [sd * .15, .12, .1], [sd * .2, .09, .32], .075, F); m.add(mesh(sph(.075, 12, 10), SK, { pos: [sd * .2, .08, .42], scale: [.9, .75, 1.2] })); });
  limb(m, [.17, .42, .08], [.44, .46, .3], .06, FD); m.add(mesh(sph(.065, 12, 10), SK, { pos: [.5, .47, .32] })); // hugging arm
  limb(m, [-.2, .42, .08], [.1, .3, .34], .06, FD); m.add(mesh(sph(.065, 12, 10), SK, { pos: [.16, .3, .36] }));
  limb(m, [0, .12, -.22], [-.08, .24, -.36], .045, FD); // stubby macaque tail
  const h = new THREE.Group(); h.name = 'phead'; h.position.set(.03, .78, .06); m.add(h);
  h.add(mesh(sph(.31, 28, 20), F));
  [-1, 1].forEach(sd => { // big pink ears
    h.add(mesh(sph(.12, 16, 12), F, { scale: [1, 1.1, .45], pos: [sd * .31, .03, 0], rot: [0, sd * .35, 0] }));
    h.add(mesh(sph(.085, 16, 12), SK, { scale: [1, 1.1, .4], pos: [sd * .325, .03, .035], rot: [0, sd * .35, 0], cast: false }));
  });
  [-1, 1].forEach(sd => h.add(mesh(sph(.14, 20, 14), SK, { scale: [1, 1.05, .5], pos: [sd * .085, .03, .235], cast: false }))); // heart-shaped face
  h.add(mesh(sph(.15, 20, 14), SK, { scale: [1.1, .8, .75], pos: [0, -.11, .235], cast: false }));
  eyes(h, .095, .025, .3, .042);
  [-1, 1].forEach(sd => { h.add(mesh(sph(.013, 6, 5), '#8a5a4c', { pos: [sd * .025, -.065, .345], cast: false })); h.add(mesh(sph(.04, 10, 8), '#ee9a90', { pos: [sd * .15, -.075, .29], scale: [1, .7, .4], cast: false })); });
  h.add(mesh(new THREE.TorusGeometry(.045, .009, 6, 14, Math.PI), '#8a4a44', { pos: [0, -.115, .345], rot: [.2, 0, Math.PI], cast: false }));
  g.scale.setScalar(.95);
  return g;
}
// ---------- playground ----------
const onPlayground = (x, z, pad = .3) => {
  const dx = x - PLAY.x, dz = z - PLAY.z, c = Math.cos(PLAY.ry), n = Math.sin(PLAY.ry);
  return Math.hypot((dx * c - dz * n) / (4.9 * PLAY.s + pad), (dx * n + dz * c) / (3 * PLAY.s + pad)) < 1;
};
let seesaw = null, trampMat = null, slideBall = null, ballAt = -9, partyUntil = 0;
function makePlayground() {
  const g = new THREE.Group(), PINK = '#f28aa5', BLUE = '#6bb6e8', YEL = '#ffd166', MINT = '#7fd1ae', LILAC = '#b9a3ec', WOOD = '#b07a52';
  // soft rubber ground with a lighter rim
  g.add(mesh(cyl(1, 1, .08, 48), '#f7c9a9', { scale: [4.9, 1, 3], pos: [0, .03, 0], receive: true, cast: false }));
  g.add(mesh(cyl(1, 1, .08, 48), '#fbdcc4', { scale: [4.6, 1, 2.7], pos: [0, .045, 0], receive: true, cast: false }));
  // slide: ladder and platform on the left, chute running down to the right
  const sl = new THREE.Group(); sl.position.set(3.1, .08, -.75); sl.rotation.y = Math.PI + .12; g.add(sl);
  [[-.4, -.38], [-.4, .38], [.4, -.38], [.4, .38]].forEach(([x, z]) => sl.add(mesh(cyl(.06, .06, 2.5, 10), PINK, { pos: [x, 1.25, z] }), mesh(sph(.09, 10, 8), YEL, { pos: [x, 2.52, z] })));
  sl.add(mesh(rbox(.95, .1, .9, .04), WOOD, { pos: [0, 1.62, 0] }));
  sl.add(mesh(new THREE.ConeGeometry(.85, .6, 4), LILAC, { pos: [0, 2.8, 0], rot: [0, Math.PI / 4, 0] }));
  for (let k = 0; k < 5; k++) sl.add(mesh(cyl(.035, .035, .72, 8), YEL, { pos: [-.44, .3 + k * .3, 0], rot: [Math.PI / 2, 0, 0] }));
  const ch = new THREE.Vector3(2.15, .22, 0), top = new THREE.Vector3(.45, 1.66, 0), len = ch.distanceTo(top), ang = Math.atan2(ch.y - top.y, ch.x - top.x);
  const chute = new THREE.Group(); chute.position.copy(top).lerp(ch, .5); chute.rotation.z = ang; sl.add(chute);
  chute.add(mesh(rbox(len, .08, .72, .03), BLUE, { receive: true }));
  [-1, 1].forEach(sd => chute.add(mesh(rbox(len, .2, .09, .03), BLUE, { pos: [0, .09, sd * .37] })));
  sl.add(mesh(rbox(.6, .08, .72, .03), BLUE, { pos: [2.36, .2, 0], receive: true }), mesh(cyl(.05, .05, .2, 8), PINK, { pos: [2.4, .1, 0] }));
  slideBall = mesh(sph(.2, 18, 14), '#ff7f8f'); slideBall.add(mesh(new THREE.TorusGeometry(.195, .03, 8, 24), '#ffffff', { cast: false }));
  slideBall.userData.path = [new THREE.Vector3(0, 1.88, 0), new THREE.Vector3(.5, 1.9, 0), new THREE.Vector3(2.15, .5, 0), new THREE.Vector3(2.65, .45, 0), new THREE.Vector3(3.3, .2, .1)];
  sl.add(slideBall);
  // seesaw at the front
  const ss = new THREE.Group(); ss.position.set(.95, .08, 1.25); g.add(ss);
  ss.add(mesh(new THREE.ConeGeometry(.42, .62, 4), MINT, { pos: [0, .28, 0], rot: [0, Math.PI / 4, 0] }));
  seesaw = new THREE.Group(); seesaw.position.y = .58; ss.add(seesaw);
  seesaw.add(mesh(rbox(3.6, .1, .42, .04), YEL));
  [-1, 1].forEach(sd => {
    seesaw.add(mesh(cyl(.52, .52, .1, 24), PINK, { pos: [sd * 1.6, .03, 0], receive: true }));
    seesaw.add(mesh(cyl(.03, .03, .4, 8), MINT, { pos: [sd * .95, .24, 0] }), mesh(cyl(.035, .035, .4, 8), MINT, { pos: [sd * .95, .44, 0], rot: [Math.PI / 2, 0, 0] }));
    const seat = new THREE.Object3D(); seat.name = sd < 0 ? 'seatL' : 'seatR'; seat.position.set(sd * 1.6, .08, 0); seesaw.add(seat);
  });
  // trampoline, big enough for Big Nailong
  const tr = new THREE.Group(); tr.name = 'tramp'; tr.position.set(-2.5, .08, -.55); g.add(tr);
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; tr.add(mesh(cyl(.05, .05, .5, 8), '#8a8398', { pos: [Math.cos(a) * 1.42, .25, Math.sin(a) * 1.42] })); }
  tr.add(mesh(new THREE.TorusGeometry(1.45, .13, 10, 40), BLUE, { rot: [Math.PI / 2, 0, 0], pos: [0, .5, 0] }));
  trampMat = mesh(new THREE.SphereGeometry(1.42, 32, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#4a4a68', { pos: [0, .5, 0], scale: [1, .03, 1], receive: true, cast: false, mat: { side: THREE.DoubleSide } });
  tr.add(trampMat);
  { const top = new THREE.Object3D(); top.name = 'trampTop'; top.position.y = .5; tr.add(top); }
  // sandpit with a castle, bucket and spade
  const sp = new THREE.Group(); sp.position.set(-2.5, .08, 1.68); sp.scale.setScalar(.85); g.add(sp);
  sp.add(mesh(cyl(.8, .8, .14, 28), '#f0d79a', { pos: [0, .07, 0], receive: true, cast: false }), mesh(new THREE.TorusGeometry(.82, .09, 8, 28), MINT, { rot: [Math.PI / 2, 0, 0], pos: [0, .12, 0] }));
  [[-.2, -.1, .2, .34], [.12, -.22, .15, .26], [-.42, .16, .14, .22]].forEach(([x, z, rd, h]) => { sp.add(mesh(cyl(rd * .8, rd, h, 14), '#e6c67f', { pos: [x, .14 + h / 2, z] }), mesh(new THREE.ConeGeometry(rd * .7, rd, 14), '#e6c67f', { pos: [x, .14 + h + rd / 2, z] })); });
  sp.add(mesh(cyl(.14, .1, .22, 14), PINK, { pos: [.4, .25, .2] }), mesh(cyl(.02, .02, .4, 6), BLUE, { pos: [.05, .32, .4], rot: [.3, 0, .3] }), mesh(sph(.08, 10, 8), BLUE, { pos: [.11, .15, .35], scale: [1, 1, .4] }));
  glow(g, [-.3, 3, 3.4], { color: '#ffd9a8', max: 14, dist: 9, bulb: false, halo: .001, pool: false }); // lights their faces at night
  // party lights strung between two posts at the back
  const P = [[-4.25, -1.5], [0, -2.75], [4.25, -1.5]];
  P.forEach(([x, z], k) => { g.add(mesh(cyl(.05, .07, 3.1, 8), WOOD, { pos: [x, 1.55, z] })); if (k === 1) glow(g, [x, 3.15, z + .3], { color: '#ffcf8a', max: 7, dist: 8, halo: 2 }); else g.add(mesh(sph(.1, 10, 8), YEL, { pos: [x, 3.15, z] })); });
  const cols = ['#ff6b6b', '#ffd166', '#6bd47a', '#6bb6ff', '#ff9ad5'];
  for (let s = 0; s < 2; s++) for (let k = 0; k < 9; k++) {
    const u = (k + .5) / 9, c = cols[(k + s * 4) % 5], b = partyBulb(c, k);
    b.position.set(P[s][0] + (P[s + 1][0] - P[s][0]) * u, 3.05 - Math.sin(u * Math.PI) * .5, P[s][1] + (P[s + 1][1] - P[s][1]) * u);
    g.add(b);
  }
  [seesaw, trampMat, slideBall].forEach(live); bake(seesaw); bake(g);
  g.scale.setScalar(PLAY.s);
  return g;
}
// The three friends play here; tap the bonfire and they come over to warm up for a while, then go back.
let crew = [], fireUntil = -9;
function setupCrew() {
  const at = (name, ry) => () => { const p = playground.getObjectByName(name).getWorldPosition(new THREE.Vector3()); return [p.x, p.y, p.z, ry + PLAY.ry]; };
  const cine = (x, z, y = .45) => { const [wx, wz] = local(CINE, x, z); return [wx, y, wz, CINE.ry + Math.PI]; };
  const mk = (x, z) => { const [wx, wz] = local(MARKET, x, z); return [wx, .08, wz, MARKET.ry + Math.PI * .85]; };
  crew = [
    { o: pup, k: 0, play: at('seatL', .75), fire: [4.5, 0, 11.3, 1.15], cinema: cine(-2.3, 3.4), stall: mk(.6, 3.5) },
    { o: punch, k: 0, play: at('seatR', -.45), fire: [5.5, 0, 12.4, 1.05], cinema: cine(-1.3, 4.6), stall: mk(2.4, 3.9) },
    { o: bigNailong, k: 0, play: at('trampTop', -.05), fire: [7.2, 0, 7.5, .25], cinema: cine(3.3, 3.2, 0), stall: mk(-2.1, 2.2) },
    // small Nailong lives on the swing and only joins the world while he's off it
    { o: nailong, k: 0, swing: true, fire: [9.1, 0, 11.7, -1.1], cinema: cine(1.4, 4.6), stall: mk(4.4, 3.6), play: () => { const p = swing.getObjectByName('swingSeat').getWorldPosition(new THREE.Vector3()); return [p.x, p.y, p.z, refs.tree.rotation.y + Math.PI / 2 - .25]; } },
  ];
}
let crewAt = 0;
function updateCrew(dt, t, calm) {
  dt = Math.min(.5, Math.max(dt, t - crewAt)); crewAt = t; // real time, so slow phones still get everyone there
  const party = t < partyUntil ? 1 : 0;
  if (!calm) seesaw.rotation.z = Math.sin(t * (party ? 4.6 : 2.1)) * (crew[0].k + crew[1].k > .1 ? .05 : party ? .24 : .17);
  playground.updateWorldMatrix(true, true);
  crew.forEach((c, i) => {
    if (c.k === 0) c.dest = crewPlace;
    const want = t < fireUntil && c.dest === crewPlace ? 1 : 0; // called somewhere else? go home first
    c.k = calm ? want : THREE.MathUtils.clamp(c.k + Math.sign(want - c.k) * dt / (3 + i * .35), 0, 1);
    if (c.swing) {
      const home = c.k === 0 ? swing : world;
      if (c.o.parent !== home) { if (home === world) c.o.rotation.set(0, c.play()[3], 0); home.add(c.o); if (home === swing) sitOnSwing(); }
      if (home === swing) return;
    }
    const a = c.play(), b = c[c.dest], e = ease(c.k), going = c.k > 0 && c.k < 1;
    c.o.position.set(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e + (going ? Math.abs(Math.sin(c.k * Math.PI * 7)) * .55 : 0), a[2] + (b[2] - a[2]) * e);
    let ry = c.k < .5 ? a[3] : b[3];
    if (going) ry = want ? Math.atan2(b[0] - a[0], b[2] - a[2]) : Math.atan2(a[0] - b[0], a[2] - b[2]);
    const d = Math.atan2(Math.sin(ry - c.o.rotation.y), Math.cos(ry - c.o.rotation.y));
    c.o.rotation.y += d * (calm ? 1 : Math.min(1, dt * 7));
  });
  // a ball rolls down the slide every so often, or when you tap the playground
  if (!calm && t - ballAt > 9) ballAt = t;
  const u = THREE.MathUtils.clamp((t - ballAt) / 1.9, 0, 1), p = slideBall.userData.path, f = (calm ? 0 : u * u * (1.6 - .6 * u)) * (p.length - 1), n = Math.min(p.length - 2, Math.floor(f));
  slideBall.position.lerpVectors(p[n], p[n + 1], f - n); slideBall.rotation.z = -f * 3.2;
  const fade = t - ballAt; slideBall.scale.setScalar(fade > 4 && fade < 9 && !calm ? Math.max(.001, 1 - (fade - 4) * 3) : Math.min(1, .001 + Math.max(0, fade) * 5));
}
function makeLamp() {
  const l = new THREE.Group();
  l.add(mesh(cyl(.09, .12, 3, 10), '#5b5566', { pos: [0, 1.5, 0] }));
  l.add(mesh(cyl(.25, .3, .14, 12), '#5b5566', { pos: [0, .07, 0] }));
  l.add(mesh(new THREE.ConeGeometry(.36, .3, 6), '#4a4555', { pos: [0, 3.35, 0] }));
  lampBulb = mesh(sph(.2, 16, 12), new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd77a', emissiveIntensity: .6 }), { pos: [0, 3.08, 0], cast: false });
  l.add(lampBulb);
  lampLight = new THREE.PointLight('#ffd98a', 0, 9, 1.6); lampLight.position.set(0, 3, 0); l.add(lampLight);
  return l;
}
function makeClock() {
  const c = new THREE.Group();
  c.add(mesh(rbox(1.5, 4.2, 1.5, .1), '#f5ead8', { pos: [0, 2.1, 0] }));
  c.add(mesh(rbox(1.7, .2, 1.7, .06), '#e2d2bd', { pos: [0, 4.2, 0] }));
  c.add(mesh(new THREE.ConeGeometry(1.35, 1.6, 4), '#8a7bd1', { pos: [0, 5.1, 0], rot: [0, Math.PI / 4, 0] }));
  c.add(mesh(sph(.12, 10, 8), '#f2b64a', { pos: [0, 5.95, 0] }));
  c.add(mesh(rbox(.6, 1, .1, .05), '#a7765b', { pos: [0, .5, .76] }));
  clockCanvas = document.createElement('canvas'); clockCanvas.width = clockCanvas.height = 256;
  clockTex = new THREE.CanvasTexture(clockCanvas); clockTex.colorSpace = THREE.SRGBColorSpace;
  [[0, 0, .77], [Math.PI / 2, .77, 0], [Math.PI, 0, -.77], [-Math.PI / 2, -.77, 0]].forEach(([ry, x, z]) => {
    const face = new THREE.Mesh(new THREE.CircleGeometry(.52, 40), new THREE.MeshStandardMaterial({ map: clockTex, emissiveMap: clockTex, roughness: .6 }));
    clockFaces.push(face.material);
    face.position.set(x, 3.1, z); face.rotation.y = ry; c.add(face);
    const rim = mesh(new THREE.TorusGeometry(.53, .06, 8, 40), '#7d6fc4', { pos: [x, 3.1, z], rot: [0, ry, 0], cast: false }); c.add(rim);
  });
  drawClock();
  glow(c, [0, 1.25, .95], { color: '#ffc979', max: 4, dist: 5, halo: 1.3 }).bulb.scale.setScalar(.55);
  const top = glow(c, [0, 5.95, 0], { color: '#ffd36b', max: 3, dist: 6, halo: 1.6 }); top.bulb.scale.setScalar(.75);
  return c;
}
function drawClock() {
  const x = clockCanvas.getContext('2d'), d = new Date(), s = 256, c = s / 2;
  x.fillStyle = '#fffdf6'; x.fillRect(0, 0, s, s);
  x.strokeStyle = '#5b4f8a'; x.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2; x.lineWidth = i % 3 ? 5 : 9;
    x.beginPath(); x.moveTo(c + Math.sin(a) * 96, c - Math.cos(a) * 96); x.lineTo(c + Math.sin(a) * 110, c - Math.cos(a) * 110); x.stroke();
  }
  const h = (d.getHours() % 12 + d.getMinutes() / 60) / 12 * Math.PI * 2, m = d.getMinutes() / 60 * Math.PI * 2;
  x.strokeStyle = '#2c2226';
  x.lineWidth = 12; x.beginPath(); x.moveTo(c, c); x.lineTo(c + Math.sin(h) * 55, c - Math.cos(h) * 55); x.stroke();
  x.lineWidth = 8; x.beginPath(); x.moveTo(c, c); x.lineTo(c + Math.sin(m) * 85, c - Math.cos(m) * 85); x.stroke();
  x.fillStyle = '#d6546f'; x.beginPath(); x.arc(c, c, 11, 0, 7); x.fill();
  clockTex.needsUpdate = true;
}
function makeMailbox() {
  const m = new THREE.Group();
  m.add(mesh(rbox(.22, 1.5, .22, .05), '#8a5c3c', { pos: [0, .75, 0] }));
  const bx = new THREE.Group(); bx.position.set(0, 1.7, 0);
  bx.add(mesh(rbox(.75, .55, 1.1, .1), '#6e9a7f', { pos: [0, -.05, 0] }));
  bx.add(mesh(cyl(.375, .375, 1.1, 20, 1), '#6e9a7f', { rot: [Math.PI / 2, 0, 0], pos: [0, .2, 0], scale: [1, 1, .6] }));
  bx.add(mesh(rbox(.6, .5, .05, .03), '#5c8a6e', { pos: [0, .05, .57] }));
  m.add(bx);
  mailFlag = new THREE.Group(); mailFlag.position.set(.42, 1.55, -.3);
  mailFlag.add(mesh(box(.05, .7, .05), '#c9475f', { pos: [0, .35, 0] }), mesh(box(.05, .26, .34), '#d6546f', { pos: [0, .6, .15] }));
  m.add(mailFlag);
  letter = mesh(rbox(.5, .34, .05, .02), '#fffdf6', { pos: [0, 2.05, .6], rot: [.2, 0, 0] });
  letter.add(mesh(sph(.07, 10, 8), '#d6546f', { pos: [0, 0, .04], scale: [1, 1, .4], cast: false }));
  m.add(letter);
  return m;
}
function makeHouse() {
  const h = new THREE.Group();
  h.add(mesh(rbox(4.2, 3, 3.4, .14), '#fff6ea', { pos: [0, 1.5, 0], receive: true }));
  // roof: triangular prism
  const sh = new THREE.Shape(); sh.moveTo(-2.6, 0); sh.lineTo(0, 2.1); sh.lineTo(2.6, 0); sh.lineTo(-2.6, 0);
  const roof = new THREE.ExtrudeGeometry(sh, { depth: 3.9, bevelEnabled: true, bevelThickness: .12, bevelSize: .12, bevelSegments: 3 });
  roof.translate(0, 0, -1.95);
  h.add(mesh(roof, '#d6546f', { pos: [0, 2.95, 0] }));
  h.add(mesh(rbox(.5, 1.2, .5, .06), '#b5714f', { pos: [1.25, 4.5, -.6] }));
  // heart on the gable
  const hs = new THREE.Shape(); hs.moveTo(0, -.25); hs.bezierCurveTo(-.5, .1, -.25, .45, 0, .2); hs.bezierCurveTo(.25, .45, .5, .1, 0, -.25);
  h.add(mesh(new THREE.CircleGeometry(.42, 30), '#f2b64a', { pos: [0, 3.85, 2.02], cast: false }));
  h.add(mesh(new THREE.ExtrudeGeometry(hs, { depth: .05, bevelEnabled: false }), '#d6546f', { pos: [0, 3.85, 2.04], cast: false }));
  // door + windows
  h.add(mesh(rbox(.85, 1.55, .1, .08), '#8a5a3c', { pos: [0, .78, 1.72] }));
  h.add(mesh(sph(.06, 8, 6), '#f2b64a', { pos: [.25, .8, 1.8], cast: false }));
  windows = [];
  [[-1.35, 1.7], [1.35, 1.7]].forEach(([x, y]) => {
    const w = new THREE.Mesh(rbox(.9, .8, .08, .05), new THREE.MeshStandardMaterial({ color: '#ffe7a3', emissive: '#ffcf6b', emissiveIntensity: 0, roughness: .5 }));
    w.position.set(x, y, 1.72); windows.push(w); h.add(w);
    h.add(mesh(box(.06, .8, .05), '#fff6ea', { pos: [x, y, 1.78], cast: false }), mesh(box(.9, .06, .05), '#fff6ea', { pos: [x, y, 1.78], cast: false }));
    h.add(mesh(rbox(1, .12, .3, .04), '#b9806a', { pos: [x, y - .48, 1.82] }));
  });
  // path stones to the road
  for (let i = 0; i < 3; i++) h.add(mesh(cyl(.32, .32, .06, 12), '#e6d6c3', { pos: [-.1 + i * .05, .03, 2.3 + i * .7], cast: false, receive: true }));
  // bushes
  [[-2.4, 1.3], [2.4, 1.3]].forEach(([x, z]) => h.add(mesh(new THREE.IcosahedronGeometry(.55, 1), '#86c275', { pos: [x, .4, z] })));
  return h;
}
function makeBalloon() {
  const b = new THREE.Group();
  const env = mesh(sph(1.4, 24, 18), new THREE.MeshStandardMaterial({ color: '#f6a5b5', roughness: .7 }), { scale: [1, 1.15, 1] });
  b.add(env);
  b.add(mesh(sph(1.42, 24, 18, 0), '#fbd48a', { scale: [.35, 1.16, 1.01] }));
  b.add(mesh(sph(1.42, 24, 18), '#fbd48a', { scale: [1.01, 1.16, .35] }));
  const rope = cyl(.02, .02, 1.1, 4);
  [[-.4, -.4], [.4, -.4], [-.4, .4], [.4, .4]].forEach(([x, z]) => b.add(mesh(rope, '#8a5c3c', { pos: [x * .9, -1.9, z * .9] })));
  b.add(mesh(rbox(.75, .5, .75, .08), '#b9806a', { pos: [0, -2.65, 0] }));
  b.add(mesh(cyl(.14, .18, .16, 10), '#5b5566', { pos: [0, -2.08, 0] }));
  balloonFire = new THREE.Group(); balloonFire.position.set(0, -1.9, 0);
  balloonFire.add(new THREE.Mesh(new THREE.ConeGeometry(.16, .55, 10), new THREE.MeshStandardMaterial({ color: '#ffe07a', emissive: '#ff8a2a', emissiveIntensity: 2 })));
  balloonFire.add(new THREE.Mesh(new THREE.ConeGeometry(.08, .32, 8), new THREE.MeshStandardMaterial({ color: '#fff6d0', emissive: '#ffd36b', emissiveIntensity: 2.4 })));
  balloonFire.children[0].position.y = .2; balloonFire.children[1].position.y = .12;
  b.add(balloonFire);
  balloonEnv = env.material;
  const k = glow(b, [0, -1.75, 0], { color: '#ff9a45', max: 6, dist: 7, flicker: .45, bulb: false, halo: 2.4, pool: false, everywhere: true }); k.fire = true;
  return b;
}
function makeCloud(s) {
  const c = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: .95 });
  [[0, 0, 0, 1.4], [-1.3, -.2, .2, 1], [1.4, -.15, -.1, 1.1], [.3, .6, 0, 1], [-.5, .3, -.5, .9]].forEach(([x, y, z, r]) => {
    const p = new THREE.Mesh(sph(r, 16, 12), m); p.position.set(x, y, z); c.add(p);
  });
  c.scale.setScalar(s);
  return c;
}
function makePin(album, coverUrl, i) {
  const p = new THREE.Group();
  p.add(mesh(cyl(.06, .07, 1.5, 8), '#8a5c3c', { pos: [0, .75, 0] }));
  const card = new THREE.Group(); card.position.set(0, 1.75, 0); card.rotation.z = (i % 2 ? 1 : -1) * .06;
  card.add(mesh(rbox(1.05, 1.2, .08, .03), '#ffffff', { pos: [0, 0, 0] }));
  const url = album && coverUrl(album);
  const photoMat = new THREE.MeshStandardMaterial({ color: url ? '#ffffff' : '#f3c8d2', roughness: .6 });
  paintingMats.push(photoMat);
  if (url) new THREE.TextureLoader().load(url, t => {
    t.colorSpace = THREE.SRGBColorSpace;
    const a = t.image.width / t.image.height; // cover-crop into a square
    if (a > 1) { t.repeat.set(1 / a, 1); t.offset.set((1 - 1 / a) / 2, 0); } else { t.repeat.set(1, a); t.offset.set(0, (1 - a) / 2); }
    photoMat.map = t; photoMat.emissiveMap = t; photoMat.needsUpdate = true;
  });
  [.05, -.05].forEach(z => {
    const ph = new THREE.Mesh(new THREE.PlaneGeometry(.86, .86), photoMat); ph.position.set(0, .1, z);
    if (z < 0) ph.rotation.y = Math.PI; card.add(ph);
  });
  card.add(mesh(sph(.06, 10, 8), '#d6546f', { pos: [0, .56, .07], cast: false }));
  // little lamp on a hook above the photo, shining on both sides
  card.add(mesh(cyl(.02, .02, .3, 6), '#4a4555', { pos: [0, .74, 0], cast: false }));
  card.add(mesh(new THREE.ConeGeometry(.15, .14, 10), '#4a4555', { pos: [0, .93, 0], cast: false }));
  const lamp = glow(card, [0, .8, 0], { color: '#ffe3a8', real: false, pool: false, halo: 1.2 }); lamp.bulb.scale.setScalar(.6);
  if (!album) {
    const plus = mat('#ffffff');
    card.add(mesh(box(.36, .08, .03), plus, { pos: [0, .1, .07], cast: false }), mesh(box(.08, .36, .03), plus, { pos: [0, .1, .07], cast: false }));
  }
  p.add(card);
  return p;
}

// ---------- the two of us ----------
const SKIN = '#f4d3bd';
function person(her) {
  const p = new THREE.Group(), legs = [], arms = [];
  const s = her ? .92 : 1;
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(side * .13, .62, 0);
    leg.add(mesh(cap(.1, .38), her ? SKIN : '#4f74a8', { pos: [0, -.28, 0] }));
    leg.add(mesh(sph(.13, 12, 10), her ? '#2a2228' : '#f5f3ef', { scale: [1, .6, 1.4], pos: [0, -.56, .05] }));
    p.add(leg); legs.push(leg);
  }
  if (her) {
    p.add(mesh(cyl(.24, .44, .45, 24), '#eaa4b4', { pos: [0, .68, 0] }));
    p.add(mesh(cap(.25, .32), '#1f1b22', { pos: [0, 1.1, 0] }));
  } else {
    p.add(mesh(cap(.2, .12), '#4f74a8', { pos: [0, .72, 0] }));
    p.add(mesh(cap(.27, .36), '#f7f5f1', { pos: [0, 1.12, 0] }));
  }
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * (her ? .3 : .33), 1.35, 0);
    arm.add(mesh(cap(.075, .4), SKIN, { pos: [0, -.27, 0] }));
    arm.add(mesh(sph(.11, 12, 10), her ? '#1f1b22' : '#f7f5f1', { pos: [0, -.04, 0] }));
    arm.rotation.z = side * .12; p.add(arm); arms.push(arm);
  }
  const head = new THREE.Group(); head.position.set(0, 1.86, 0);
  head.add(mesh(sph(.4, 28, 20), SKIN));
  [-1, 1].forEach(side => {
    head.add(mesh(sph(.045, 10, 8), '#2a1e1a', { pos: [side * .14, 0, .37], cast: false }));
    head.add(mesh(sph(.06, 10, 8), '#f29aa8', { pos: [side * .24, -.1, .31], scale: [1, .6, .4], mat: { transparent: true, opacity: .7 }, cast: false }));
  });
  head.add(mesh(new THREE.TorusGeometry(.06, .015, 6, 12, Math.PI), her ? '#c4475f' : '#a5604f', { pos: [0, -.12, .38], rot: [0, 0, Math.PI], cast: false }));
  if (her) {
    head.add(mesh(sphP(.43, 28, 20, 0, Math.PI * 2, 0, Math.PI * .55), '#171213', { pos: [0, .03, -.02], rot: [-.25, 0, 0] }));
    head.add(mesh(cap(.3, .5), '#171213', { pos: [0, -.35, -.18], scale: [1.35, 1, .7] }));
    head.add(mesh(sphP(.3, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#171213', { pos: [0, .12, .18], scale: [1.15, .7, .8], rot: [.9, 0, 0] }));
  } else {
    head.add(mesh(sphP(.43, 28, 20, 0, Math.PI * 2, 0, Math.PI * .5), '#2a1e1a', { pos: [0, .05, -.03], rot: [-.3, 0, 0] }));
    head.add(mesh(sphP(.28, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#2a1e1a', { pos: [.04, .16, .2], scale: [1.25, .55, .8], rot: [1, 0, -.15] }));
  }
  p.add(head);
  p.scale.setScalar(s * 1.3);
  p.userData = { legs, arms, head };
  return p;
}
function makeAvatars() {
  const a = new THREE.Group();
  const him = person(false), her = person(true);
  him.position.x = .5; her.position.x = -.5;
  him.userData.arms[0].rotation.z = -.55; her.userData.arms[1].rotation.z = .55; // holding hands
  const bob = group(him, her); bob.name = 'bob';
  a.add(bob);
  a.userData = { him, her, bob };
  return a;
}

// ---------- layout on the island ----------
const STOPS = { tree: .12, lamp: .26, clock: .48, ideas: .815, house: .955, rest: .87 };
let curT = STOPS.rest, walking = null;
function placeOnRoad(obj, t, side, off = 1.7) {
  const p = curve.getPointAt(t), tg = curve.getTangentAt(t);
  obj.position.set(p.x - tg.z * side * off, 0, p.z + tg.x * side * off);
  return obj;
}
function facing(obj, t, dir = 1) {
  const tg = curve.getTangentAt(t);
  obj.rotation.y = Math.atan2(tg.x * dir, tg.z * dir);
}

function build() {
  bulbMats.clear(); glows.length = 0; archBulbs.length = 0; archGlowMats.length = 0; building = 'home';
  world = new THREE.Group(); scene.add(world);
  world.add(bake(makeIsland()));
  road = bake(makeRoad()); world.add(road);

  const tree = tappable(makeTree(), 'tree', null); tree.position.set(-13.4, 0, -1.4); tree.rotation.y = -.25; world.add(tree);
  const lamp = tappable(makeLamp(), 'lamp', null); placeOnRoad(lamp, STOPS.lamp - .03, 1, 1.4); world.add(lamp);
  const clk = tappable(makeClock(), 'calendar', 'Our plans', { stop: STOPS.clock }); clk.position.set(-1.5, .9, -6.6); clk.rotation.y = .15; world.add(clk);
  const mb = tappable(makeMailbox(), 'ideas', 'Date ideas', { stop: STOPS.ideas }); placeOnRoad(mb, STOPS.ideas - .015, -1, 1.5); mb.rotation.y = -.5; world.add(mb);
  const house = tappable(makeHouse(), 'memories', 'Memories', { stop: STOPS.house }); house.position.set(10.4, 0, -5.2); house.rotation.y = -.35; world.add(house);
  const post = tappable(makePostbox(), 'notes', 'Love notes', { stop: .6 }); post.position.set(5.6, 0, -5.2); post.rotation.y = .1; world.add(post);
  refs = { tree, lamp, clk, mb, house, post };
  building = 'home';
  [[.04, -1], [.72, 1]].forEach(([t, side]) => { const l = streetLamp(); placeOnRoad(l, t, side, 1.45); world.add(l); });
  { const porch = glow(house, [0, 2.45, 2.0], { color: '#ffc979', max: 7, dist: 7 }); porch.bulb.scale.setScalar(.6); }
  [[-13, -8.4], [-2, 12.6], [14.4, 4.6]].forEach(([x, z]) => { const g = gardenLantern(); g.position.set(x, 0, z); world.add(g); });
  extras = new THREE.Group(); world.add(extras);
  balloon = tappable(makeBalloon(), 'fly', null, { island: '*' }); balloon.position.set(4.5, 12, -13); world.add(balloon);
  pinsGroup = new THREE.Group(); world.add(pinsGroup);
  buildGarden(); bake(gardenFlowers); bake(gardenWinter);
  { const f = tappable(makeBonfire(), 'fire', null); f.position.set(7.2, 0, 10.4); world.add(f); }
  playground = tappable(makePlayground(), 'playground', null); playground.position.set(PLAY.x, 0, PLAY.z); playground.rotation.y = PLAY.ry; world.add(playground);
  pup = tappable(makePup(), 'pup', null); world.add(pup);
  bigNailong = tappable(makeBigNailong(), 'bigNailong', null); world.add(bigNailong);
  punch = tappable(makePunch(), 'punch', null); world.add(punch);
  buildAreas(); setupCrew();
  buildIslands();

  avatars = tappable(makeAvatars(), 'us', null); world.add(avatars);
  setAvatarT(curT); facing(avatars, curT, -1); avatars.rotation.y += Math.PI * .15;

  clouds = [];
  [[-18, 12, -20, 1.4], [16, 14, -24, 1.7], [-4, 16, -30, 1.2], [28, 11, -6, 1.3], [-30, 10, -2, 1.1]].forEach(([x, y, z, s], i) => {
    const c = makeCloud(s); c.position.set(x, y, z); c.userData.speed = .15 + i * .04; clouds.push(c); scene.add(c);
  });
  smoke = [];
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(sph(.28, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff', transparent: true, opacity: .7, roughness: 1 }));
    s.userData.phase = i / 4; smoke.push(s); world.add(s);
  }
}

function setAvatarT(t) {
  curT = t;
  const p = curve.getPointAt(Math.min(Math.max(t, 0), 1));
  avatars.position.set(p.x, .05, p.z);
}

// ---------- lights & time of day ----------
function applyTod() {
  const c = TOD[tod], night = tod === 'night';
  { // screen-space sky gradient, matching the "Day N" overlay colours
    const cv = sky.image, x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, cv.height);
    g.addColorStop(0, c.top); g.addColorStop(.78, c.bottom); g.addColorStop(1, c.bottom);
    x.fillStyle = g; x.fillRect(0, 0, cv.width, cv.height); sky.needsUpdate = true;
  }
  scene.fog = new THREE.Fog(c.fog, 70, 220);
  lights.hemi.color.set(c.hemiSky); lights.hemi.groundColor.set(c.hemiGround); lights.hemi.intensity = c.hemiI;
  lights.sun.color.set(c.sun); lights.sun.intensity = c.sunI; aimSun();
  sunMesh.position.set(...c.sunPos).normalize().multiplyScalar(120);
  sunMesh.material.color.set(night ? '#fdf3d6' : tod === 'day' ? '#ffe68a' : '#ffbb88');
  sunMesh.scale.setScalar(night ? 4 : 6);
  stars.visible = night;
  lampLight.intensity = night ? 9 : tod === 'evening' ? 3 : 0;
  lampBulb.material.emissiveIntensity = night ? 2.2 : tod === 'evening' ? 1.2 : .3;
  windows.forEach(w => { w.material.emissiveIntensity = night ? 1.6 : tod === 'evening' ? .8 : 0; });
  clouds.forEach(cl => cl.children.forEach(m => {
    const col = night ? '#5b66a3' : tod === 'evening' ? '#f8dbe3' : '#ffffff';
    m.material.color.set(col); m.material.emissive.set(col); m.material.emissiveIntensity = night ? .25 : .55;
  }));
  renderer.toneMappingExposure = night ? 1.05 : 1;
  applyGlows();
}

// ---------- labels (HTML pills that follow 3D points) ----------
function makeLabels() {
  labelLayer.innerHTML = ''; labels = [];
  for (const o of tappables) {
    if (!o.userData.label) continue;
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'w3-label' + (o.userData.small ? ' small' : ''); el.textContent = o.userData.label;
    o.userData.labelEl = el;
    el.addEventListener('click', e => { e.stopPropagation(); activate(o); });
    labelLayer.append(el);
    const h = o.userData.labelH ?? (o.userData.act === 'memories' ? 5.6 : o.userData.act === 'calendar' ? 6.6 : o.userData.act === 'notes' ? 3.4 : 3);
    labels.push({ el, obj: o, h });
    if (o.userData.act === 'notes') notesLabel = el;
  }
}
const _v = new THREE.Vector3();
function updateLabels() {
  const w = container.clientWidth, h = container.clientHeight, shown = [];
  for (const l of labels) {
    const isl = l.obj.userData.island;
    if (flight || (isl !== island && isl !== '*')) { l.el.style.display = 'none'; continue; }
    if (l.obj.userData.globePin && !pinFacing(l.obj)) { l.el.style.display = 'none'; continue; }
    l.obj.getWorldPosition(_v); _v.y += l.h; _v.project(camera);
    const vis = _v.z < 1 && Math.abs(_v.x) < 1.2 && Math.abs(_v.y) < 1.2;
    l.el.style.display = vis ? '' : 'none';
    if (vis) { l.x = (_v.x + 1) / 2 * w; l.y = (1 - _v.y) / 2 * h; l.w ||= l.el.offsetWidth; l.ht ||= l.el.offsetHeight; shown.push(l); }
  }
  // stack labels that would cover each other: the lower one stays, the other slides up
  if (island === 'home') shown.sort((a, b) => b.y - a.y);
  shown.forEach((l, i) => {
    let y = l.y;
    if (island === 'home') for (let j = 0; j < i; j++) { const o = shown[j]; if (Math.abs(o.x - l.x) < (o.w + l.w) / 2 + 4 && Math.abs(o.py - y) < (o.ht + l.ht) / 2 + 4) y = o.py - (o.ht + l.ht) / 2 - 4; }
    l.py = y; l.off = (l.off ?? y - l.y) + (y - l.y - (l.off ?? y - l.y)) * .15;
    l.el.style.transform = `translate(${l.x.toFixed(1)}px, ${(l.y + l.off).toFixed(1)}px) translate(-50%, -100%)`;
  });
}

// ---------- camera: drag to spin, pinch/scroll to zoom ----------
const cam = { theta: .25, phi: 1.08, r: 30, tr: 30, tt: .25, tp: 1.08, target: new THREE.Vector3(0, 1, 0), goal: new THREE.Vector3(0, 1, 0), home: new THREE.Vector3(0, 1, 0), minR: 12, maxR: 46, idle: 0 };
let drag = null, pointers = new Map(), pinch0 = 0, moved = 0;
function fitDistance() {
  const aspect = container.clientWidth / Math.max(1, container.clientHeight);
  const v = THREE.MathUtils.degToRad(camera.fov) / 2, hfov = Math.atan(Math.tan(v) * aspect);
  const rr = ISLANDS[island]?.r ?? R;
  const need = (aspect < .8 ? rr * (island === 'home' ? .57 : 1.08) : rr + (island === 'home' ? -.8 : 1.6)) / Math.tan(Math.min(v, hfov));
  return THREE.MathUtils.clamp(need * (aspect < .8 ? 1 : .84), 20, 110);
}
function updateCamera(dt) {
  const k = 1 - Math.pow(.0015, dt);
  cam.idle += dt;
  if (!drag && cam.idle > 5 && !reduced()) cam.tt += dt * .035; // gentle auto-spin when nobody touches it
  cam.theta += (cam.tt - cam.theta) * k; cam.phi += (cam.tp - cam.phi) * k; cam.r += (cam.tr - cam.r) * k;
  cam.target.lerp(cam.goal, k);
  const portrait = container.clientHeight > container.clientWidth;
  const lift = portrait ? 3.2 : 1.2; // keep the island below the "Day N" counter
  camera.position.set(
    cam.target.x + cam.r * Math.sin(cam.phi) * Math.sin(cam.theta),
    cam.target.y + lift + cam.r * Math.cos(cam.phi),
    cam.target.z + cam.r * Math.sin(cam.phi) * Math.cos(cam.theta));
  camera.lookAt(cam.target.x, cam.target.y + lift, cam.target.z);
}
function onDown(e) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) { drag = { x: e.clientX, y: e.clientY }; moved = 0; }
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); }
  cam.idle = 0;
}
function onMove(e) {
  if (!pointers.has(e.pointerId)) { hover(e); return; }
  const prev = pointers.get(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch0) cam.tr = THREE.MathUtils.clamp(cam.tr * pinch0 / d, cam.minR, cam.maxR);
    pinch0 = d; moved = 99; return;
  }
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y; moved += Math.abs(dx) + Math.abs(dy);
  cam.tt -= dx * .006; cam.tp = THREE.MathUtils.clamp(cam.tp - dy * .004, .62, 1.32);
  cam.idle = 0;
}
function onUp(e) {
  const wasTap = pointers.size === 1 && moved < 8;
  pointers.delete(e.pointerId); if (!pointers.size) { drag = null; pinch0 = 0; }
  if (wasTap && e.type === 'pointerup') tap(e);
}
function onWheel(e) {
  e.preventDefault(); cam.idle = 0;
  cam.tr = THREE.MathUtils.clamp(cam.tr * (1 + Math.sign(e.deltaY) * .1), cam.minR, cam.maxR);
}

// ---------- picking ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(tappables.filter(o => o.userData.island === island || o.userData.island === '*'), true);
  for (const h of hits) { let o = h.object; while (o && !o.userData.act) o = o.parent; if (o) return o; }
  return null;
}
function hover(e) {
  if (coarse()) return;
  const o = pick(e);
  if (o !== hovered) { hovered = o; renderer.domElement.style.cursor = o ? 'pointer' : 'grab'; }
}
function tap(e) {
  const o = pick(e); if (o) activate(o, e);
}
function screenOf(obj, dy = 2) {
  obj.getWorldPosition(_v); _v.y += dy; _v.project(camera);
  const r = renderer.domElement.getBoundingClientRect();
  return [r.left + (_v.x + 1) / 2 * r.width, r.top + (1 - _v.y) / 2 * r.height];
}
function bubble(text, obj, dy) {
  const [x, y] = screenOf(obj, dy);
  const b = document.createElement('div'); b.className = 'fx-bubble'; b.textContent = text;
  b.style.left = x + 'px'; b.style.top = y + 'px'; document.body.append(b); setTimeout(() => b.remove(), 1600);
}
let bounceH = .5, wheeUntil = 0, yipAt = -9, boingAt = -9, punchAt = -9, hopAt = -9;
// Tap us: "huss, huss, huss!" (her, him, then both), a hop and a lean-in on each beat.
const HUSS = .45;
let hussAt = -9, hussSaid = 3;
function huss(t) {
  const { him, her, bob } = avatars.userData, h = t - hussAt, beat = Math.floor(h / HUSS);
  if (walking || beat > 2) { him.rotation.z = her.rotation.z = 0; hussSaid = 3; return; }
  const up = Math.sin((h / HUSS - beat) * Math.PI);
  if (!reduced()) {
    bob.position.y = up * (beat === 2 ? .45 : .22);
    her.rotation.z = beat !== 1 ? -up * .16 : 0;
    him.rotation.z = beat !== 0 ? up * .16 : 0;
  }
  while (hussSaid <= beat) {
    const who = [her, him, avatars][hussSaid], last = hussSaid === 2, k = avatars.userData.base || 1;
    bubble(last ? 'huss! 💕' : 'huss', who, (last ? 3.5 : 2.7) * k);
    const [x, y] = screenOf(who, 2.4 * k); window.FX?.hearts(x, y, last ? 8 : 3);
    hussSaid++;
  }
}
function activate(o, e) {
  const d = o.userData, now = clock.elapsedTime;
  if (d.act === 'nailong') { wheeUntil = now + 3.2; bubble('wheee! 💛', o, 1.8); const [x, y] = screenOf(o, 1); window.FX?.hearts(x, y, 6, ['💛', '✨']); return; }
  if (d.act === 'pup') { yipAt = now; bubble('woof! 🐾', o, 1.6); const [x, y] = screenOf(o, 1); window.FX?.hearts(x, y, 5, ['🐾', '💕']); return; }
  if (d.act === 'us') { if (!walking && hussSaid > 2) { hussAt = now; hussSaid = 0; } return; }
  if (d.act === 'bigNailong') { boingAt = now; bubble('BOING! 💛', o, 3.4); const [x, y] = screenOf(o, 2.4); window.FX?.hearts(x, y, 10, ['💛', '✨', '⭐']); return; }
  if (d.act === 'punch') { punchAt = now; bubble('ooh ooh! 🐒', o, 1.5); const [x, y] = screenOf(o, 1); window.FX?.hearts(x, y, 6, ['🍌', '🧡', '🐒']); return; }
  if (d.act === 'tree') { wheeUntil = now + 1.6; return; }
  if (d.act === 'lamp') { const [x, y] = screenOf(o, 3.2); window.FX?.hearts(x, y, 5, ['✨', '⭐']); return; }
  if (d.act === 'fly') { if (!flight) showFlyMenu(); return; }
  if (d.act === 'globe') { globeBoost = now + 2.5; const [x, y] = screenOf(o, 4.6); window.FX?.hearts(x, y, 6, ['🌍', '✈️', '💕']); return; }
  if (d.act === 'playground') { partyUntil = now + 4; ballAt = now; fireUntil = -9; bubble('play time! 🛝', o, 3.6); const [x, y] = screenOf(o, 2); window.FX?.hearts(x, y, 10, ['🎈', '✨', '💛', '⭐']); return; }
  if (d.act === 'fire') { fireBoost = now + 2.2; fireUntil = now + 25; crewPlace = 'fire'; const [x, y] = screenOf(o, 1.4); window.FX?.hearts(x, y, 7, ['🔥', '✨', '🧡']); return; }
  if (d.act === 'fountain') { const [x, y] = screenOf(o, 1.6); window.FX?.hearts(x, y, 6, ['💧', '💙', '✨']); fountainBoost = now + 2; return; }
  if (d.act === 'drive' && carRun) { bubble('beep beep! 🏎️', car, 1.8); const [x, y] = screenOf(car, 1); window.FX?.hearts(x, y, 6, ['💨', '✨', '💕']); return; }
  if (d.act === 'beach' || d.act === 'wheel' || d.act === 'drive' || d.act === 'yard') return startOuting(d.act);
  if (d.act === 'cinema') { crewPlace = 'cinema'; fireUntil = now + 27; return startOuting('cinema'); }
  if (d.act === 'stall') { crewPlace = 'stall'; fireUntil = now + 16; return startOuting('stall', { stall: d.stall }); }
  if (d.act === 'noPlaces') return handlers.memories?.();
  endOuting();
  const go = () => {
    if (d.act === 'album') return handlers.album?.(d.id);
    if (d.act === 'newAlbum') return handlers.newAlbum?.();
    handlers[d.act]?.();
  };
  const stop = d.stop ?? STOPS.rest;
  if (reduced()) return go();
  if (island !== 'home') { hopAt = now; return setTimeout(go, 380); }
  o.getWorldPosition(_v); cam.goal.set(_v.x * .35, 1, _v.z * .35); cam.idle = 0;
  walkTo(stop).then(() => setTimeout(() => { go(); cam.goal.copy(cam.home); }, 180));
}
function walkTo(t) {
  return new Promise(res => {
    const from = curT, dist = Math.abs(t - from);
    if (dist < .01 || island !== 'home') { hopAt = clock.elapsedTime; return setTimeout(res, 250); }
    walking = { from, to: t, start: clock.elapsedTime, dur: Math.min(1.7, .45 + dist * 2.4), res };
  });
}

// ---------- animation ----------
function frame() {
  raf = requestAnimationFrame(frame);
  if (!container.isConnected || document.hidden || !container.offsetParent) return;
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime, calm = reduced();

  if (walking) {
    const k = Math.min(1, (t - walking.start) / walking.dur), e = ease(k);
    setAvatarT(walking.from + (walking.to - walking.from) * e);
    facing(avatars, curT, Math.sign(walking.to - walking.from));
    const sw = Math.sin(t * 14) * .6;
    for (const p of [avatars.userData.him, avatars.userData.her]) {
      p.userData.legs[0].rotation.x = sw; p.userData.legs[1].rotation.x = -sw;
    }
    avatars.userData.bob.position.y = Math.abs(Math.sin(t * 14)) * .08;
    if (k >= 1) {
      const r = walking.res; walking = null;
      for (const p of [avatars.userData.him, avatars.userData.her]) p.userData.legs.forEach(l => l.rotation.x = 0);
      avatars.userData.bob.position.y = 0; r();
    }
  } else {
    const h = t - hopAt; avatars.userData.bob.position.y = h < .5 ? Math.sin(h / .5 * Math.PI) * .45 : 0;
    if (!calm) avatars.userData.him.userData.head.rotation.z = Math.sin(t * 1.3) * .05;
  }
  if (hussSaid < 3 || t - hussAt < HUSS * 3 + .2) huss(t);

  updateAreas(dt, t, calm); updateCrew(dt, t, calm);
  if (!calm) {
    const whee = t < wheeUntil;
    swing.rotation.x = Math.sin(t * (whee ? 6 : 2.4)) * (whee ? .55 : .22);
    nailong.rotation.x = Math.sin(t * (whee ? 6 : 2.4) + .6) * .08;
    if (whee && crew[3].k === 1 && crewPlace === 'fire') nailong.position.y += Math.abs(Math.sin(t * 6)) * .4; // happy hops by the fire
    const y = t - yipAt, pup0 = y < .7 ? Math.sin(y / .7 * Math.PI) * .55 : Math.max(0, Math.sin(t * 2.2)) * .08 * crew[0].k;
    pup.position.y += pup0;
    pup.getObjectByName('tail').rotation.z = Math.sin(t * (y < 2 ? 22 : 10)) * .6;
    pup.getObjectByName('head').rotation.z = Math.sin(t * .9) * .12;
    const bj = bigNailong.getObjectByName('jelly');
    if (crew[2].k === 0) { // on the trampoline: bounce, bounce, bounce (higher when tapped or at play time)
      const hi = t < partyUntil || t - boingAt < 3, T = 1.15, u = t % T / T;
      bounceH += ((hi ? 1.1 : .5) - bounceH) * Math.min(1, dt * 3);
      const y = 4 * u * (1 - u), sq = y < .3 ? -(1 - y / .3) * .13 : .05;
      bj.position.y = y * bounceH - (y < .3 ? (1 - y / .3) * .06 : 0);
      bj.scale.set(1 - sq * .7, 1 + sq, 1 - sq * .7); bj.rotation.z = Math.sin(t * 1.4) * .05;
      trampMat.scale.y = .03 + (y < .3 ? (1 - y / .3) * .16 : 0);
    } else { // by the fire he breathes and sways; tapped, he does two jelly bounces
      trampMat.scale.y = .03;
      const b = t - boingAt, j = bj, on = b < 1.3, u = on ? b / .65 % 1 : 0;
      const fade = on ? 1 - b / 1.3 * .5 : 0, sq = on ? -Math.cos(u * Math.PI * 2) * .16 * fade : Math.sin(t * 1.8) * .012;
      j.position.y = on ? Math.sin(u * Math.PI) * .5 * fade : 0;
      j.scale.set(1 - sq * .7, 1 + sq, 1 - sq * .7); j.rotation.z = Math.sin(t * 1.1) * .035;
    }
    { // Punch nuzzles his plush; tapped, he hops and squeezes it
      const b = t - punchAt, up = b < 1.2 ? Math.abs(Math.sin(b / .4 * Math.PI)) : 0;
      const m = punch.getObjectByName('punch'), o = punch.getObjectByName('plush');
      m.position.y = up * .16; o.position.y = up * .1; o.rotation.z = -.08 + up * .16 + Math.sin(t * 1.3) * .02;
      m.getObjectByName('phead').rotation.z = -.12 + Math.sin(t * 1.3) * .06 - up * .1;
    }
    if (!flight) {
      balloon.position.y = dock.y + Math.sin(t * .6) * .5; balloon.rotation.y = t * .08;
      balloon.position.x = dock.x + Math.sin(t * .05) * 2.5; balloon.position.z = dock.z + Math.cos(t * .05) * 1.5;
    }
    for (const c of clouds) { c.position.x += c.userData.speed * dt; if (c.position.x > 40) c.position.x = -40; }
    mailFlag.rotation.x += ((ideasCount ? 0 : 1.4) - mailFlag.rotation.x) * .1;
    letter.visible = ideasCount > 0; if (letter.visible) letter.position.y = 2.05 + Math.sin(t * 2) * .05;
    const house = tappables.find(o => o.userData.act === 'memories');
    smoke.forEach(s => {
      const f = (t * .25 + s.userData.phase) % 1;
      const base = new THREE.Vector3(1.25, 5.2, -.6).applyMatrix4(house.matrixWorld);
      s.position.set(base.x + Math.sin(f * 6) * .3, base.y + f * 2.2, base.z); s.scale.setScalar(.6 + f * 1.4); s.material.opacity = .7 * (1 - f);
    });
    stars.rotation.y = t * .003;
  }
  for (const o of tappables) {
    const target = (o === hovered && o.userData.label ? 1.05 : 1) * o.userData.base;
    if (Math.abs(target - o.scale.x) > 1e-4) { o.scale.x += (target - o.scale.x) * .2; o.scale.y = o.scale.z = o.scale.x; }
  }
  updateExtras(dt, t, calm);
  updateIslands(dt, t, calm); updateGlows(t, calm); updateFire(dt, t, calm);
  updateCamera(dt);
  renderer.render(scene, camera);
  updateLabels();
}

// ---------- public API ----------
let ideasCount = 0;
function mount(el, opts = {}) {
  unmount();
  container = el; handlers = opts.handlers || {}; names = opts.names || names; tod = opts.tod || tod;
  tappables = []; pins = [];
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, coarse() ? 1.75 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'w3-canvas';
  container.append(renderer.domElement);
  labelLayer = document.createElement('div'); labelLayer.className = 'w3-labels'; container.append(labelLayer);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, .5, 900);
  { const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; sky = new THREE.CanvasTexture(cv); sky.colorSpace = THREE.SRGBColorSpace; scene.background = sky; }
  stars = makeStars(); scene.add(stars);
  sunMesh = new THREE.Mesh(sph(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#ffe68a', fog: false })); scene.add(sunMesh);
  lights.hemi = new THREE.HemisphereLight('#fff', '#9c9', 1.2); scene.add(lights.hemi);
  lights.sun = new THREE.DirectionalLight('#fff', 2.5);
  lights.sun.castShadow = true;
  const sz = coarse() ? 1024 : 2048; lights.sun.shadow.mapSize.set(sz, sz);
  Object.assign(lights.sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 80 });
  lights.sun.shadow.bias = -.0008; lights.sun.shadow.normalBias = .03; lights.sun.shadow.radius = 4;
  scene.add(lights.sun);
  clock = new THREE.Clock();

  build(); applyTod(); makeLabels(); applyExtras(); setNotes(unread); fit();
  if (container.clientHeight > container.clientWidth) cam.theta = cam.tt = .85; // phone: look along the road
  cam.r = cam.tr * 1.35; // little fly-in
  const el2 = renderer.domElement;
  el2.style.cursor = 'grab'; el2.style.touchAction = 'none';
  el2.addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  el2.addEventListener('wheel', onWheel, { passive: false });
  ro = new ResizeObserver(fit); ro.observe(container);
  clearInterval(clockTimer); clockTimer = setInterval(drawClock, 30000);
  frame();
}
function unmount() {
  cancelAnimationFrame(raf); clearInterval(clockTimer); ro?.disconnect();
  removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
  if (renderer) {
    renderer.dispose(); renderer.domElement.remove(); labelLayer?.remove();
    scene.traverse(o => { o.geometry?.dispose?.(); });
    Object.keys(mats).forEach(k => { mats[k].dispose(); delete mats[k]; });
  }
  renderer = null; flyMenu?.remove(); flyMenu = null; flyBtn?.remove(); flyBtn = null; island = 'home'; flight = null; extras = null; refs = {}; notesLabel = null; envelope = null; extrasKey = ''; seasonal = [];
}
function fit() {
  if (!renderer || !container) return;
  const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  const portrait = h > w, c0 = ISLANDS[island]?.c || ZERO;
  cam.home.set(c0.x + (portrait && island === 'home' ? 1 : 0), c0.y + 1, c0.z + (portrait && island === 'home' ? -1.1 : 0)); if (!flight) cam.goal.copy(cam.home);
  const d = fitDistance(); cam.tr = d; cam.maxR = d * 1.5; cam.minR = Math.min(14, d * .6);
}
function setTime(t) { if (t === tod || !renderer) return; tod = t; applyTod(); extrasKey = ''; applyExtras(); }
function setIdeasCount(n) { ideasCount = n; }
function setAlbums(albums, coverUrl, photos) {
  if (!pinsGroup) return;
  setReel(photos);
  // the photos live on Memory Lane now; the home road has a garden instead
  for (let i = glows.length - 1; i >= 0; i--) if (glows[i].painting) glows.splice(i, 1);
  paintingMats.length = 0;
  fillGallery(albums, coverUrl); fillGlobe(albums);
  makeLabels(); setNotes(unread);
  extrasKey = ''; applyExtras();
}
function supported() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

// =====================================================================
//  Love notes postbox, an island that grows with you, and seasonal bits
// =====================================================================
let refs = {}, extras, notesLabel = null, unread = 0, envelope = null;
let growth = { done: 0, albums: 0, days: 0 }, season = {}, extrasKey = '';
let fx = { snow: null, confetti: null, hearts: [], fireworks: [], nextFirework: 0, lights: [], bugs: [] };

function makePostbox() {
  const p = new THREE.Group(), PINK = '#e8728a';
  p.add(mesh(cyl(.45, .5, 1.7, 24), PINK, { pos: [0, .85, 0] }));
  p.add(mesh(new THREE.SphereGeometry(.47, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), PINK, { pos: [0, 1.7, 0] }));
  p.add(mesh(cyl(.55, .55, .14, 24), '#c95670', { pos: [0, .07, 0] }));
  p.add(mesh(cyl(.5, .5, .1, 24), '#c95670', { pos: [0, 1.68, 0] }));
  p.add(mesh(rbox(.46, .07, .08, .03), '#3a2a30', { pos: [0, 1.38, .46], cast: false }));
  const hs = new THREE.Shape(); hs.moveTo(0, -.18); hs.bezierCurveTo(-.36, .07, -.18, .32, 0, .14); hs.bezierCurveTo(.18, .32, .36, .07, 0, -.18);
  p.add(mesh(new THREE.ExtrudeGeometry(hs, { depth: .04, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2 }), '#fff4f6', { pos: [0, .95, .47], cast: false }));
  envelope = new THREE.Group(); envelope.position.set(0, 2.3, .55);
  envelope.add(mesh(rbox(.62, .42, .06, .03), '#fffdf6'));
  const flap = new THREE.Shape(); flap.moveTo(-.29, .19); flap.lineTo(0, -.03); flap.lineTo(.29, .19); flap.lineTo(-.29, .19);
  envelope.add(mesh(new THREE.ShapeGeometry(flap), '#f3e6d6', { pos: [0, 0, .04], cast: false }));
  envelope.add(mesh(sph(.06, 10, 8), '#d6546f', { pos: [0, .02, .06], scale: [1, 1, .4], cast: false }));
  envelope.visible = false; p.add(envelope);
  p.scale.setScalar(.95);
  return p;
}
function setNotes(n) {
  const was = unread; unread = n;
  if (envelope) envelope.visible = n > 0;
  if (notesLabel) notesLabel.textContent = n ? `Love notes 💌 ${n}` : 'Love notes';
  if (n > was && refs.post && clock) { const [x, y] = screenOf(refs.post, 2.8); window.FX?.hearts(x, y, 8, ['💌', '💕']); }
}

// ---------- the island grows ----------
// one flower per date done, one little tree per album, and a new surprise every 100 days.
const MILESTONES = [
  [100, 'bench', 'a bench under the tree'], [200, 'pond', 'a little pond'], [300, 'bugs', 'butterflies (fireflies at night)'],
  [400, 'picnic', 'a picnic blanket'], [500, 'arch', 'a flower arch over the road'], [600, 'swingbench', 'a garden swing'],
];
function freeSpot(i, rMin, rMax, keep) {
  for (let tries = 0; tries < 40; tries++) {
    const a = (i + tries * 7) * 2.39996 + 1.1, r = rMin + ((i * 37 + tries * 13) % 100) / 100 * (rMax - rMin);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (roadDist(x, z) < 1.9 || inArea(x, z, 1.2)) continue;
    if (keep.some(([kx, kz, kr]) => Math.hypot(kx - x, kz - z) < kr)) continue;
    return [x, z];
  }
  return null;
}
function keepOut() {
  const k = [[7.2, 10.4, 2.6], [-13.4, -1.4, 3.6], [-17, -5.8, 1.5], [7.2, 7.5, 1.9], [PLAY.x - 1.5, PLAY.z, 3.7], [PLAY.x + 1.5, PLAY.z, 3.7], [5.2, 12.2, 1.8], [9.1, 11.7, 1.2], [-1.5, -6.6, 3], [10.4, -5.2, 4.4], [5.6, -5.2, 1.4], [-6.4, 11.6, 2.8], [13.6, 8.6, 2], [1.8, 8.4, 2.4]];
  if (refs.mb) k.push([refs.mb.position.x, refs.mb.position.z, 1.3]);
  if (season.xmas) k.push([3.4, -13, 2.8]);
  if (refs.lamp) k.push([refs.lamp.position.x, refs.lamp.position.z, 1]);
  for (const p of pinsGroup?.children || []) if (p !== gardenFlowers && p !== gardenWinter) k.push([p.position.x, p.position.z, 1.6]);
  return k;
}
function makeTulip(color) {
  const f = new THREE.Group();
  f.add(mesh(cyl(.03, .035, .7, 6), '#5f9a5a', { pos: [0, .35, 0] }));
  f.add(mesh(sph(.12, 8, 6), '#6fae62', { scale: [1.6, .3, .7], pos: [.1, .25, 0], rot: [0, 0, .5] }));
  const cup = mesh(new THREE.SphereGeometry(.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * .62), color, { pos: [0, .8, 0], rot: [Math.PI, 0, 0], mat: { side: THREE.DoubleSide } });
  f.add(cup);
  for (let k = 0; k < 3; k++) f.add(mesh(new THREE.ConeGeometry(.08, .2, 6), color, { pos: [Math.cos(k * 2.1) * .1, .9, Math.sin(k * 2.1) * .1] }));
  return f;
}
function makeSmallTree(i) {
  const t = new THREE.Group(), h = 1.3 + (i % 3) * .3;
  t.add(mesh(cyl(.12, .17, h, 8), '#8a5c3c', { pos: [0, h / 2, 0] }));
  const leaf = ['#8fca7d', '#7dbb6c', '#9ad18a'][i % 3];
  t.add(mesh(new THREE.IcosahedronGeometry(.85, 1), leaf, { pos: [0, h + .5, 0], mat: { flatShading: true } }));
  t.add(mesh(new THREE.IcosahedronGeometry(.55, 1), leaf, { pos: [.45, h + .2, .15], mat: { flatShading: true } }));
  if (i % 2) for (let k = 0; k < 5; k++) t.add(mesh(sph(.07, 6, 5), '#f6a5b5', { pos: [Math.cos(k * 1.3) * .8, h + .4 + (k % 3) * .2, Math.sin(k * 1.3) * .8], cast: false }));
  t.scale.setScalar(.9 + (i % 4) * .08);
  return t;
}
function buildMilestone(kind) {
  const g = new THREE.Group(), WOOD = '#b07a52';
  if (kind === 'bench') {
    g.add(mesh(rbox(1.6, .1, .5, .04), WOOD, { pos: [0, .5, 0] }), mesh(rbox(1.6, .4, .08, .03), WOOD, { pos: [0, .82, -.22] }));
    [[-.65, .18], [.65, .18], [-.65, -.18], [.65, -.18]].forEach(([x, z]) => g.add(mesh(box(.08, .5, .08), '#6b4a3a', { pos: [x, .25, z] })));
    g.position.set(-17, 0, -5.8); g.rotation.y = .5;
  } else if (kind === 'pond') {
    g.add(mesh(cyl(1.7, 1.7, .06, 32), '#8cc8e8', { pos: [0, .04, 0], cast: false, receive: true, mat: { roughness: .2 } }));
    g.add(mesh(new THREE.TorusGeometry(1.75, .16, 8, 32), '#c9c2b6', { rot: [Math.PI / 2, 0, 0], pos: [0, .06, 0], cast: false }));
    [[.6, .3], [-.5, -.5], [-.2, .7]].forEach(([x, z], k) => {
      g.add(mesh(new THREE.CircleGeometry(.28, 16, .3, Math.PI * 1.8), '#6fae62', { rot: [-Math.PI / 2, 0, k], pos: [x, .08, z], cast: false }));
      if (k === 0) g.add(mesh(sph(.1, 10, 8), '#f6a5b5', { pos: [x, .14, z] }));
    });
    g.position.set(-6.4, 0, 11.6);
  } else if (kind === 'picnic') {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#e8728a'; x.fillRect(i * 8, j * 8, 8, 8); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), new THREE.MeshStandardMaterial({ map: tex, roughness: .9 }));
    cloth.rotation.x = -Math.PI / 2; cloth.position.y = .05; cloth.receiveShadow = true; g.add(cloth);
    g.add(mesh(rbox(.6, .35, .4, .06), '#c58a52', { pos: [.4, .25, -.2] }));
    g.add(mesh(new THREE.TorusGeometry(.22, .03, 6, 16, Math.PI), '#9a6a3c', { pos: [.4, .42, -.2] }));
    g.add(mesh(cyl(.07, .07, .32, 10), '#d6546f', { pos: [-.5, .2, .2] }), mesh(sph(.12, 10, 8), '#f9d48a', { pos: [-.2, .1, -.3] }));
    g.position.set(1.8, 0, 8.4); g.rotation.y = -.3;
  } else if (kind === 'arch') {
    const p0 = curve.getPointAt(.12), tg = curve.getTangentAt(.12);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.5, .1, 8, 24, Math.PI), mat('#8fca7d')); arch.castShadow = true;
    g.add(arch);
    for (let k = 0; k <= 12; k++) {
      const a = k / 12 * Math.PI;
      g.add(mesh(sph(.13, 8, 6), ['#f6a5b5', '#fff', '#f9d48a', '#c3a6f0'][k % 4], { pos: [Math.cos(a) * 1.5, Math.sin(a) * 1.5, .08], cast: false }));
    }
    g.position.set(p0.x, 0, p0.z); g.rotation.y = Math.atan2(tg.x, tg.z) + Math.PI / 2;
  } else if (kind === 'swingbench') {
    [-1, 1].forEach(sd => g.add(mesh(box(.1, 2.2, .1), '#6b4a3a', { pos: [sd * 1, 1.1, 0] })));
    g.add(mesh(box(2.2, .1, .1), '#6b4a3a', { pos: [0, 2.2, 0] }));
    [-.6, .6].forEach(x => g.add(mesh(cyl(.02, .02, 1.3, 4), '#6b4a3a', { pos: [x, 1.55, 0] })));
    g.add(mesh(rbox(1.5, .1, .5, .04), WOOD, { pos: [0, .9, 0] }), mesh(rbox(1.5, .4, .07, .03), WOOD, { pos: [0, 1.15, -.22] }));
    g.position.set(13.6, 0, 8.6); g.rotation.y = .6;
  }
  return g;
}

// ---------- seasons & special days ----------
function fairyLights(parent, points) {
  const cols = ['#ff6b6b', '#ffd166', '#6bd47a', '#6bb6ff', '#ff9ad5'];
  points.forEach((p, i) => {
    const b = new THREE.Mesh(sph(.075, 8, 6), new THREE.MeshStandardMaterial({ color: cols[i % 5], emissive: cols[i % 5], emissiveIntensity: 1.2 }));
    b.position.copy(p); b.userData.phase = i * .7; parent.add(b); fx.lights.push(b); seasonal.push(b);
  });
}
function hat(kind) {
  const h = new THREE.Group();
  if (kind === 'santa') {
    h.add(mesh(new THREE.ConeGeometry(.36, .62, 20), '#d63a3a', { pos: [0, .3, 0], rot: [-.25, 0, .15] }));
    h.add(mesh(new THREE.TorusGeometry(.33, .08, 8, 24), '#ffffff', { rot: [Math.PI / 2, 0, 0] }));
    h.add(mesh(sph(.09, 10, 8), '#ffffff', { pos: [.05, .58, -.15] }));
  } else {
    h.add(mesh(new THREE.ConeGeometry(.24, .55, 20), '#8a7bd1', { pos: [0, .27, 0] }));
    for (let k = 0; k < 4; k++) h.add(mesh(sph(.04, 6, 5), ['#ffd166', '#ff9ad5', '#6bd47a', '#fff'][k], { pos: [Math.cos(k * 1.6) * .14, .1 + k * .1, Math.sin(k * 1.6) * .14 + .06], cast: false }));
    h.add(mesh(sph(.08, 10, 8), '#ffd166', { pos: [0, .56, 0] }));
  }
  h.position.set(0, .33, -.02);
  return h;
}
function lantern() {
  const l = new THREE.Group();
  l.add(mesh(cyl(.01, .01, .5, 4), '#5b3a2a', { pos: [0, .25, 0], cast: false }));
  l.add(new THREE.Mesh(sph(.24, 16, 12), new THREE.MeshStandardMaterial({ color: '#e0342f', emissive: '#c4231e', emissiveIntensity: .5, roughness: .6 })));
  l.children[1].scale.set(1, .82, 1);
  l.add(mesh(cyl(.12, .12, .06, 12), '#e8b13a', { pos: [0, .2, 0] }), mesh(cyl(.12, .12, .06, 12), '#e8b13a', { pos: [0, -.2, 0] }));
  l.add(mesh(cyl(.015, .03, .26, 6), '#e8b13a', { pos: [0, -.36, 0], cast: false }));
  return l;
}
function balloonBunch() {
  const g = new THREE.Group(), cols = ['#f6a5b5', '#f9d48a', '#c3a6f0', '#8fd3f4', '#ff8a8a'];
  cols.forEach((c, k) => {
    const a = k * 1.25, x = Math.cos(a) * .32, z = Math.sin(a) * .32, y = 2.3 + (k % 2) * .35;
    g.add(mesh(sph(.3, 16, 12), c, { scale: [1, 1.18, 1], pos: [x, y, z], mat: { roughness: .35 } }));
    const len = Math.hypot(x, y - .1, z);
    const str = mesh(cyl(.008, .008, len, 3), '#ffffff', { cast: false });
    str.position.set(x / 2, (y + .1) / 2, z / 2); str.lookAt(x, y, z); str.rotateX(Math.PI / 2); g.add(str);
  });
  return g;
}
function particles(n, colors, size, spread) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    pos.set([(Math.random() - .5) * spread, Math.random() * 20, (Math.random() - .5) * spread], i * 3);
    c.set(colors[i % colors.length]); col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, opacity: .95, depthWrite: false }));
}
function heartShapeGeo() {
  const hs = new THREE.Shape(); hs.moveTo(0, -.25); hs.bezierCurveTo(-.5, .1, -.25, .45, 0, .2); hs.bezierCurveTo(.25, .45, .5, .1, 0, -.25);
  return new THREE.ExtrudeGeometry(hs, { depth: .08, bevelEnabled: true, bevelThickness: .04, bevelSize: .04, bevelSegments: 2 });
}

// ---------- build / update the extras ----------
let seasonal = [];
function applyExtras() {
  if (!extras || !curve) return;
  const key = JSON.stringify([growth, season, pinsGroup?.children.length]);
  if (key === extrasKey) return; extrasKey = key;
  // clear
  extras.traverse(o => o.geometry?.dispose?.()); extras.clear();
  seasonal.forEach(o => o.parent?.remove(o)); seasonal = [];
  fx = { snow: null, confetti: null, hearts: [], fireworks: [], nextFirework: 0, lights: [], bugs: [] };

  // milestones every 100 days
  for (const [d, kind] of MILESTONES) if (growth.days >= d && kind !== 'bugs') extras.add(buildMilestone(kind));
  if (growth.days >= 300) {
    for (let i = 0; i < 10; i++) {
      const b = new THREE.Group(), night = tod === 'night';
      if (night) b.add(new THREE.Mesh(sph(.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff3a0' })));
      else {
        const wcol = ['#f6a5b5', '#f9d48a', '#c3a6f0', '#8fd3f4'][i % 4];
        [-1, 1].forEach(sd => { const w = mesh(new THREE.CircleGeometry(.16, 10), wcol, { pos: [sd * .12, 0, 0], mat: { side: THREE.DoubleSide }, cast: false }); w.name = sd < 0 ? 'wl' : 'wr'; b.add(w); });
      }
      b.userData = { cx: (Math.random() - .5) * 16, cz: (Math.random() - .5) * 12, r: 1 + Math.random() * 2, sp: .3 + Math.random() * .4, ph: Math.random() * 6, y: .8 + Math.random() * 1.6 };
      extras.add(b); fx.bugs.push(b);
    }
  }
  // a flower for every date you've done
  const keep = keepOut(), cols = ['#ff7fa0', '#ffd166', '#c3a6f0', '#ffffff', '#ff9e6b', '#8fd3f4'];
  for (let i = 0; i < Math.min(growth.done, 40); i++) {
    const s = freeSpot(i, 6, 25, keep); if (!s) continue;
    const f = makeTulip(cols[i % cols.length]); f.position.set(s[0], 0, s[1]); f.rotation.y = i; extras.add(f); keep.push([s[0], s[1], .7]);
  }
  // a little tree for every album
  for (let i = 0; i < Math.min(growth.albums, 8); i++) {
    const s = freeSpot(i + 50, 14, 25.5, keep); if (!s) continue;
    const t = makeSmallTree(i); t.position.set(s[0], 0, s[1]); extras.add(t); keep.push([s[0], s[1], 2]);
  }

  // seasons
  const him = avatars.userData.him.userData.head, her = avatars.userData.her.userData.head;
  if (season.xmas) {
    fx.snow = particles(1200, ['#ffffff'], .12, 60); extras.add(fx.snow);
    const pts = [];
    for (let k = 0; k <= 10; k++) { const u = k / 10; pts.push(new THREE.Vector3(-2.65 + u * 2.65, 2.95 + u * 2.1, 2.12), new THREE.Vector3(u * 2.65, 5.05 - u * 2.1, 2.12)); }
    fairyLights(refs.house, pts);
    const tp = []; for (let k = 0; k < 22; k++) { const a = k * .9, y = 3.4 + k * .1; tp.push(new THREE.Vector3(Math.cos(a) * 1.95, y, Math.sin(a) * 1.95)); }
    fairyLights(refs.tree, tp);
    [him, her].forEach(h => { const x = hat('santa'); h.add(x); seasonal.push(x); });
    // a Christmas tree with presents underneath
    const xt = new THREE.Group(); xt.position.set(3.4, 0, -13); xt.rotation.y = .2; xt.scale.setScalar(1.25);
    xt.add(mesh(cyl(.18, .24, .7, 10), '#7a4e30', { pos: [0, .35, 0] }));
    const pine = ['#3f8f5a', '#46a064', '#4fae6d'];
    [[1.55, 1.5, .9], [1.25, 1.3, 1.85], [.92, 1.1, 2.7], [.55, .85, 3.4]].forEach(([r, h, y], k) =>
      xt.add(mesh(new THREE.ConeGeometry(r, h, 18), pine[k % 3], { pos: [0, y, 0] }),
             mesh(new THREE.ConeGeometry(r * .5, h * .5, 18), '#fbfdff', { pos: [0, y + h * .25 + .01, 0], cast: false })));
    // golden star
    const st = new THREE.Shape();
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 + Math.PI / 2, r = k % 2 ? .13 : .3; k ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(st, { depth: .08, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 2 }),
      new THREE.MeshStandardMaterial({ color: '#ffd24a', emissive: '#ffb800', emissiveIntensity: .8, roughness: .3, metalness: .2 }));
    star.position.set(0, 4.05, -.04); star.name = 'xstar'; xt.add(star); fx.star = star;
    // baubles
    const bcols = ['#e0342f', '#ffd166', '#6bb6ff', '#ff9ad5', '#ffffff'];
    for (let k = 0; k < 18; k++) {
      const y = .75 + (k / 18) * 2.6, r = 1.45 * (1 - (y - .5) / 3.4) + .02, a = k * 2.4;
      xt.add(mesh(sph(.1, 12, 10), bcols[k % 5], { pos: [Math.cos(a) * r, y, Math.sin(a) * r], mat: { roughness: .25, metalness: .3 }, cast: false }));
    }
    // fairy lights spiralling up
    const xl = [];
    for (let k = 0; k < 36; k++) { const u = k / 36, y = .6 + u * 2.9, r = 1.5 * (1 - (y - .45) / 3.5) + .05, a = u * Math.PI * 7; xl.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
    // presents
    [['#d63a3a', '#ffd166', -.9, .9, .55], ['#6bd47a', '#e0342f', .15, 1.25, .45], ['#6bb6ff', '#ffffff', 1, .7, .6], ['#c3a6f0', '#ffd166', -.2, -1.1, .5], ['#ff9ad5', '#ffffff', .9, -.6, .4]]
      .forEach(([c, rib, x, z, sz], k) => {
        const gft = new THREE.Group(); gft.position.set(x, sz * .45, z); gft.rotation.y = k * .7;
        gft.add(mesh(rbox(sz, sz * .9, sz, .04), c));
        gft.add(mesh(box(sz + .02, sz * .9 + .01, .07), rib, { cast: false }), mesh(box(.07, sz * .9 + .01, sz + .02), rib, { cast: false }));
        [-1, 1].forEach(sd => gft.add(mesh(new THREE.TorusGeometry(.09, .03, 6, 12), rib, { pos: [sd * .08, sz * .45 + .05, 0], rot: [0, 0, sd * .7], cast: false })));
        xt.add(gft);
      });
    extras.add(xt);
    fairyLights(xt, xl);
  }
  setSnowy(!!season.xmas);
  if (season.newyear) fx.nextFirework = 0.01;
  if (season.cny) {
    [[.6, 2.6, .1], [1.1, 2.75, -.1], [-.9, 3.1, .9]].forEach(p => { const l = lantern(); l.position.set(...p); refs.tree.add(l); seasonal.push(l); });
    [[-1.3, 2.45, 2.15], [1.3, 2.45, 2.15]].forEach(p => { const l = lantern(); l.position.set(...p); refs.house.add(l); seasonal.push(l); });
    [[-.75, .14, 2.45], [-.55, .14, 2.6], [.75, .14, 2.45]].forEach(p => { const o = mesh(sph(.14, 12, 10), '#f39a2b', { pos: p }); refs.house.add(o); seasonal.push(o); });
  }
  if (season.valentine || season.anniv) {
    const geo = heartShapeGeo();
    for (let i = 0; i < 16; i++) {
      const h = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: ['#ff7fa0', '#e8728a', '#ffb3c6'][i % 3], roughness: .4, transparent: true }));
      h.rotation.z = Math.PI; h.scale.setScalar(.6 + (i % 3) * .2);
      h.userData = { x: (Math.random() - .5) * 18, z: (Math.random() - .5) * 14, y: Math.random() * 10, sp: .6 + Math.random() * .6, ph: Math.random() * 6 };
      extras.add(h); fx.hearts.push(h);
    }
  }
  if (season.anniv || (season.bday && season.bday.length)) {
    fx.confetti = particles(500, ['#ff7fa0', '#ffd166', '#6bd47a', '#6bb6ff', '#c3a6f0'], .16, 26); extras.add(fx.confetti);
    const bb = balloonBunch(); refs.mb.add(bb); seasonal.push(bb);
    const bb2 = balloonBunch(); bb2.position.set(1.9, 0, 1.4); refs.house.add(bb2); seasonal.push(bb2);
  }
  if (season.bday) for (const i of season.bday) {
    const h = i === 0 ? him : her; if (season.xmas) continue; // the santa hat wins in December
    const x = hat('party'); h.add(x); seasonal.push(x);
  }
}
function updateExtras(dt, t, calm) {
  if (envelope?.visible) { envelope.position.y = 2.3 + Math.sin(t * 2.4) * .12; envelope.rotation.y = Math.sin(t * 1.2) * .4; }
  if (fx.star) { fx.star.material.emissiveIntensity = .7 + Math.sin(t * 2.2) * .35; fx.star.rotation.y = Math.sin(t * .7) * .3; }
  for (const b of fx.lights) b.material.emissiveIntensity = .5 + (Math.sin(t * 3 + b.userData.phase) * .5 + .5) * 1.4;
  if (calm) return;
  const fall = (pts, speed, sway) => {
    if (!pts) return; const a = pts.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) - speed * dt * (1 + (i % 5) * .15);
      if (y < -1) y = 20;
      a.setY(i, y); if (sway) a.setX(i, a.getX(i) + Math.sin(t * 1.5 + i) * sway * dt);
    }
    a.needsUpdate = true;
  };
  fall(fx.snow, 1.3, .5); fall(fx.confetti, 2.2, 1.2);
  for (const h of fx.hearts) {
    const u = h.userData; u.y += u.sp * dt; if (u.y > 14) u.y = 0;
    h.position.set(u.x + Math.sin(t + u.ph) * .6, u.y, u.z); h.rotation.y = Math.sin(t * .8 + u.ph) * .8;
    h.material.opacity = Math.min(1, u.y / 2, (14 - u.y) / 3);
  }
  for (const b of fx.bugs) {
    const u = b.userData, a = t * u.sp + u.ph;
    b.position.set(u.cx + Math.cos(a) * u.r, u.y + Math.sin(a * 2.3) * .3, u.cz + Math.sin(a) * u.r);
    b.rotation.y = -a;
    const wl = b.getObjectByName('wl'), wr = b.getObjectByName('wr'), flap = Math.sin(t * 16 + u.ph) * 1.1;
    if (wl) { wl.rotation.y = flap; wr.rotation.y = -flap; }
  }
  if (fx.nextFirework && t > fx.nextFirework) {
    fx.nextFirework = t + .9 + Math.random() * 1.2;
    const n = 90, pos = new Float32Array(n * 3), vel = [], c = ['#ff6b6b', '#ffd166', '#6bd47a', '#6bb6ff', '#ff9ad5'][Math.floor(Math.random() * 5)];
    const o = [(Math.random() - .5) * 18, 11 + Math.random() * 5, -6 + Math.random() * 6];
    for (let i = 0; i < n; i++) { pos.set(o, i * 3); const v = new THREE.Vector3().randomDirection().multiplyScalar(4 + Math.random() * 2); vel.push(v); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: c, size: .25, transparent: true, depthWrite: false }));
    p.userData = { vel, born: t }; extras.add(p); fx.fireworks.push(p);
  }
  fx.fireworks = fx.fireworks.filter(p => {
    const age = t - p.userData.born, a = p.geometry.attributes.position;
    if (age > 2.2) { extras.remove(p); p.geometry.dispose(); p.material.dispose(); return false; }
    p.userData.vel.forEach((v, i) => { v.y -= 3 * dt; v.multiplyScalar(.985); a.setXYZ(i, a.getX(i) + v.x * dt, a.getY(i) + v.y * dt, a.getZ(i) + v.z * dt); });
    a.needsUpdate = true; p.material.opacity = 1 - age / 2.2;
    return true;
  });
}
// ---------- a snowy island in December ----------
const SNOW_GROUND = { '#a8db94': '#eef4f2', '#93c683': '#e2ece8', '#a9d79a': '#f4f8f7', '#a2d293': '#f1f6f5' };
let snowy = false;
function setSnowy(on) {
  for (const [green, white] of Object.entries(SNOW_GROUND)) mat(green).color.set(on ? white : green);
  snowy = on;
  if (gardenFlowers) { gardenFlowers.visible = !on; gardenWinter.visible = on; }
  if (cocoa) cocoa.visible = on;
  if (!on) return;
  const caps = [];
  world.traverse(o => {
    if (!o.isMesh || o.userData.snow) return;
    const type = o.geometry?.type, p = o.geometry?.parameters;
    if (type === 'IcosahedronGeometry') caps.push([o, () => new THREE.SphereGeometry(p.radius * 1.04, 20, 10, 0, Math.PI * 2, 0, Math.PI * .34)]);
  });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#fbfdff', roughness: .9 });
  for (const [o, geo] of caps) {
    const c = new THREE.Mesh(geo(), snowMat); c.userData.snow = true; c.castShadow = false;
    c.position.copy(o.position); c.position.y += .02; c.scale.copy(o.scale);
    o.parent.add(c); seasonal.push(c);
  }
  // snow on the house roof (upper part of both slopes), the clock tower roof, and a little on the mailbox & postbox
  const sh = new THREE.Shape(); sh.moveTo(-2.05, .45); sh.lineTo(0, 2.12); sh.lineTo(2.05, .45); sh.lineTo(-2.05, .45);
  const roofSnow = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 4.05, bevelEnabled: true, bevelThickness: .12, bevelSize: .14, bevelSegments: 3 }), snowMat);
  roofSnow.geometry.translate(0, 0, -2.025); roofSnow.position.set(0, 3.0, 0); roofSnow.userData.snow = true;
  refs.house.add(roofSnow); seasonal.push(roofSnow);
  { const s2 = new THREE.Shape(); s2.moveTo(-1.9, .24); s2.lineTo(0, 1.17); s2.lineTo(1.9, .24); s2.lineTo(-1.9, .24);
    const g2 = new THREE.ExtrudeGeometry(s2, { depth: 5, bevelEnabled: true, bevelThickness: .1, bevelSize: .1, bevelSegments: 3 }); g2.translate(0, 0, -2.5);
    const gs = new THREE.Mesh(g2, snowMat); gs.position.set(GAR.x, 2.36, GAR.z); gs.userData.snow = true; refs.garage.add(gs); seasonal.push(gs); }
  const chim = new THREE.Mesh(cyl(.3, .3, .1, 12), snowMat); chim.position.set(1.25, 5.13, -.6); chim.scale.set(1, 1, 1); refs.house.add(chim); seasonal.push(chim);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(.72, .85, 4), snowMat); cone.position.set(0, 5.5, 0); cone.rotation.y = Math.PI / 4; refs.clk.add(cone); seasonal.push(cone);
  [[refs.mb, [0, 2.12, 0], [.4, .05, .6]], [refs.post, [0, 2.16, 0], [.46, .07, .46]]].forEach(([obj, pos, sc]) => {
    if (!obj) return; const c = new THREE.Mesh(sph(1, 16, 8), snowMat); c.position.set(...pos); c.scale.set(...sc); obj.add(c); seasonal.push(c);
  });
  // little snow drifts on the grass
  const drifts = new THREE.Group();
  for (let i = 0; i < 40; i++) {
    const a = i * 2.39996 + .4, r = 2 + (i * 53 % 100) / 100 * (R - 3), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (roadDist(x, z) < 1.5 || onPlayground(x, z, 1.2) || inArea(x, z, 1)) continue;
    const d = new THREE.Mesh(sph(.5 + (i % 3) * .2, 14, 8), snowMat); d.scale.y = .22; d.position.set(x, 0, z); d.receiveShadow = true;
    drifts.add(d);
  }
  extras.add(bake(drifts));
}

function setGrowth(g) { growth = { ...growth, ...g }; applyExtras(); }
function setSeason(sn) { season = sn || {}; applyExtras(); }

// =====================================================================
//  The outer ring of the home island: beach, night market, ferris wheel, cinema.
//  Tap one and the two of you go there (an "outing"), then come back to the road.
// =====================================================================
const MARKET = { x: 17.6, z: 5.8, ry: .35 }, CINE = { x: -23, z: -3, ry: .85 }, WHEEL = { x: -11.6, z: -20, ry: .45 };
const local = (P, lx, lz) => [P.x + lx * Math.cos(P.ry) + lz * Math.sin(P.ry), P.z - lx * Math.sin(P.ry) + lz * Math.cos(P.ry)];
const polar = (a, r) => [Math.sin(a) * r, Math.cos(a) * r]; // a = 0 points to the front of the island
const BEACH = { a0: -.72, a1: .95 };
const beachIn = a => { const u = (a - BEACH.a0) / (BEACH.a1 - BEACH.a0); return u <= 0 || u >= 1 ? 99 : R + .2 - 8.4 * Math.pow(Math.sin(u * Math.PI), .55) + Math.sin(a * 9) * .3; };
const seaIn = a => { const u = (a - BEACH.a0 - .12) / (BEACH.a1 - BEACH.a0 - .24); return u <= 0 || u >= 1 ? 99 : R + .2 - 4.7 * Math.pow(Math.sin(u * Math.PI), .5) + Math.sin(a * 13 + 1) * .15; };
function inArea(x, z, pad = .4) { // is this spot taken by one of the big areas?
  if (Math.hypot(x, z) > beachIn(Math.atan2(x, z)) - pad) return true;
  const inBox = (P, x0, x1, z0, z1) => { const c = Math.cos(P.ry), s = Math.sin(P.ry), dx = x - P.x, dz = z - P.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return lx > x0 - pad && lx < x1 + pad && lz > z0 - pad && lz < z1 + pad; };
  return inBox(MARKET, -1.4, 7.8, -1.2, 6) || inBox(CINE, -3.8, 4.4, -1, 5.6) || inBox(WHEEL, -4.6, 4.6, -1.6, 2.4) || inBox(HOME, -3.6, 8.4, -10, 2.4) || inBox(DRV, -.5, 8.2, -3.2, 6.6);
}
let seaMat, fallTex, boat, oars = [], wheelRotor, cabins = [], wheelSpeed = .12, screenCtx, screenTex, reel = [], reelImg = null, reelPrev = null, reelAt = -99, reelN = 0, stalls = [], steam = [], beachBall;
let outing = null, crewPlace = 'fire';

function strip(a0, a1, inner, outer, yIn, yOut, color, o = {}, n = 72) { // a curved ribbon following the island's edge
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * i / n, r0 = Math.min(inner(a), outer), [x0, z0] = polar(a, r0), [x1, z1] = polar(a, outer);
    pos.push(x0, yIn, z0, x1, yOut, z1); uv.push(i / n * 10, 1, i / n * 10, 0);
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return mesh(g, new THREE.MeshStandardMaterial({ color, roughness: .85, side: THREE.DoubleSide, ...o }), { cast: false, receive: true });
}
const bulbMats = new Map();
function partyBulb(color, k, size = .085) { // little lights share a few materials, so whole strings can be merged
  const key = color + k % 3;
  if (!bulbMats.has(key)) { const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0 }); bulbMats.set(key, m); archBulbs.push({ material: m, userData: { twinkle: bulbMats.size * 1.7 } }); }
  return mesh(sph(size, 8, 6), bulbMats.get(key), { cast: false });
}
// Merge everything in a group that never moves on its own into one mesh per material: far fewer draw calls on phones.
function bake(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), sets = new Map();
  const walk = o => { for (const c of o.children) { if (c.userData.live) continue; if (c.isMesh && !c.isInstancedMesh && !Array.isArray(c.material)) { const k = c.material.uuid + c.castShadow + c.receiveShadow; (sets.get(k) || sets.set(k, []).get(k)).push(c); } walk(c); } };
  walk(g);
  const M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const list of sets.values()) {
    if (list.length < 2 || list.some(m => m.children.length)) continue;
    const pos = [], nor = [], uv = [], idx = [];
    for (const m of list) {
      const q = m.geometry, P = q.attributes.position, Q = q.attributes.normal, U = q.attributes.uv, base = pos.length / 3;
      M.multiplyMatrices(inv, m.matrixWorld); N.getNormalMatrix(M);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); }
      if (q.index) for (let i = 0; i < q.index.count; i++) idx.push(q.index.getX(i) + base); else for (let i = 0; i < P.count; i++) idx.push(i + base);
      m.parent.remove(m); q.dispose();
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const out = new THREE.Mesh(geo, list[0].material); out.castShadow = list[0].castShadow; out.receiveShadow = list[0].receiveShadow; g.add(out);
  }
  return g;
}
const live = o => { o.userData.live = true; return o; };
function buildBeach() {
  const g = new THREE.Group(), WOOD = '#b98a5e', { a0, a1 } = BEACH;
  g.add(strip(a0, a1, beachIn, R - .3, .07, .07, '#f3dfb0'));
  g.add(strip(a0 + .12, a1 - .12, a => seaIn(a) - .28, R + .1, .09, .1, '#ffffff')); // foam
  const sea = strip(a0 + .12, a1 - .12, seaIn, R + .25, .1, .26, '#5cc3e0', { roughness: .22, transparent: true, opacity: .93 }); seaMat = sea.material; g.add(sea);
  // the sea spills over the edge of the island
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const x = cv.getContext('2d');
  x.fillStyle = '#8fd9ee'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 44; i++) { x.fillStyle = `rgba(255,255,255,${.25 + (i % 4) * .15})`; x.fillRect((i * 37) % 128, (i * 53) % 128, 2 + i % 3, 18 + (i * 7) % 40); x.fillRect((i * 37) % 128, (i * 53) % 128 - 128, 2 + i % 3, 18 + (i * 7) % 40); }
  fallTex = new THREE.CanvasTexture(cv); fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping; fallTex.colorSpace = THREE.SRGBColorSpace;
  const fall = strip(a0 + .2, a1 - .2, () => R + .25, R + .45, .26, -4.6, '#ffffff', { map: fallTex, transparent: true, opacity: .8, depthWrite: false }); g.add(fall);
  // pier with lanterns
  const pa = .66, pier = new THREE.Group(); { const [px, pz] = polar(pa, 0); pier.position.set(px, 0, pz); pier.rotation.y = pa; } g.add(pier);
  for (let k = 0; k < 11; k++) pier.add(mesh(rbox(1.5, .1, .42, .03), k % 2 ? WOOD : '#a97c52', { pos: [0, .5, R - 5.4 + k * .46], receive: true }));
  [R - 5.3, R - 3.1, R - 1].forEach((z, i) => [-1, 1].forEach(sd => {
    pier.add(mesh(cyl(.08, .09, 1.5, 8), '#8a6242', { pos: [sd * .76, .45, z] }));
    if (sd === (i % 2 ? 1 : -1)) glow(pier, [sd * .76, 1.4, z], { color: '#ffc16b', max: 10, dist: 9, halo: 1.3, real: i === 2 }).bulb.scale.setScalar(.8);
  }));
  // rowing boat
  boat = new THREE.Group(); g.add(boat);
  const hull = mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#e4687f', { scale: [.98, .62, 1.75], pos: [0, .5, 0], mat: { side: THREE.DoubleSide } }); boat.add(hull);
  boat.add(mesh(new THREE.TorusGeometry(1, .07, 8, 36), '#fff6ea', { rot: [Math.PI / 2, 0, 0], scale: [.98, 1.75, 1], pos: [0, .5, 0] }));
  boat.add(mesh(cyl(1, 1, .05, 28), WOOD, { scale: [.82, 1, 1.45], pos: [0, .2, 0], cast: false }));
  boat.add(mesh(rbox(1.7, .08, .4, .03), WOOD, { pos: [0, .4, -.85] }), mesh(rbox(1.7, .08, .4, .03), WOOD, { pos: [0, .4, .85] }));
  oars = [-1, 1].map(sd => { const o = new THREE.Group(); o.position.set(sd * .95, .6, 0); o.add(mesh(cyl(.035, .035, 1.7, 6), '#caa070', { rot: [0, 0, Math.PI / 2], pos: [sd * .55, 0, 0] }), mesh(rbox(.45, .05, .22, .02), '#caa070', { pos: [sd * 1.45, 0, 0] })); boat.add(o); return o; });
  { const s = new THREE.Object3D(); s.name = 'boatSeat'; s.position.set(0, -.02, 0); boat.add(s); }
  // parasol, deck chairs, palms, ball, starfish
  const [ux, uz] = polar(.17, R - 6), sun = new THREE.Group(); sun.position.set(ux, .07, uz); sun.rotation.y = .17; g.add(sun);
  sun.add(mesh(cyl(.05, .05, 2.5, 8), '#fff6ea', { pos: [0, 1.25, 0] }));
  for (let k = 0; k < 8; k++) sun.add(new THREE.Mesh(new THREE.ConeGeometry(1.35, .6, 3, 1, true, k / 8 * Math.PI * 2, Math.PI / 4), mat(k % 2 ? '#ffffff' : '#ff8fa3', { side: THREE.DoubleSide }))).children.at(-1).position.y = 2.5;
  [-1, 1].forEach(sd => {
    const c = new THREE.Group(); c.position.set(sd * .85, 0, .35); sun.add(c);
    c.add(mesh(rbox(.75, .08, 1.1, .03), sd < 0 ? '#6bb6e8' : '#ffd166', { pos: [0, .34, .15], rot: [-.08, 0, 0] }), mesh(rbox(.75, .08, .85, .03), sd < 0 ? '#6bb6e8' : '#ffd166', { pos: [0, .62, -.6], rot: [1.05, 0, 0] }));
    [[-.32, .55], [.32, .55], [-.32, -.3], [.32, -.3]].forEach(([lx, lz]) => c.add(mesh(cyl(.03, .03, .34, 6), WOOD, { pos: [lx, .17, lz] })));
  });
  [[-.5, R - 6.4, 2.9], [.96, R - 5.8, 2.5]].forEach(([a, r, h], i) => { const p = makePalm(h), [x, z] = polar(a, r); p.position.set(x, 0, z); p.rotation.y = i * 2; g.add(p); });
  beachBall = new THREE.Group(); ['#ff7f8f', '#ffffff', '#6bb6e8', '#ffffff', '#ffd166', '#ffffff'].forEach((c, k) => beachBall.add(mesh(new THREE.SphereGeometry(.3, 6, 14, k / 6 * Math.PI * 2, Math.PI / 3), c)));
  { const [x, z] = polar(-.12, R - 5.6); beachBall.position.set(x, .37, z); } g.add(beachBall);
  [[-.3, R - 5.5, '#ff9e6b'], [.42, R - 5.9, '#f6a5b5']].forEach(([a, r, c]) => { const [x, z] = polar(a, r), s = new THREE.Group(); for (let k = 0; k < 5; k++) { const y = k / 5 * Math.PI * 2; s.add(mesh(sph(.13, 8, 6), c, { scale: [.6, .35, 1.3], pos: [Math.sin(y) * .13, .04, Math.cos(y) * .13], rot: [0, y, 0], cast: false })); } s.position.set(x, .07, z); g.add(s); });
  live(boat); live(beachBall); oars.forEach(live); bake(boat); oars.forEach(bake);
  placeBoat(0, 0);
  return bake(g);
}
const BOAT_HOME = .5, BOAT_FAR = -.4;
let boatTurn = 0;
function placeBoat(u, t) { // u: 0..1 along the trip (out and back)
  const s = .5 - .5 * Math.cos(u * Math.PI * 2), a = BOAT_HOME + (BOAT_FAR - BOAT_HOME) * s, [x, z] = polar(a, R - 1.7);
  boat.position.set(x, .06 + Math.sin(t * 1.7) * .05, z);
  const out = a - Math.PI / 2; boatTurn += ((u > .47 ? 1 : 0) - boatTurn) * .05;
  boat.rotation.set(Math.sin(t * 1.3) * .03, out + boatTurn * Math.PI, Math.sin(t * 1.7 + 1) * .04);
}

function pictureMat(w, h, draw, glowing = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: tx, roughness: .8, ...(glowing ? { emissiveMap: tx } : {}) }); if (glowing) archGlowMats.push(m); return m;
}
const STALLS = [
  { name: 'Bubble tea', icon: '🧋', say: 'bubble tea! 🧋', c: '#c98a5e', bits: ['🧋', '🤎', '✨'] },
  { name: 'Satay', icon: '🍢', say: 'satay time! 🍢', c: '#e0563f', bits: ['🍢', '🔥', '🥜'] },
  { name: 'Ice cream', icon: '🍦', say: 'ice cream! 🍦', c: '#f28aa5', bits: ['🍦', '🍓', '💕'] },
  { name: 'Dim sum', icon: '🥟', say: 'so many dumplings! 🥟', c: '#5fae8b', bits: ['🥟', '🥢', '😋'] },
];
function makeStall(s, i) {
  const g = new THREE.Group(), W = '#a97c52';
  g.add(mesh(rbox(2, .95, .85, .05), '#fff3df', { pos: [0, .48, 0] }), mesh(rbox(2.14, .1, 1, .03), W, { pos: [0, .98, 0] }), mesh(rbox(2.02, .26, .06, .02), s.c, { pos: [0, .55, .43] }));
  [[-.95, .4], [.95, .4], [-.95, -.4], [.95, -.4]].forEach(([x, z]) => g.add(mesh(cyl(.045, .045, 2.3, 8), W, { pos: [x, 1.15, z] })));
  const aw = pictureMat(256, 64, (x, w, h) => { for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#fff8ee' : s.c; x.fillRect(k * w / 8, 0, w / 8, h); } }, false);
  g.add(mesh(new THREE.BoxGeometry(2.35, .07, 1.5), aw, { pos: [0, 2.32, .14], rot: [.26, 0, 0] }));
  const sign = pictureMat(384, 128, (x, w, h) => {
    x.fillStyle = s.c; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff3d6'; x.lineWidth = 8; x.strokeRect(8, 8, w - 16, h - 16);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = '700 44px Inter, system-ui, sans-serif'; x.fillText(s.icon + ' ' + s.name, w / 2, h / 2 + 3);
  });
  g.add(mesh(new THREE.BoxGeometry(1.9, .62, .08), sign, { pos: [0, 2.92, .3] }));
  // the goods
  if (i === 0) [-.6, -.25, .1].forEach((x, k) => g.add(mesh(cyl(.11, .085, .3, 14), ['#c99a6e', '#e8b7c4', '#a8cf9a'][k], { pos: [x, 1.18, .15] }), mesh(cyl(.015, .015, .28, 5), '#d6546f', { pos: [x + .03, 1.42, .15], rot: [0, 0, -.15] }), mesh(cyl(.115, .115, .03, 14), '#ffffff', { pos: [x, 1.34, .15] })));
  if (i === 1) { g.add(mesh(rbox(1.2, .16, .5, .03), '#4a4555', { pos: [0, 1.1, .1] }), mesh(rbox(1.08, .04, .4, .02), new THREE.MeshStandardMaterial({ color: '#ff7a3a', emissive: '#ff5a1f', emissiveIntensity: .9 }), { pos: [0, 1.18, .1] })); for (let k = 0; k < 6; k++) g.add(mesh(cyl(.012, .012, .6, 4), '#e8cf9c', { pos: [-.45 + k * .18, 1.24, .16], rot: [Math.PI / 2, 0, 0] }), mesh(cap(.045, .2), '#9a5a30', { pos: [-.45 + k * .18, 1.25, .06], rot: [Math.PI / 2, 0, 0] })); }
  if (i === 2) [-.55, -.1, .35].forEach((x, k) => g.add(mesh(new THREE.ConeGeometry(.12, .34, 12), '#e0b070', { pos: [x, 1.2, .15], rot: [Math.PI, 0, 0] }), mesh(sph(.14, 14, 10), ['#fff3df', '#f6a5b5', '#a8dcc4'][k], { pos: [x, 1.42, .15] }), mesh(sph(.1, 12, 8), ['#f6a5b5', '#8a5a3c', '#fff3df'][k], { pos: [x, 1.57, .15] })));
  if (i === 3) [-.5, .15].forEach((x, k) => { for (let j = 0; j < 2 + k; j++) g.add(mesh(cyl(.27, .27, .15, 20), j % 2 ? '#d9b37c' : '#c99e64', { pos: [x, 1.11 + j * .16, .1] })); for (let j = 0; j < 4; j++) g.add(mesh(sph(.085, 10, 8), '#fff8ec', { scale: [1, .8, 1], pos: [x + Math.cos(j * 1.57) * .12, 1.24 + (1 + k) * .16, .1 + Math.sin(j * 1.57) * .12] })); });
  if (i % 2) for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(sph(.12, 8, 6), new THREE.MeshStandardMaterial({ color: '#fff', transparent: true, opacity: .4, depthWrite: false })); p.userData = { phase: k / 3, x: i === 1 ? 0 : .15 }; g.add(p); steam.push(p); }
  // two paper lanterns hanging off the awning
  [-1, 1].forEach(sd => glow(g, [sd * .98, 1.86, .82], { color: i % 2 ? '#ff8a5a' : '#ffc06b', real: false, pool: false, halo: 1.1 }).bulb.scale.set(1, .85, 1));
  return bake(g);
}
function buildMarket() {
  const g = new THREE.Group(); g.position.set(MARKET.x, 0, MARKET.z); g.rotation.y = MARKET.ry;
  g.add(mesh(rbox(8.7, .06, 3.9, .02), '#e2cdb0', { pos: [3.35, .02, 1.7], cast: false, receive: true }));
  for (let k = 0; k < 14; k++) g.add(mesh(cyl(.42, .42, .03, 10), k % 2 ? '#d3bb9b' : '#ecdcc4', { pos: [-.45 + (k % 7) * 1.25, .06, 1.6 + (k > 6 ? 1.3 : 0) + (k % 2) * .35], scale: [1.2, 1, .9], cast: false, receive: true }));
  STALLS.forEach((s, i) => { const st = tappable(makeStall(s, i), 'stall', null, { stall: i }); st.position.set(i * 2.2, .04, 0); live(st); g.add(st); stalls.push(st); });
  // tables with stools, and a zigzag of little lights over the street
  [[1, 4.9], [5, 4.6]].forEach(([x, z]) => {
    g.add(mesh(cyl(.6, .6, .07, 24), '#fff3df', { pos: [x, .72, z] }), mesh(cyl(.06, .09, .7, 8), '#8a6242', { pos: [x, .36, z] }), mesh(cyl(.08, .07, .2, 10), '#d6546f', { pos: [x - .2, .85, z] }), mesh(cyl(.08, .07, .2, 10), '#6bb6e8', { pos: [x + .22, .85, z + .1] }));
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + .5; g.add(mesh(cyl(.22, .19, .42, 14), ['#ff8fa3', '#ffd166', '#7fd1ae'][k], { pos: [x + Math.cos(a) * 1, .21, z + Math.sin(a) * 1] })); }
  });
  const P = [[-1.3, .7], [1.2, 3.9], [3.7, .9], [6, 3.6], [7.6, .7]], cols = ['#ffd166', '#ff9e6b', '#ff8fa3', '#ffe7b0'];
  [P[1], P[3]].forEach(([x, z]) => g.add(mesh(cyl(.05, .07, 3.5, 8), '#8a6242', { pos: [x, 1.75, z] })));
  for (let s = 0; s < 4; s++) for (let k = 0; k < 7; k++) {
    const u = (k + .5) / 7, c = cols[(k + s) % 4], b = partyBulb(c, k);
    b.position.set(P[s][0] + (P[s + 1][0] - P[s][0]) * u, 3.4 - Math.sin(u * Math.PI) * .4, P[s][1] + (P[s + 1][1] - P[s][1]) * u); g.add(b);
  }
  glow(g, [3.6, 3, 2.6], { color: '#ffb066', max: 22, dist: 11, bulb: false, halo: .001 });
  return bake(g);
}

function buildWheel() {
  const g = new THREE.Group(), RR = 4, H = 5.3, PINK = '#f28aa5'; g.position.set(WHEEL.x, 0, WHEEL.z); g.rotation.y = WHEEL.ry;
  g.add(mesh(rbox(6.4, .16, 2.6, .05), '#e9d7c0', { pos: [0, .06, 0], receive: true }));
  [-1, 1].forEach(sd => { [-1, 1].forEach(s2 => { const L = Math.hypot(H, 2.3); g.add(mesh(cyl(.11, .15, L, 10), '#fff3ea', { pos: [s2 * 1.15, H / 2, sd * .95], rot: [0, 0, s2 * Math.atan2(2.3, H)] })); }); });
  g.add(mesh(cyl(.2, .2, 2.3, 16), '#ffd166', { pos: [0, H, 0], rot: [Math.PI / 2, 0, 0] }));
  wheelRotor = new THREE.Group(); wheelRotor.position.set(0, H, 0); g.add(wheelRotor);
  const heart = mesh(heartShapeGeo(), new THREE.MeshStandardMaterial({ color: '#ff5f84', emissive: '#ff5f84', emissiveIntensity: .25 }), { pos: [0, 0, 1.2], scale: 2.2 }); g.add(heart);
  [-.62, .62].forEach(z => {
    wheelRotor.add(mesh(new THREE.TorusGeometry(RR, .09, 8, 56), PINK, { pos: [0, 0, z] }), mesh(new THREE.TorusGeometry(RR * .55, .05, 6, 40), '#b9a3ec', { pos: [0, 0, z] }));
    for (let k = 0; k < 4; k++) wheelRotor.add(mesh(cyl(.04, .04, RR * 2, 6), '#fff3ea', { pos: [0, 0, z], rot: [0, 0, k / 4 * Math.PI] }));
  });
  const cols = ['#ff8fa3', '#ffd166', '#7fd1ae', '#6bb6e8', '#b9a3ec', '#ff9e6b', '#ff8fa3', '#7fd1ae'];
  cabins = cols.map((c, k) => {
    const a = k / 8 * Math.PI * 2, cb = new THREE.Group(); cb.position.set(Math.cos(a) * RR, Math.sin(a) * RR, 0); wheelRotor.add(cb);
    cb.add(mesh(cyl(.035, .035, 1.35, 6), '#8a8398', { rot: [Math.PI / 2, 0, 0] }));
    cb.add(mesh(new THREE.SphereGeometry(.68, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), c, { pos: [0, -.95, 0], scale: [1, .75, .82], mat: { side: THREE.DoubleSide } }));
    cb.add(mesh(new THREE.TorusGeometry(.68, .05, 6, 24), '#fff6ea', { pos: [0, -.95, 0], rot: [Math.PI / 2, 0, 0], scale: [1, .82, 1] }));
    [-1, 1].forEach(sd => cb.add(mesh(cyl(.025, .025, 1, 5), '#fff6ea', { pos: [sd * .6, -.45, 0] })));
    cb.add(mesh(new THREE.ConeGeometry(.78, .4, 16), c, { pos: [0, .18, 0], scale: [1, 1, .85] }));
    const s = new THREE.Object3D(); s.position.set(0, -1.28, 0); s.name = 'seat'; cb.add(s); return cb;
  });
  for (let k = 0; k < 32; k++) { // bulbs round the rim
    const a = k / 32 * Math.PI * 2, c = ['#ffd166', '#ff8fa3', '#8fd3f4', '#fff3c4'][k % 4], b = partyBulb(c, k >> 2, .1);
    b.position.set(Math.cos(a) * RR, Math.sin(a) * RR, .74); wheelRotor.add(b);
  }
  glow(g, [0, H, 1.5], { color: '#ff8fb0', bulb: false, halo: 9, real: false, pool: false });
  cabins.forEach(c => bake(live(c))); bake(live(wheelRotor));
  // ticket booth
  const tb = new THREE.Group(); tb.position.set(3.6, 0, 1.6); g.add(tb);
  tb.add(mesh(rbox(.95, 1.5, .8, .06), '#fff3df', { pos: [0, .75, 0] }), mesh(rbox(.6, .5, .06, .02), '#5b4a5e', { pos: [0, 1, .42] }), mesh(new THREE.ConeGeometry(.85, .55, 4), '#ff8fa3', { pos: [0, 1.78, 0], rot: [0, Math.PI / 4, 0] }));
  return bake(g);
}

function buildCinema() {
  const g = new THREE.Group(), W = '#8a6242'; g.position.set(CINE.x, 0, CINE.z); g.rotation.y = CINE.ry;
  const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360; screenCtx = cv.getContext('2d'); screenTex = new THREE.CanvasTexture(cv); screenTex.colorSpace = THREE.SRGBColorSpace;
  g.add(mesh(rbox(6.2, 3.6, .16, .05), '#4a3f55', { pos: [0, 2.95, 0] }));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(5.84, 3.285), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false })); scr.position.set(0, 2.95, .13); g.add(scr);
  [-2.7, 2.7].forEach(x => g.add(mesh(cyl(.1, .13, 4.9, 10), W, { pos: [x, 2.45, -.14] })));
  // rug and beanbags
  g.add(mesh(cyl(1, 1, .05, 40), '#c9b4ea', { scale: [3.5, 1, 1.9], pos: [0, .03, 3.7], cast: false, receive: true }), mesh(cyl(1, 1, .05, 40), '#e2d5f5', { scale: [3.1, 1, 1.55], pos: [0, .045, 3.7], cast: false, receive: true }));
  [[-.5, 3.1, '#ff8fa3'], [.5, 3.1, '#6bb6e8'], [-2.3, 3.4, '#7fd1ae'], [-1.3, 4.6, '#ffd166'], [1.4, 4.6, '#ff9e6b']].forEach(([x, z, c]) => g.add(mesh(sph(.62, 20, 14), c, { scale: [1, .55, 1], pos: [x, .28, z], receive: true })));
  // popcorn cart
  const pc = new THREE.Group(); pc.position.set(-3.5, 0, 1.4); pc.rotation.y = .3; g.add(pc);
  pc.add(mesh(rbox(.9, .55, .6, .04), '#e0564f', { pos: [0, .62, 0] }), mesh(rbox(.84, .65, .54, .03), '#fff6dc', { pos: [0, 1.2, 0] }), mesh(rbox(1, .12, .7, .03), '#e0564f', { pos: [0, 1.6, 0] }));
  for (let k = 0; k < 12; k++) pc.add(mesh(sph(.1, 7, 5), '#fff2b8', { pos: [-.3 + (k % 4) * .2, 1.58 + (k > 7 ? .16 : .1), -.15 + (k % 3) * .15], cast: false }));
  [-1, 1].forEach(sd => pc.add(mesh(new THREE.TorusGeometry(.24, .045, 6, 18), '#ffd166', { pos: [sd * .3, .26, .34] })));
  // fairy lights from the screen to two posts
  const P = [[[-2.7, 4.8, 0], [-3.7, 2.7, 5]], [[2.7, 4.8, 0], [3.7, 2.7, 5]]];
  P.forEach(([a, b], s) => {
    g.add(mesh(cyl(.05, .07, 2.75, 8), W, { pos: [b[0], 1.37, b[2]] }));
    for (let k = 0; k < 10; k++) { const u = (k + .5) / 10, m = partyBulb('#ffd98a', k, .075); m.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * .6, a[2] + (b[2] - a[2]) * u); g.add(m); }
  });
  glow(g, [0, 2.6, 2.6], { color: '#cfd8ff', max: 14, dist: 9, bulb: false, halo: .001, flicker: .12 });
  drawScreen(1); return bake(g);
}
function drawScreen(k) { // k: how far the crossfade to the current photo has got
  const x = screenCtx, w = 640, h = 360;
  const cover = (im, z) => { const s = Math.max(w / im.width, h / im.height) * z; x.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s); };
  x.globalAlpha = 1;
  if (!reelImg) {
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#ffb3c4'); g.addColorStop(1, '#b9a3ec'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 54px Fraunces, Georgia, serif'; x.fillText('Our Little Cinema', w / 2, h / 2 - 18);
    x.font = '500 24px Inter, system-ui, sans-serif'; x.fillText(reel.length ? 'starting soon…' : 'add photos to an album to fill the screen 💕', w / 2, h / 2 + 40);
  } else {
    if (reelPrev) cover(reelPrev.im, 1); else { x.fillStyle = '#1c1626'; x.fillRect(0, 0, w, h); }
    x.globalAlpha = k; cover(reelImg.im, 1);
    const g = x.createLinearGradient(0, h - 90, 0, h); g.addColorStop(0, 'rgba(20,12,24,0)'); g.addColorStop(1, 'rgba(20,12,24,.7)'); x.fillStyle = g; x.fillRect(0, h - 90, w, 90);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = '600 28px Fraunces, Georgia, serif'; x.fillText(reelImg.title.slice(0, 34), w / 2, h - 22); x.globalAlpha = 1;
  }
  screenTex.needsUpdate = true;
}
let reelLoading = false, reelFade = 1;
function setReel(photos) {
  // up to 16 photos, shuffled so every visit is a little different
  const a = [...(photos || [])]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  reel = a.slice(0, 16); reelN = 0; reelAt = -99; if (!reel.length) reelImg = reelPrev = null; if (screenCtx) drawScreen(1);
}
function updateReel(dt, t) {
  if (reelFade < 1) { reelFade = Math.min(1, reelFade + dt * 1.4); drawScreen(reelFade); if (reelFade >= 1) reelPrev = null; }
  if (!reel.length || reelLoading || island !== 'home' || t - reelAt < 6 || (reel.length === 1 && reelImg)) return;
  reelLoading = true; const p = reel[reelN++ % reel.length], im = new Image(), mine = reel;
  im.onload = () => { reelLoading = false; if (mine !== reel || !renderer) return; reelPrev = reelImg; reelImg = { im, title: p.title }; reelAt = clock.elapsedTime; reelFade = 0; };
  im.onerror = () => { reelLoading = false; reelAt = clock.elapsedTime - 4; };
  im.src = p.url;
}

function buildAreas() {
  steam = []; stalls = []; outing = null; crewPlace = 'fire'; reelImg = reelPrev = null; reelLoading = false; reelFade = 1; reelAt = -99; wheelSpeed = .12;
  world.add(tappable(buildBeach(), 'beach', null)); world.add(buildMarket());
  world.add(tappable(buildWheel(), 'wheel', null)); world.add(tappable(buildCinema(), 'cinema', null));
  buildHome();
}
// ---------- outings ----------
// ---------- garage, the AMG and the backyard (all in the house's own coordinates) ----------
const HOME = { x: 10.4, z: -5.2, ry: -.35 }, DRV = { x: 10.6, z: -3.15, ry: 0 }, GAR = { x: 5.7, z: -.55 }, PAD = 4.3; // DRV: the garage's own frame, turned to face the front
let car, carRun = null, drivePath, tub, tubSteam = [], grillSmoke = [];
function loft(stations, exp, color, o = {}, arc = [0, Math.PI * 2], n = 28) { // a smooth skin over cross-sections: [z, half width, bottom, top]
  const curves = [1, 2, 3].map(k => new THREE.CatmullRomCurve3(stations.map(s => new THREE.Vector3(s[0], s[k], 0)), false, 'centripetal'));
  const M = (stations.length - 1) * 6, pos = [], idx = [], full = arc[1] - arc[0] > 6.2, N = full ? n : n + 1;
  for (let i = 0; i <= M; i++) {
    const [w, b, t] = curves.map(c => c.getPoint(i / M)), my = (b.y + t.y) / 2, h = (t.y - b.y) / 2;
    for (let j = 0; j < N; j++) { const a = arc[0] + (arc[1] - arc[0]) * j / n, c = Math.cos(a), s = Math.sin(a); pos.push(Math.sign(c) * Math.abs(c) ** exp * w.y, my + Math.sign(s) * Math.abs(s) ** exp * h, w.x); }
    if (i) for (let j = 0; j < n; j++) { const p = (i - 1) * N + j, q = (i - 1) * N + (j + 1) % N, r = i * N + j, u = i * N + (j + 1) % N; idx.push(p, q, r, q, u, r); }
  }
  if (full) for (const [row, flip] of [[0, 1], [M, 0]]) { const c = pos.length / 3, b = row * N; pos.push(0, pos.slice(b * 3, (b + N) * 3).filter((_, k) => k % 3 === 1).reduce((x, y) => x + y) / N, pos[b * 3 + 2]); for (let j = 0; j < N; j++) flip ? idx.push(c, b + (j + 1) % N, b + j) : idx.push(c, b + j, b + (j + 1) % N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return mesh(g, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, ...o }));
}
function makeAMG() { // a toy-sized AMG GT 63 coupé, nose towards +z
  const g = new THREE.Group(), DARK = '#1c1d22', paint = new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: .26, metalness: .25 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#eef1f5', roughness: .2, metalness: .2 }), black = new THREE.MeshStandardMaterial({ color: DARK, roughness: .5 });
  const body = loft([[-1.86, .6, .4, .74], [-1.74, .76, .3, .86], [-1.2, .86, .22, .9], [-.5, .8, .2, .83], [.4, .79, .2, .81], [1.1, .855, .2, .775], [1.5, .85, .2, .71], [1.76, .8, .21, .62], [1.88, .7, .25, .53]], .42, '#fff'); body.material = paint; g.add(body);
  [[-1.15, .67, .6, .275], [1.12, .7, .5, .27]].forEach(([z, x, y, h]) => [-1, 1].forEach(s => g.add(mesh(sph(1, 24, 16), paint, { pos: [s * x, y, z], scale: [.195, h, .62] })))); // muscular arches
  // cabin: tinted glass all round, painted roof and tail, two riders inside when you are out for a drive
  const cab = [[-1.62, .5, .62, .86], [-1.15, .6, .62, 1.05], [-.6, .64, .62, 1.19], [-.1, .64, .62, 1.22], [.25, .62, .62, 1.12], [.74, .56, .62, .8]];
  g.add(mesh(rbox(1.05, .1, 1.3, .04), '#7a2f36', { pos: [0, .8, -.4], cast: false }));
  g.add(loft(cab, .62, '#28303c', { roughness: .12, transparent: true, opacity: .45 }, undefined, 32));
  const skin = pts => pts.map(([z, w, b, t]) => [z, w + .012, b, t + .014]), top = (st, a) => { const m = loft(skin(st), .62, '#fff', {}, [a, Math.PI - a], 18); m.material = paint; paint.side = THREE.DoubleSide; return m; };
  g.add(top([[-.72, .628, .62, 1.166], [-.6, .64, .62, 1.19], [-.1, .64, .62, 1.22], [.08, .633, .62, 1.187]], .62)); // roof panel
  g.add(top([[-1.62, .5, .62, .86], [-1.45, .54, .62, .93], [-1.33, .565, .62, .98]], .25)); // boot lid
  g.add(mesh(rbox(.98, .035, .16, .015), black, { pos: [0, .905, -1.72], rot: [.16, 0, 0] })); // little spoiler
  [-1, 1].forEach(s => g.add(mesh(rbox(.09, .03, .8, .012), paint, { pos: [s * .27, .776, .98], rot: [.075, 0, 0], cast: false }))); // power domes on the long bonnet
  const riders = new THREE.Group(); riders.name = 'riders'; riders.visible = false; g.add(live(riders));
  [[-.27, '#2a2024'], [.27, '#1b1518']].forEach(([x, hair], i) => {
    riders.add(mesh(sph(.15, 16, 12), '#f7d3b5', { pos: [x, .97, -.2] }), mesh(sph(.165, 16, 12), hair, { pos: [x, 1, -.235] }), mesh(cap(.13, .1), i ? '#f28aa5' : '#ffffff', { pos: [x, .77, -.24] }));
    if (i) riders.add(mesh(rbox(.28, .3, .1, .04), hair, { pos: [x, .86, -.36] }));
    [-1, 1].forEach(e => riders.add(mesh(sph(.018, 6, 5), '#2a2024', { pos: [x + e * .05, .96, -.055], cast: false })));
  });
  // Panamericana grille with the star
  g.add(mesh(sph(1, 24, 14), black, { pos: [0, .42, 1.84], scale: [.47, .135, .085], cast: false }));
  for (let k = -7; k <= 7; k++) g.add(mesh(cyl(.01, .01, .24 * Math.sqrt(1 - (k / 8) ** 2), 6), chrome, { pos: [k * .056, .42, 1.928 - k * k * .0009], cast: false }));
  g.add(mesh(new THREE.TorusGeometry(.085, .014, 8, 24), chrome, { pos: [0, .42, 1.955], cast: false }), mesh(cyl(.08, .08, .01, 20), black, { pos: [0, .42, 1.945], rot: [Math.PI / 2, 0, 0], cast: false }));
  for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + k * Math.PI * 2 / 3; g.add(mesh(rbox(.018, .08, .014, .004), chrome, { pos: [Math.cos(a) * .04, .42 + Math.sin(a) * .04, 1.96], rot: [0, 0, a - Math.PI / 2], cast: false })); }
  g.add(mesh(rbox(1.3, .035, .16, .015), black, { pos: [0, .24, 1.8] })); // splitter
  [-1, 1].forEach(s => g.add(mesh(sph(1, 14, 10), black, { pos: [s * .64, .35, 1.77], scale: [.13, .085, .09], rot: [0, s * .35, 0], cast: false }))); // side intakes
  const head = new THREE.MeshStandardMaterial({ color: '#f4f8ff', emissive: '#dfeaff', emissiveIntensity: .5, roughness: .2 }), tail = new THREE.MeshStandardMaterial({ color: '#d8232f', emissive: '#ff2436', emissiveIntensity: .5 });
  [-1, 1].forEach(s => {
    g.add(mesh(sph(1, 16, 10), black, { pos: [s * .635, .592, 1.695], scale: [.19, .05, .1], rot: [.25, s * .55, s * .2], cast: false }), mesh(sph(1, 16, 10), head, { pos: [s * .645, .618, 1.745], scale: [.155, .021, .098], rot: [.25, s * .55, s * .2], cast: false }));
    g.add(mesh(rbox(.42, .05, .05, .02), tail, { pos: [s * .43, .7, -1.86], rot: [0, s * -.14, 0], cast: false }));
    [.34, .5].forEach(x => g.add(mesh(cyl(.05, .05, .1, 14), chrome, { pos: [s * x, .32, -1.86], rot: [Math.PI / 2, 0, 0] }), mesh(cyl(.036, .036, .02, 12), black, { pos: [s * x, .32, -1.912], rot: [Math.PI / 2, 0, 0], cast: false })));
    g.add(mesh(rbox(.1, .1, .14, .04), paint, { pos: [s * .8, .89, .42] }), mesh(rbox(.16, .025, .04, .01), black, { pos: [s * .7, .84, .42] })); // mirrors
    g.add(mesh(rbox(.02, .045, .3, .008), black, { pos: [s * .81, .56, .62], cast: false }), mesh(rbox(.015, .03, .2, .006), chrome, { pos: [s * .815, .62, -.35], cast: false }), mesh(rbox(.06, .07, 1.5, .02), black, { pos: [s * .77, .23, 0] })); // vent, handle, sill
  });
  g.add(mesh(rbox(1.25, .14, .1, .04), black, { pos: [0, .32, -1.8] }));
  const plate = (w, h, draw) => new THREE.BoxGeometry(w, h, .015).rotateY(0) && mesh(new THREE.BoxGeometry(w, h, .015), pictureMat(256, 72, draw, false), { cast: false });
  const text = (bg, fg, s) => (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = '700 50px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, w / 2, h / 2 + 3); };
  const pl = names.slice(0, 2).map(n => String(n)[0]?.toUpperCase()).join(' ♥ ');
  const p1 = plate(.44, .124, text('#ffffff', '#1c1d22', pl)); p1.position.set(0, .56, -1.878); p1.rotation.y = Math.PI; g.add(p1);
  const p2 = plate(.34, .09, text('#c9ced6', '#1c1d22', 'GT 63')); p2.position.set(-.42, .82, -1.83); p2.rotation.set(0, Math.PI + .2, 0); g.add(p2);
  // wheels: ten-spoke rims and yellow calipers
  const wheels = [];
  [[-1.15], [1.12]].forEach(([z]) => [-1, 1].forEach(s => {
    g.add(mesh(cyl(.36, .36, .16, 28), black, { pos: [s * .785, .34, z], rot: [0, 0, Math.PI / 2], cast: false }));
    const w = new THREE.Group(); w.position.set(s * .79, .33, z);
    w.add(mesh(cyl(.33, .33, .22, 30), '#24252a', { rot: [0, 0, Math.PI / 2] }), mesh(cyl(.25, .25, .23, 28), '#5b6069', { rot: [0, 0, Math.PI / 2], cast: false }), mesh(new THREE.TorusGeometry(.245, .02, 8, 30), chrome, { rot: [0, Math.PI / 2, 0], pos: [s * .115, 0, 0], cast: false }), mesh(cyl(.05, .05, .25, 12), chrome, { rot: [0, 0, Math.PI / 2], cast: false }));
    for (let k = 0; k < 10; k++) { const a = Math.floor(k / 2) * Math.PI * .4 + (k % 2 ? .13 : -.13); w.add(mesh(box(.02, .22, .032), chrome, { pos: [s * .12, Math.cos(a) * .135, Math.sin(a) * .135], rot: [a, 0, 0], cast: false })); }
    g.add(mesh(rbox(.03, .13, .07, .01), '#ffcf33', { pos: [s * .908, .4, z - .15], rot: [-.5, 0, 0], cast: false }));
    bake(w); wheels.push(live(w)); g.add(w);
  }));
  const beam = new THREE.Mesh(new THREE.CircleGeometry(1.5, 28), new THREE.MeshBasicMaterial({ map: haloTexture(), color: '#fff0c8', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  beam.rotation.x = -Math.PI / 2; beam.scale.set(1, 1.7, 1); beam.position.set(0, .1, 3.6); beam.renderOrder = 2; g.add(live(beam));
  bake(g); g.userData = { wheels, riders, head, tail, beam }; return g;
}
function makeGarage() {
  const g = new THREE.Group(), W = 4.2, D = 4.6, H = 2.3, T = .16, CREAM = '#fff6ea', { x, z } = GAR;
  g.add(mesh(rbox(W, .08, D, .02), '#c9c4c6', { pos: [x, .03, z], receive: true, cast: false }));
  g.add(mesh(rbox(T, H, D, .05), CREAM, { pos: [x - W / 2, H / 2, z], receive: true }), mesh(rbox(T, H, D, .05), CREAM, { pos: [x + W / 2, H / 2, z], receive: true }), mesh(rbox(W, H, T, .05), CREAM, { pos: [x, H / 2, z - D / 2], receive: true }));
  g.add(mesh(rbox(W + .1, .5, .2, .05), CREAM, { pos: [x, H - .2, z + D / 2] }), mesh(rbox(W - .5, .16, .5, .05), '#d9d3d0', { pos: [x, H - .5, z + D / 2 - .3] })); // lintel and rolled-up door
  [-1, 1].forEach(s => g.add(mesh(rbox(.3, H, .22, .05), CREAM, { pos: [x + s * (W / 2 - .08), H / 2, z + D / 2] })));
  const sh = new THREE.Shape(); sh.moveTo(-W / 2 - .25, 0); sh.lineTo(0, 1.15); sh.lineTo(W / 2 + .25, 0); sh.lineTo(-W / 2 - .25, 0);
  const roof = new THREE.ExtrudeGeometry(sh, { depth: D + .3, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 2 }); roof.translate(0, 0, -(D + .3) / 2);
  g.add(mesh(roof, '#d6546f', { pos: [x, H + .02, z] }));
  // inside: glowing AMG sign, light strips, tool board, tyres
  const sign = pictureMat(320, 90, (c, w, h) => { c.fillStyle = '#23242b'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'italic 800 62px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('/// AMG', w / 2, h / 2 + 4); });
  g.add(mesh(new THREE.BoxGeometry(1.7, .48, .05), sign, { pos: [x, 1.62, z - D / 2 + .13], cast: false }));
  const strip = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff4dc', emissiveIntensity: .9 });
  [-1, 1].forEach(s => g.add(mesh(box(.07, .04, D - .8), strip, { pos: [x + s * 1.35, H - .06, z], cast: false })));
  for (let k = 0; k < 3; k++) g.add(mesh(new THREE.TorusGeometry(.24, .1, 8, 20), '#2a2b31', { pos: [x - W / 2 + .5, .16 + k * .2, z - D / 2 + .55], rot: [Math.PI / 2, 0, 0] }));
  g.add(mesh(rbox(.55, .7, .5, .04), '#d6343f', { pos: [x + W / 2 - .45, .4, z - D / 2 + .45] })); [0, 1, 2].forEach(k => g.add(mesh(box(.44, .02, .02), '#f4f4f6', { pos: [x + W / 2 - .45, .25 + k * .2, z - D / 2 + .71], cast: false })));
  glow(g, [x, 1.95, z + 1.1], { color: '#ffe9c4', max: 9, dist: 7, bulb: false, halo: .001, pool: false });
  [-1, 1].forEach(s => glow(g, [x + s * 1.98, 1.75, z + D / 2 + .2], { color: '#ffc979', real: false, dist: 4, halo: 1 }).bulb.scale.setScalar(.55));
  // driveway curving round to the road
  const dw = new THREE.CatmullRomCurve3([[GAR.x, 1.65], [GAR.x, 3.15], [5.2, 4.4], [3.4, 5.05], [1.4, 4.75], [-.3, 4.4]].map(([a, b]) => new THREE.Vector3(a, 0, b))), pos = [], idx = [];
  for (let i = 0; i <= 40; i++) { const p = dw.getPoint(i / 40), t = dw.getTangent(i / 40), w = 1.62 - .55 * Math.max(0, i / 40 - .3); pos.push(p.x - t.z * w, .06, p.z + t.x * w, p.x + t.z * w, .06, p.z - t.x * w); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dg.setIndex(idx); dg.computeVertexNormals();
  g.add(mesh(dg, mat('#e3d8d0', { side: THREE.DoubleSide }), { cast: false, receive: true }));
  return bake(g);
}
function makeBackyard() {
  const g = new THREE.Group(), WOOD = '#c79a6b', X0 = -3.4, X1 = 8.2, Z0 = -9.8, Z1 = -3.2;
  // white picket fence on three sides
  const run = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / .42), a = Math.atan2(bx - ax, bz - az); for (let i = 0; i <= n; i++) g.add(mesh(box(.16, .8, .06), '#fffaf2', { pos: [ax + (bx - ax) * i / n, .42, az + (bz - az) * i / n], rot: [0, a + Math.PI / 2, 0] })); [.28, .6].forEach(y => g.add(mesh(box(.05, .07, L), '#fffaf2', { pos: [(ax + bx) / 2, y, (az + bz) / 2], rot: [0, a, 0], cast: false }))); };
  run(X0, Z1, X0, Z0); run(X0, Z0, X1, Z0); run(X1, Z0, X1, Z1);
  // deck behind the house
  for (let k = 0; k < 9; k++) g.add(mesh(rbox(5.4, .14, .4, .03), k % 2 ? WOOD : '#bd8f60', { pos: [.1, .08, -2.05 - k * .43], receive: true }));
  g.add(mesh(rbox(1, 1.55, .08, .05), '#8a5a3c', { pos: [0, .85, -1.73] }));
  // hot tub
  tub = new THREE.Group(); tub.position.set(1.2, .12, -4.3); g.add(live(tub));
  tub.add(mesh(cyl(1.18, 1.1, .8, 32), '#a97648', { pos: [0, .4, 0] }), mesh(new THREE.TorusGeometry(1.12, .11, 10, 36), '#8a5c3c', { rot: [Math.PI / 2, 0, 0], pos: [0, .82, 0] }), mesh(cyl(1.05, 1.05, .04, 32), new THREE.MeshStandardMaterial({ color: '#6fd0e2', emissive: '#3fb4d0', emissiveIntensity: .25, roughness: .2 }), { pos: [0, .815, 0], cast: false }));
  for (let k = 0; k < 14; k++) { const a = k * 2.4, r = .3 + (k * 37 % 65) / 100; tub.add(mesh(sph(.06 + k % 3 * .02, 8, 6), '#ffffff', { pos: [Math.cos(a) * r, .845, Math.sin(a) * r], cast: false })); }
  { const s = new THREE.Object3D(); s.name = 'tubSeat'; s.position.set(0, -.18, 0); tub.add(s); }
  tubSteam = []; for (let k = 0; k < 4; k++) { const p = new THREE.Mesh(sph(.16, 8, 6), new THREE.MeshStandardMaterial({ color: '#fff', transparent: true, opacity: .3, depthWrite: false })); p.userData = { phase: k / 4, live: true }; tub.add(p); tubSteam.push(p); }
  bake(tub);
  // barbecue
  const b = new THREE.Group(); b.position.set(-1.8, .14, -4.6); b.rotation.y = 2.4; g.add(b);
  b.add(mesh(new THREE.SphereGeometry(.45, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#33343c', { pos: [0, .95, 0], mat: { side: THREE.DoubleSide } }), mesh(cyl(.43, .43, .03, 20), new THREE.MeshStandardMaterial({ color: '#6a3527', emissive: '#ff5a1f', emissiveIntensity: .5 }), { pos: [0, .95, 0] }));
  for (let k = 0; k < 3; k++) { const a = k * 2.09; b.add(mesh(cyl(.03, .03, .75, 6), '#55565f', { pos: [Math.cos(a) * .25, .36, Math.sin(a) * .25] })); }
  [['#a8532f', -.15, .1], ['#a8532f', .15, .05], ['#e8a23f', 0, -.18]].forEach(([c, x, z]) => b.add(mesh(cap(.05, .16), c, { pos: [x, 1, z], rot: [Math.PI / 2, 0, x * 3], cast: false })));
  grillSmoke = []; for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(sph(.12, 8, 6), new THREE.MeshStandardMaterial({ color: '#e8e6ea', transparent: true, opacity: .3, depthWrite: false })); p.userData = { phase: k / 3, live: true }; b.add(p); grillSmoke.push(p); }
  // table for two under the lights
  const tb = new THREE.Group(); tb.position.set(5.2, 0, -6.6); g.add(tb);
  tb.add(mesh(cyl(.75, .75, .08, 28), WOOD, { pos: [0, .8, 0] }), mesh(cyl(.07, .1, .8, 10), '#8a6242', { pos: [0, .4, 0] }), mesh(cyl(.09, .07, .22, 12), '#fff', { pos: [0, .95, 0] }), mesh(sph(.13, 10, 8), '#f28aa5', { pos: [0, 1.13, 0] }));
  [-1, 1].forEach(s => tb.add(mesh(rbox(.6, .08, .6, .03), '#f6a5b5', { pos: [s * 1.15, .46, 0] }), mesh(rbox(.08, .65, .6, .03), WOOD, { pos: [s * 1.42, .78, 0] }), mesh(cyl(.18, .2, .42, 10), WOOD, { pos: [s * 1.15, .22, 0] }), mesh(cyl(.16, .16, .02, 16), '#fff', { pos: [s * .42, .85, 0] })));
  // veggie bed and a kennel for the pup
  const v = new THREE.Group(); v.position.set(5.6, 0, -8.95); v.rotation.y = Math.PI / 2; g.add(v);
  v.add(mesh(rbox(1.3, .35, 1.9, .04), '#a9774c', { pos: [0, .17, 0] }), mesh(rbox(1.12, .1, 1.72, .03), '#6b4a35', { pos: [0, .33, 0], receive: true }));
  for (let i = 0; i < 6; i++) { const x = i % 2 ? .28 : -.28, z = -.55 + Math.floor(i / 2) * .55; v.add(mesh(new THREE.IcosahedronGeometry(.17, 1), '#7fb873', { pos: [x, .47, z] })); if (i % 3) v.add(mesh(sph(.075, 8, 6), i % 2 ? '#e4504d' : '#f39a2b', { pos: [x + .1, .52, z + .12], cast: false })); }
  const k = new THREE.Group(); k.position.set(-2.2, 0, -8.4); k.rotation.y = .7; g.add(k);
  k.add(mesh(rbox(1.2, .9, 1.2, .05), '#fff3df', { pos: [0, .45, 0] }), mesh(cyl(.3, .3, .06, 20), '#4b3a35', { pos: [0, .42, .6], rot: [Math.PI / 2, 0, 0], cast: false }), mesh(box(.6, .42, .06), '#4b3a35', { pos: [0, .21, .6], cast: false }));
  [-1, 1].forEach(s => k.add(mesh(rbox(.95, .09, 1.45, .03), '#d6546f', { pos: [s * .33, 1.13, 0], rot: [0, 0, -s * .72] })));
  k.add(mesh(cyl(.2, .24, .12, 16), '#6bb6e8', { pos: [1, .06, .5] }));
  // string lights over the lawn
  const P = [[-2.7, -5.9], [2.5, -9.4], [7.8, -7.6], [3.4, -5.4]]; P.slice(0, 3).forEach(([x, z]) => g.add(mesh(cyl(.05, .06, 2.7, 8), '#8a6242', { pos: [x, 1.35, z] })));
  g.add(mesh(cyl(.05, .06, 2.7, 8), '#8a6242', { pos: [P[3][0], 1.35, P[3][1]] }));
  for (let s = 0; s < 4; s++) { const A = P[s], B = P[(s + 1) % 4]; for (let q = 1; q < 10; q++) { const u = q / 10, l = partyBulb('#ffd98a', q); l.position.set(A[0] + (B[0] - A[0]) * u, 2.65 - Math.sin(u * Math.PI) * .45, A[1] + (B[1] - A[1]) * u); g.add(l); } }
  glow(g, [2.8, 2.5, -6.6], { color: '#ffcb80', max: 13, dist: 10, bulb: false, halo: .001 });
  return bake(g);
}
function buildHome() {
  carRun = null;
  const place = (o, act, F) => { o.position.set(F.x, 0, F.z); o.rotation.y = F.ry; world.add(tappable(o, act, null)); return o; };
  refs.garage = place(makeGarage(), 'drive', DRV); refs.yard = place(makeBackyard(), 'yard', HOME);
  car = tappable(makeAMG(), 'drive', null); world.add(car); parkCar();
  // out of the garage, down the road, a loop on the lawn, and home again
  const v = ([x, z]) => new THREE.Vector3(x, 0, z), L = (x, z) => v(local(DRV, x, z)), n = roadSamples.length, way = [];
  for (let i = n - 38; i > 38; i -= 12) way.push(roadSamples[i].clone().setY(0));
  const end = way.at(-1);
  drivePath = new THREE.CatmullRomCurve3([L(GAR.x, GAR.z), L(GAR.x, 1.6), L(5.4, 3.5), L(3, 4.9), ...way,
    ...[[-3, .9], [-5, 3], [-4.2, 5.4], [-1.4, 5.8], [1, 3.6], [3.2, 1.2]].map(([x, z]) => v([end.x + x, end.z + z])), ...way.slice(0, -2).reverse(), L(2.8, 5), L(GAR.x, PAD)], false, 'centripetal');
  drivePath.arcLengthDivisions = 800;
}
function parkCar() { const [x, z] = local(DRV, GAR.x, GAR.z); car.position.set(x, .06, z); car.rotation.set(0, DRV.ry, 0); }
const DRIVE = { go: 17, spin: 1.7, back: 2.2 };
function updateCar(t, dt, calm) {
  tub.visible && !calm && tubSteam.forEach(p => { const f = (t * .3 + p.userData.phase) % 1, a = p.userData.phase * 9; p.position.set(Math.cos(a) * .5 + Math.sin(f * 5 + a) * .12, .9 + f * 1.3, Math.sin(a) * .5); p.scale.setScalar(.6 + f * 1.5); p.material.opacity = .34 * (1 - f); });
  !calm && grillSmoke.forEach(p => { const f = (t * .35 + p.userData.phase) % 1; p.position.set(Math.sin(f * 6) * .1, 1.1 + f * 1.1, 0); p.scale.setScalar(.5 + f * 1.2); p.material.opacity = .3 * (1 - f); });
  const u = car.userData, on = !!carRun;
  u.head.emissiveIntensity += ((on ? 2.4 : .5) - u.head.emissiveIntensity) * .1; u.beam.material.opacity += ((on ? (tod === 'day' ? .12 : .5) : 0) - u.beam.material.opacity) * .1;
  u.riders.visible = on && outing?.kind === 'drive' && outing.phase === 'stay';
  if (!on) return;
  const s = t - carRun.start, was = car.position.clone(); let brake = false, dir = 1;
  if (s < DRIVE.go) {
    const x = s / DRIVE.go, k = x < .12 ? x * x / .24 : x > .88 ? .88 - .06 + (x - .88) - (x - .88) ** 2 / .24 : x - .06, f = Math.min(1, k / .88); // pull away and brake smoothly
    const p = drivePath.getPointAt(f), g = drivePath.getTangentAt(Math.min(.9995, f)), ry = Math.atan2(g.x, g.z), turn = Math.atan2(Math.sin(ry - car.rotation.y), Math.cos(ry - car.rotation.y));
    car.position.set(p.x, .06, p.z); car.rotation.y += turn * Math.min(1, dt * 12); car.rotation.z += (THREE.MathUtils.clamp(turn * .35, -.05, .05) - car.rotation.z) * .1; brake = x > .9; carRun.ry = car.rotation.y;
  } else if (s < DRIVE.go + DRIVE.spin) { // a cheeky donut on the driveway
    const k = ease((s - DRIVE.go) / DRIVE.spin), d = Math.atan2(Math.sin(DRV.ry - carRun.ry), Math.cos(DRV.ry - carRun.ry));
    car.rotation.y = carRun.ry + (d - Math.PI * 2) * k; car.rotation.z = Math.sin(k * Math.PI) * .05;
    if (t - (carRun.puff || 0) > .22) { carRun.puff = t; const [x, y] = screenOf(car, .3); window.FX?.hearts(x, y, 3, ['💨', '💨', '💕']); }
  } else {
    const k = Math.min(1, (s - DRIVE.go - DRIVE.spin) / DRIVE.back), e = ease(k), [x, z] = local(DRV, GAR.x, PAD + (GAR.z - PAD) * e); car.position.set(x, .06, z); car.rotation.set(0, DRV.ry, 0); brake = true; dir = -1;
    if (k >= 1) { carRun = null; parkCar(); }
  }
  u.tail.emissiveIntensity = !carRun ? .5 : brake ? 2.4 : 1; const roll = was.distanceTo(car.position) / .33 * dir; u.wheels.forEach(w => { w.rotation.x += roll; });
}

const OUT = {
  drive: { stay: DRIVE.go + DRIVE.spin + DRIVE.back + .3, scale: .4, face: .3, zoom: .4, view: () => [car.position.x, 1, car.position.z], at: () => [car.position.x, .1, car.position.z, car.rotation.y] },
  yard: { stay: 16, scale: .8, sit: true, face: 2.35, zoom: .38, view: () => insertY(local(HOME, 1.8, -5), 1), at: () => anchorOf(tub.getObjectByName('tubSeat'), HOME.ry + Math.PI) },
  beach: { stay: 15, scale: .8, sit: true, face: .1, zoom: .5, view: () => [boat.position.x * .8, 1, boat.position.z * .8], at: () => anchorOf(boat.getObjectByName('boatSeat'), boat.rotation.y) },
  wheel: { stay: 14, scale: .5, face: .62, zoom: .42, view: () => [WHEEL.x, 4, WHEEL.z], at: () => anchorOf(outing.seat, WHEEL.ry) },
  cinema: { stay: 24, scale: .9, sit: true, face: .55, zoom: .38, view: () => [...insertY(local(CINE, 0, 2.5), 2)], at: () => { const [x, z] = local(CINE, 0, 3.15); return [x, -.02, z, CINE.ry + Math.PI]; } },
  stall: { stay: 12, scale: 1, face: .5, zoom: .38, view: () => [...insertY(local(MARKET, 3.6, 2), 1.5)], at: () => { const [x, z] = local(MARKET, outing.stall * 2.2, 1.75); return [x, .08, z, MARKET.ry + Math.PI * .8]; } },
};
const insertY = ([x, z], y) => [x, y, z];
function anchorOf(o, ry) { o.updateWorldMatrix(true, false); const p = o.getWorldPosition(new THREE.Vector3()); return [p.x, p.y, p.z, ry]; }
function startOuting(kind, extra = {}) {
  const same = outing && outing.kind === kind && outing.phase !== 'back';
  if (same && kind !== 'stall') return;
  walking = null; sitDown(false); avatars.visible = true; const p = avatars.position;
  outing = { kind, phase: 'go', start: clock.elapsedTime, from: [p.x, p.y, p.z], ...extra };
  if (kind === 'wheel') outing.seat = cabins.reduce((m, c, i) => { const y = k => Math.sin(k / 8 * Math.PI * 2 + wheelRotor.rotation.z); return y(i) < y(cabins.indexOf(m)) ? c : m; }).getObjectByName('seat');
  avatars.userData.base = OUT[kind].scale;
  outing.dur = Math.min(2.6, .7 + Math.hypot(p.x - OUT[kind].view()[0], p.z - OUT[kind].view()[2]) * .11);
}
const sitDown = on => { for (const p of [avatars.userData.him, avatars.userData.her]) p.userData.legs.forEach(l => l.rotation.x = on ? -1.4 : 0); };
function endOuting() { // stop at once, e.g. when another place is tapped
  if (!outing) return; outing = null; avatars.visible = true; sitDown(false); avatars.userData.base = 1; if (!flight) { setAvatarT(curT); avatars.rotation.set(0, 0, 0); facing(avatars, curT, -1); avatars.rotation.y += Math.PI * .15; } cam.tr = fitDistance(); cam.goal.copy(cam.home);
}
function updateOuting(dt, t, calm) {
  if (!outing) return;
  const o = outing, d = OUT[o.kind];
  if (o.phase !== 'back') { cam.goal.set(...d.view()); if (!o.zoomed) { o.wasTt = cam.tt; cam.tr = fitDistance() * d.zoom; cam.tt = d.face + Math.round((cam.tt - d.face) / (Math.PI * 2)) * Math.PI * 2; cam.tp = 1.12; cam.idle = -6; o.zoomed = true; } }
  if (o.phase === 'stay') {
    const [x, y, z, ry] = d.at(); avatars.position.set(x, y, z); avatars.rotation.y = ry;
    if (t - o.start > d.stay) { o.phase = 'back'; o.start = t; sitDown(false); avatars.visible = true; if (o.kind === 'yard') cam.tt = o.wasTt; o.from = [x, y, z]; avatars.userData.base = 1; cam.goal.copy(cam.home); cam.tr = fitDistance(); }
    return;
  }
  const k = calm ? 1 : Math.min(1, (t - o.start) / o.dur), e = ease(k), rp = curve.getPointAt(curT), b = o.phase === 'go' ? d.at() : [rp.x, .05, rp.z, 0];
  avatars.position.set(o.from[0] + (b[0] - o.from[0]) * e, o.from[1] + (b[1] - o.from[1]) * e + Math.abs(Math.sin(k * Math.PI * Math.round(o.dur * 2.4))) * .5, o.from[2] + (b[2] - o.from[2]) * e);
  avatars.rotation.y = Math.atan2(b[0] - o.from[0], b[2] - o.from[2]);
  if (k < 1) return;
  if (o.phase === 'back') { endOuting(); return; }
  o.phase = 'stay'; o.start = t; if (d.sit) sitDown(true);
  if (o.kind === 'drive') { avatars.visible = false; carRun = { start: t }; }
  const say = { drive: 'vroom vroom! 🏎️', yard: 'ahhh, so warm 🛁', beach: 'row row row! 🚣', wheel: 'to the top! 🎡', cinema: 'movie night! 🍿' }[o.kind] || STALLS[o.stall].say;
  bubble(say, avatars, 3 * d.scale); const [x, y] = screenOf(avatars, 2 * d.scale); window.FX?.hearts(x, y, 9, { drive: ['💨', '🏁', '💕'], yard: ['🫧', '💙', '♨️'], beach: ['🌊', '💙', '🐚'], wheel: ['💕', '✨', '🎡'], cinema: ['🍿', '🎬', '💕'] }[o.kind] || STALLS[o.stall].bits);
}
function updateAreas(dt, t, calm) {
  if (!boat) return;
  const riding = outing?.kind === 'wheel' && outing.phase === 'stay', boarding = outing?.kind === 'wheel' && outing.phase === 'go';
  wheelSpeed += ((boarding ? 0 : riding ? Math.PI * 2 / 13.4 : .12) - wheelSpeed) * Math.min(1, dt * 4);
  if (!calm || riding) wheelRotor.rotation.z += wheelSpeed * dt;
  cabins.forEach((c, i) => { c.rotation.z = -wheelRotor.rotation.z + (calm ? 0 : Math.sin(t * 1.4 + i) * .05); });
  const rowing = outing?.kind === 'beach' && outing.phase === 'stay';
  placeBoat(rowing ? Math.min(1, (t - outing.start) / OUT.beach.stay) : 0, calm ? 0 : t);
  oars.forEach((o, i) => { const sd = i ? 1 : -1; o.rotation.set(0, rowing ? Math.sin(t * 3.4) * .5 * sd : 0, sd * (rowing ? -.28 + Math.cos(t * 3.4) * .16 : .12)); });
  updateReel(dt, t); updateOuting(dt, t, calm); updateCar(t, dt, calm);
  if (calm) return;
  fallTex.offset.y = t * .55 % 1; seaMat.opacity = .9 + Math.sin(t * 1.2) * .04;
  beachBall.rotation.y = t * .3;
  steam.forEach(p => { const f = (t * .45 + p.userData.phase) % 1; p.position.set(p.userData.x + Math.sin(f * 5 + p.userData.phase * 9) * .1, 1.4 + f * 1, .1); p.scale.setScalar(.5 + f * 1.3); p.material.opacity = .45 * (1 - f); });
}

// =====================================================================
//  More islands: Memory Lane (a garden gallery) and Travel (a globe),
//  reached by riding the hot-air balloon.
// =====================================================================
const ZERO = new THREE.Vector3();
const ISLANDS = {
  home:   { c: new THREE.Vector3(0, 0, 0), r: R, name: '🏡 Home island' },
  memory: { c: new THREE.Vector3(-46, 5, -52), r: 10, name: '🖼️ Memory Lane' },
  travel: { c: new THREE.Vector3(48, -3, -54), r: 10, name: '🌍 Travel island' },
};
let balloonFire = null, balloonEnv = null, building = 'home', island = 'home', flight = null, flyMenu = null, flyBtn = null;
const dock = new THREE.Vector3(4.5, 12, -13);
let paintingMats = [], archBulbs = [], archGlowMats = [], globeMat = null, galleryFrames, globeSpin, globePins, noPlacesSign, travelPlane, fountainWater, globeBoost = 0, fountainBoost = 0, signposts;
const dockFor = k => ISLANDS[k].c.clone().add(k === 'home' ? new THREE.Vector3(4.5, 12, -13) : new THREE.Vector3(-5.5, 9, -2.5));
const spawnFor = k => ISLANDS[k].c.clone().add(k === 'memory' ? new THREE.Vector3(0, .05, 6.4) : new THREE.Vector3(2.2, .05, 6));

function aimSun() {
  const c = TOD[tod], o = ISLANDS[island].c;
  lights.sun.position.set(o.x + c.sunPos[0], o.y + c.sunPos[1], o.z + c.sunPos[2]);
  lights.sun.target.position.copy(o); lights.sun.target.updateMatrixWorld();
}
function makeIslandBase(r, seed = 1) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(r, r * .97, 1.2, 56, 2), '#a8db94', { receive: true, cast: false, pos: [0, -.6, 0] }));
  g.add(mesh(new THREE.TorusGeometry(r * .985, .3, 10, 56), '#93c683', { rot: [Math.PI / 2, 0, 0], pos: [0, -.12, 0], receive: true, cast: false }));
  const under = new THREE.ConeGeometry(r * .97, 7, 12, 3), p = under.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); if (y > 3.4) continue;
    const j = Math.sin((i + seed * 31) * 12.9898) * 43758.5453, n = (j - Math.floor(j)) - .5;
    p.setX(i, p.getX(i) * (1 + n * .16)); p.setZ(i, p.getZ(i) * (1 + n * .16)); p.setY(i, y + n * .5);
  }
  under.computeVertexNormals();
  g.add(mesh(under, '#b98a68', { rot: [Math.PI, 0, 0], pos: [0, -4.7, 0], mat: { flatShading: true }, cast: false }));
  g.add(mesh(new THREE.ConeGeometry(r * .7, 3, 10, 1), '#9b6f54', { rot: [Math.PI, seed, 0], pos: [0, -7.8, 0], mat: { flatShading: true }, cast: false }));
  const cols = ['#f6a5b5', '#ffffff', '#f9d48a', '#c3a6f0'];
  for (let i = 0; i < 40; i++) {
    const a = i * 2.39996 + seed, rr = 4.2 + Math.sqrt((i + .5) / 40) * (r - 5.2), x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (i % 3 === 0) { g.add(mesh(cyl(.02, .02, .3, 4), '#5f8f5f', { pos: [x, .15, z], cast: false })); g.add(mesh(sph(.11, 8, 6), cols[i % 4], { pos: [x, .32, z], cast: false })); }
    else g.add(mesh(new THREE.ConeGeometry(.09, .32, 4), '#7fb873', { pos: [x, .14, z], rot: [0, i, .2], cast: false }));
  }
  return g;
}
function textTexture(text, { w = 512, h = 128, bg = '#d6546f', fg = '#fff', font = '600 64px Fraunces, Georgia, serif', radius = 40 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.roundRect ? x.roundRect(0, 0, w, h, radius) : x.rect(0, 0, w, h); x.fill();
  x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function coverTexture(url, aspect, matRef) {
  new THREE.TextureLoader().load(url, t => {
    t.colorSpace = THREE.SRGBColorSpace;
    const a = t.image.width / t.image.height;
    if (a > aspect) { t.repeat.set(aspect / a, 1); t.offset.set((1 - aspect / a) / 2, 0); } else { t.repeat.set(1, a / aspect); t.offset.set(0, (1 - a / aspect) / 2); }
    matRef.map = t; if (matRef.userData.glowy) matRef.emissiveMap = t; matRef.color.set('#ffffff'); matRef.needsUpdate = true;
  });
}

// ---------- Memory Lane ----------
function buildMemoryLane() {
  const g = new THREE.Group(); g.position.copy(ISLANDS.memory.c);
  g.add(bake(makeIslandBase(ISLANDS.memory.r, 3)));
  // stone path ring and the way in
  const ring = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.6, 64), mat('#efe2cf')); ring.rotation.x = -Math.PI / 2; ring.position.y = .04; ring.receiveShadow = true; g.add(ring);
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 4.4), mat('#efe2cf')); lane.rotation.x = -Math.PI / 2; lane.position.set(0, .045, 7.6); lane.receiveShadow = true; g.add(lane);
  // fountain in the middle
  const f = tappable(new THREE.Group(), 'fountain', null);
  f.add(mesh(cyl(1.9, 2.1, .6, 32), '#e9dfd2', { pos: [0, .3, 0] }));
  fountainWater = new THREE.Mesh(cyl(1.7, 1.7, .08, 32), new THREE.MeshStandardMaterial({ color: '#8cc8e8', roughness: .15, transparent: true, opacity: .9 }));
  fountainWater.position.y = .58; f.add(fountainWater);
  f.add(mesh(cyl(.25, .35, 1.6, 16), '#e9dfd2', { pos: [0, 1.2, 0] }), mesh(cyl(.8, .55, .25, 24), '#e9dfd2', { pos: [0, 1.95, 0] }));
  const hs = new THREE.Shape(); hs.moveTo(0, -.25); hs.bezierCurveTo(-.5, .1, -.25, .45, 0, .2); hs.bezierCurveTo(.25, .45, .5, .1, 0, -.25);
  f.add(mesh(new THREE.ExtrudeGeometry(hs, { depth: .12, bevelEnabled: true, bevelThickness: .04, bevelSize: .04, bevelSegments: 2 }), '#f6a5b5', { pos: [0, 2.35, -.06], scale: 1.3 }));
  for (let i = 0; i < 10; i++) { const d = mesh(sph(.07, 8, 6), '#bfe6fb', { cast: false }); d.userData.drop = i; f.add(d); }
  g.add(f);
  // entrance arch with the name
  const arch = tappable(new THREE.Group(), 'memories', null);
  [-1.3, 1.3].forEach(x => arch.add(mesh(cyl(.13, .15, 3.2, 12), '#fff6ea', { pos: [x, 1.6, 0] })));
  arch.add(mesh(new THREE.TorusGeometry(1.3, .12, 10, 32, Math.PI), '#fff6ea', { pos: [0, 3.2, 0] }));
  const signTex = textTexture('Memory Lane');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .6), new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, roughness: .6, side: THREE.DoubleSide }));
  archGlowMats.push(sign.material);
  sign.position.set(0, 3.55, .14); arch.add(sign);
  for (let k = 0; k <= 10; k++) {
    const a = k / 10 * Math.PI, col = ['#f6a5b5', '#fff', '#f9d48a', '#c3a6f0'][k % 4];
    const b = mesh(sph(.12, 8, 6), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0 }), { pos: [Math.cos(a) * 1.3, 3.2 + Math.sin(a) * 1.3, .12], cast: false });
    b.userData.twinkle = k; archBulbs.push(b); arch.add(b);
  }
  [-1.3, 1.3].forEach(x => { const l = glow(arch, [x, 2.55, .32], { color: '#ffc979', max: 3.5, dist: 5, halo: 1.2 }); l.bulb.scale.setScalar(.6); });
  glow(arch, [0, 3.55, .9], { color: '#ffd6e2', max: 4, dist: 6, bulb: false, halo: .01, pool: false });
  arch.position.set(0, 0, 8.4); g.add(arch);
  // lamp posts with string lights, benches, flower beds
  const lampsPos = [[-6.6, 3.8], [6.6, 3.8], [-7.2, -3], [7.2, -3]];
  lampsPos.forEach(([x, z]) => {
    const l = new THREE.Group(); l.position.set(x, 0, z);
    l.add(mesh(cyl(.07, .1, 2.6, 8), '#5b5566', { pos: [0, 1.3, 0] }));
    glow(l, [0, 2.7, 0], { max: 7, dist: 8 });
    g.add(l);
  });
  [[-3.2, 3.2, .8], [3.2, 3.2, -.8]].forEach(([x, z, ry]) => {
    const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = ry;
    b.add(mesh(rbox(1.4, .1, .45, .04), '#b07a52', { pos: [0, .45, 0] }), mesh(rbox(1.4, .35, .07, .03), '#b07a52', { pos: [0, .72, -.2] }));
    [[-.6, .15], [.6, .15], [-.6, -.15], [.6, -.15]].forEach(([a, c]) => b.add(mesh(box(.07, .45, .07), '#6b4a3a', { pos: [a, .22, c] })));
    g.add(b);
  });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * .5 + (i - 1.5) * .5, x = Math.cos(a) * 3.1, z = Math.sin(a) * 3.1 - 6.6;
    void x; void z;
  }
  glow(g, [0, 1.6, 0], { color: '#ff6fa8', max: 6, dist: 9, bulb: false, halo: 4 });
  galleryFrames = new THREE.Group(); g.add(galleryFrames);
  return g;
}
function makeEasel(a, coverUrl) {
  const e = new THREE.Group(), W = '#8a5c3c';
  e.add(mesh(cyl(.05, .05, 2.6, 6), W, { pos: [-.55, 1.25, .12], rot: [-.12, 0, .12] }));
  e.add(mesh(cyl(.05, .05, 2.6, 6), W, { pos: [.55, 1.25, .12], rot: [-.12, 0, -.12] }));
  e.add(mesh(cyl(.04, .04, 2.4, 6), W, { pos: [0, 1.15, -.35], rot: [.32, 0, 0] }));
  const frame = new THREE.Group(); frame.position.set(0, 1.95, .2); frame.rotation.x = -.1;
  frame.add(mesh(rbox(1.9, 1.5, .12, .05), '#d9a95b', { mat: { roughness: .45, metalness: .25 } }));
  const photoMat = new THREE.MeshStandardMaterial({ color: '#f3c8d2', roughness: .6 });
  photoMat.userData.glowy = true; paintingMats.push(photoMat);
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.22), photoMat); photo.position.z = .07; frame.add(photo);
  const url = coverUrl(a); if (url) coverTexture(url, 1.62 / 1.22, photoMat);
  // little brass picture lamp over the frame
  frame.add(mesh(cyl(.025, .025, .34, 6), '#c9a24a', { pos: [0, .86, .1], rot: [.9, 0, 0], cast: false }));
  frame.add(mesh(cyl(.07, .1, .5, 12), '#c9a24a', { pos: [0, .98, .3], rot: [0, 0, Math.PI / 2], mat: { metalness: .5, roughness: .35 }, cast: false }));
  const pl = glow(frame, [0, .93, .34], { color: '#ffe3a8', real: false, pool: false, halo: .9 }); pl.bulb.scale.set(2.2, .35, .5);
  e.add(frame);
  e.add(mesh(box(1.3, .08, .2), W, { pos: [0, 1.15, .28] }));
  return e;
}
function fillGallery(albums, coverUrl) {
  if (!galleryFrames) return;
  const old = new Set(); galleryFrames.traverse(o => { old.add(o); o.geometry?.dispose?.(); }); galleryFrames.clear();
  for (let i = glows.length - 1; i >= 0; i--) if (old.has(glows[i].halo)) glows.splice(i, 1);
  building = 'memory'; // paintingMats were reset in setAlbums
  tappables = tappables.filter(o => !(o.userData.island === 'memory' && o.userData.act === 'album'));
  const list = albums.slice(0, 10), n = list.length;
  list.forEach((a, i) => {
    const ang = n === 1 ? Math.PI * 1.5 : Math.PI + .3 + (i / (n - 1)) * (Math.PI - .6), r = 6.8;
    const e = makeEasel(a, coverUrl);
    e.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
    e.rotation.y = Math.atan2(-e.position.x, -e.position.z);
    tappable(e, 'album', a.title.length > 22 ? a.title.slice(0, 21) + '…' : a.title, { id: a.id, labelH: 3.2, small: true });
    galleryFrames.add(e);
  });
  if (!n) {
    const e = makeEasel({}, () => null); e.position.set(0, 0, -6.8);
    tappable(e, 'newAlbum', '+ Add our first album', { labelH: 3.2, small: true });
    galleryFrames.add(e);
  }
  building = 'home'; if (lights.sun) applyGlows();
}

// ---------- Travel island ----------
function latLngTo(lat, lng, r) {
  const phi = (lng + 180) / 360 * Math.PI * 2, th = (90 - lat) / 180 * Math.PI;
  return new THREE.Vector3(-Math.cos(phi) * Math.sin(th) * r, Math.cos(th) * r, Math.sin(phi) * Math.sin(th) * r);
}
function globeTexture() {
  const W = 2048, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#a9def7'); g.addColorStop(.5, '#7cc8ee'); g.addColorStop(1, '#a9def7');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,.28)'; x.lineWidth = 2;
  for (let i = 1; i < 12; i++) { x.beginPath(); x.moveTo(i * W / 12, 0); x.lineTo(i * W / 12, H); x.stroke(); }
  for (let j = 1; j < 6; j++) { x.beginPath(); x.moveTo(0, j * H / 6); x.lineTo(W, j * H / 6); x.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const img = new Image();
  img.onload = () => {
    const m = document.createElement('canvas'); m.width = W; m.height = H; const mx = m.getContext('2d');
    mx.drawImage(img, 0, 0, W, H);
    mx.globalCompositeOperation = 'source-in';
    const lg = mx.createLinearGradient(0, 0, 0, H); lg.addColorStop(0, '#f4f8f7'); lg.addColorStop(.18, '#b9dfa2'); lg.addColorStop(.5, '#a8d68f'); lg.addColorStop(.82, '#b9dfa2'); lg.addColorStop(1, '#f4f8f7');
    mx.fillStyle = lg; mx.fillRect(0, 0, W, H);
    x.shadowColor = 'rgba(40,80,60,.35)'; x.shadowBlur = 6; x.drawImage(m, 0, 0); t.needsUpdate = true;
  };
  img.src = '/vendor/land-mask.png';
  return t;
}
function makePalm(h = 3) {
  const p = new THREE.Group();
  for (let i = 0; i < 6; i++) p.add(mesh(cyl(.13 - i * .01, .15 - i * .01, h / 6 + .02, 8), i % 2 ? '#a9784f' : '#946543', { pos: [Math.sin(i * .3) * .08 * i, h / 12 + i * h / 6, 0] }));
  for (let k = 0; k < 6; k++) {
    const leaf = mesh(sph(.9, 10, 6), '#6fbf73', { scale: [1, .12, .32], mat: { flatShading: true } });
    const holder = new THREE.Group(); holder.position.set(.4, h, 0); holder.rotation.y = k / 6 * Math.PI * 2;
    leaf.position.set(.75, -.18, 0); leaf.rotation.z = -.35; holder.add(leaf); p.add(holder);
  }
  [[.5, .1], [.3, -.15], [.35, .2]].forEach(([dx, dz]) => p.add(mesh(sph(.13, 10, 8), '#7a5233', { pos: [dx, h - .15, dz] })));
  return p;
}
function buildTravel() {
  const g = new THREE.Group(); g.position.copy(ISLANDS.travel.c);
  g.add(bake(makeIslandBase(ISLANDS.travel.r, 7)));
  // sandy beach corner
  const sand = new THREE.Mesh(new THREE.CircleGeometry(4, 40), mat('#f3e0b5')); sand.rotation.x = -Math.PI / 2; sand.position.set(-4.6, .04, 3.8); sand.receiveShadow = true; g.add(sand);
  const p1 = makePalm(3.4); p1.position.set(-5.6, 0, 3.2); p1.rotation.y = .4; g.add(p1);
  const p2 = makePalm(2.6); p2.position.set(-3.6, 0, 5.4); p2.rotation.y = 2; g.add(p2);
  // pedestal + globe
  const ped = new THREE.Group();
  ped.add(mesh(cyl(1.5, 1.8, .4, 32), '#c58a52', { pos: [0, .2, 0] }), mesh(cyl(.35, .6, 1.4, 20), '#b07a52', { pos: [0, 1.1, 0] }));
  ped.add(mesh(new THREE.TorusGeometry(3.35, .08, 8, 64, Math.PI * 1.2), '#d9a95b', { pos: [0, 4.6, 0], rot: [0, Math.PI / 2, -.4 - Math.PI * .1], mat: { metalness: .5, roughness: .35 } }));
  g.add(ped);
  const tilt = new THREE.Group(); tilt.position.set(0, 4.6, 0); tilt.rotation.z = .41; g.add(tilt);
  globeSpin = tappable(new THREE.Group(), 'globe', null);
  const gt = globeTexture(); globeMat = new THREE.MeshStandardMaterial({ map: gt, emissiveMap: gt, roughness: .55 });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(3.1, 64, 48), globeMat);
  globe.castShadow = true; globeSpin.add(globe);
  globePins = new THREE.Group(); globeSpin.add(globePins);
  globeSpin.rotation.y = -2.2; // start with Asia facing you
  tilt.add(globeSpin);
  // a little plane looping around the globe
  travelPlane = new THREE.Group();
  const pl = new THREE.Group(); pl.position.set(4.3, 0, 0);
  pl.add(mesh(cap(.12, .5), '#ffffff', { rot: [Math.PI / 2, 0, 0] }), mesh(box(.9, .04, .22), '#d6546f', { pos: [0, 0, 0] }), mesh(box(.32, .04, .12), '#d6546f', { pos: [0, 0, -.34] }), mesh(box(.04, .2, .12), '#d6546f', { pos: [0, .1, -.34] }));
  pl.rotation.y = Math.PI; travelPlane.add(pl); travelPlane.position.set(0, 4.6, 0); travelPlane.rotation.z = .25; g.add(travelPlane);
  [[-2.2, 6.6], [-7.4, 1.4], [6.4, 4.6]].forEach(([x, z]) => { const t = tikiTorch(); t.position.set(x, 0, z); g.add(t); });
  // suitcases
  const cases = new THREE.Group(); cases.position.set(4.6, 0, 3.6); cases.rotation.y = -.5;
  cases.add(mesh(rbox(1.2, .8, .45, .08), '#d6546f', { pos: [0, .4, 0] }), mesh(rbox(.9, .6, .4, .07), '#8fd3f4', { pos: [.05, 1.1, 0] }), mesh(rbox(.6, .45, .35, .06), '#f9d48a', { pos: [0, 1.62, 0] }));
  cases.add(mesh(new THREE.TorusGeometry(.14, .03, 6, 12, Math.PI), '#3a2a30', { pos: [0, 1.85, 0] }));
  g.add(cases);
  // signpost
  signposts = new THREE.Group(); signposts.position.set(5.6, 0, -1.4); signposts.rotation.y = -.35; g.add(signposts);
  // "no places yet" hint
  noPlacesSign = new THREE.Group(); noPlacesSign.position.set(0, 0, 2.4);
  building = 'travel'; tappable(noPlacesSign, 'noPlaces', '📍 Add a place to an album to pin it here', { labelH: 1.2, small: true }); building = 'home';
  noPlacesSign.add(mesh(cyl(.05, .05, .9, 6), '#8a5c3c', { pos: [0, .45, 0] }), mesh(rbox(.7, .45, .06, .03), '#fff6ea', { pos: [0, .95, 0] }));
  g.add(noPlacesSign);
  return g;
}
function makeSignpost(names) {
  signposts.traverse(o => o.geometry?.dispose?.()); signposts.clear();
  signposts.add(mesh(cyl(.08, .1, 3.2, 8), '#8a5c3c', { pos: [0, 1.6, 0] }));
  names.slice(0, 3).forEach((n, i) => {
    const short = n.split(',')[0];
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.7, .42), new THREE.MeshStandardMaterial({
      map: textTexture(short, { w: 512, h: 128, bg: ['#f6a5b5', '#8fd3f4', '#f9d48a'][i], fg: '#2c2226', font: '700 56px Inter, system-ui, sans-serif', radius: 24 }), side: THREE.DoubleSide }));
    b.position.set(i % 2 ? -.7 : .7, 2.8 - i * .55, .05); b.rotation.y = i % 2 ? .25 : -.15; signposts.add(b);
  });
}
function fillGlobe(albums) {
  if (!globePins) return;
  globePins.traverse(o => o.geometry?.dispose?.()); globePins.clear();
  tappables = tappables.filter(o => !(o.userData.island === 'travel' && o.userData.act === 'album'));
  const placed = albums.filter(a => a.lat != null && a.lng != null);
  const cols = ['#d6546f', '#ff9e6b', '#8a7bd1', '#4fae6d', '#3b8fd6'];
  placed.forEach((a, i) => {
    const pin = new THREE.Group(), n = latLngTo(a.lat, a.lng, 1).normalize();
    pin.position.copy(n.clone().multiplyScalar(3.1));
    pin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    pin.add(mesh(cyl(.025, .025, .5, 6), '#6b4a3a', { pos: [0, .25, 0] }));
    pin.add(mesh(sph(.14, 14, 10), cols[i % cols.length], { pos: [0, .55, 0], mat: { roughness: .3 } }));
    building = 'travel'; tappable(pin, 'album', `${(a.place || '').split(',')[0]} · ${a.title}`.slice(0, 40), { id: a.id, labelH: .9, small: true, globePin: true }); building = 'home';
    globePins.add(pin);
  });
  if (noPlacesSign) noPlacesSign.visible = !placed.length;
  if (noPlacesSign) noPlacesSign.userData.island = placed.length ? 'hidden' : 'travel';
  const names = [...new Set(placed.map(a => a.place))];
  makeSignpost(names.length ? names : ['Singapore', 'Tokyo, Japan', 'Paris, France']);
}
const _n = new THREE.Vector3(), _c = new THREE.Vector3();
function pinFacing(pin) {
  pin.getWorldPosition(_v); globeSpin.getWorldPosition(_c);
  _n.copy(_v).sub(_c).normalize();
  return _n.dot(_c.copy(camera.position).sub(_v).normalize()) > .15;
}

function buildIslands() {
  scene.add(lights.sun.target);
  flyBtn?.remove();
  flyBtn = document.createElement('button'); flyBtn.type = 'button'; flyBtn.className = 'w3-flybtn'; flyBtn.textContent = '🎈 Take a ride';
  flyBtn.addEventListener('pointerdown', e => e.stopPropagation());
  flyBtn.onclick = e => { e.stopPropagation(); if (flyMenu) { flyMenu.remove(); flyMenu = null; } else if (!flight) showFlyMenu(); };
  container.append(flyBtn);
  building = 'memory'; world.add(buildMemoryLane());
  building = 'travel'; world.add(buildTravel());
  building = 'home';
}

// ---------- the balloon ride ----------
function showFlyMenu() {
  flyMenu?.remove();
  flyMenu = document.createElement('div'); flyMenu.className = 'w3-fly';
  const h = document.createElement('p'); h.className = 'w3-fly-title'; h.textContent = 'Where to? 🎈'; flyMenu.append(h);
  for (const k of Object.keys(ISLANDS)) {
    if (k === island) continue;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'w3-fly-btn'; b.textContent = ISLANDS[k].name;
    b.onclick = e => { e.stopPropagation(); flyMenu.remove(); flyMenu = null; startFlight(k); };
    flyMenu.append(b);
  }
  const c = document.createElement('button'); c.type = 'button'; c.className = 'w3-fly-cancel'; c.textContent = 'Not now';
  c.onclick = e => { e.stopPropagation(); flyMenu.remove(); flyMenu = null; };
  flyMenu.append(c);
  flyMenu.addEventListener('pointerdown', e => e.stopPropagation());
  container.append(flyMenu);
}
function startFlight(dest) {
  if (flight || dest === island) return;
  endOuting();
  walking = null;
  balloon.add(avatars); avatars.position.set(0, -2.5, 0); avatars.rotation.set(0, 0, 0);
  avatars.userData.base = .3; avatars.scale.setScalar(.3);
  const from = balloon.position.clone(), to = dockFor(dest);
  const mid = from.clone().lerp(to, .5); mid.y = Math.max(from.y, to.y) + 10;
  flight = { from, mid, to, dest, start: clock.elapsedTime, dur: reduced() ? .01 : 4.6 };
  cam.idle = 0; cam.tr = Math.max(cam.tr, 26);
}
function land() {
  const dest = flight.dest; flight = null; island = dest; dock.copy(dockFor(dest));
  world.add(avatars); avatars.userData.base = 1; avatars.scale.setScalar(1);
  if (dest === 'home') { setAvatarT(STOPS.rest); facing(avatars, curT, -1); avatars.rotation.y += Math.PI * .15; }
  else { avatars.position.copy(spawnFor(dest)); avatars.rotation.set(0, 0, 0); }
  hopAt = clock.elapsedTime;
  if (flyBtn) flyBtn.textContent = dest === 'home' ? '🎈 Take a ride' : '🎈 Fly somewhere';
  aimSun(); applyGlows(); fit(); cam.goal.copy(cam.home);
  const [x, y] = screenOf(avatars, 2.4); window.FX?.hearts(x, y, 10, ['💕', '✨', '🎈']);
}
function updateIslands(dt, t, calm) {
  if (flight) {
    const k = Math.min(1, (t - flight.start) / flight.dur), e = ease(k), u = 1 - e;
    balloon.position.set(
      u * u * flight.from.x + 2 * u * e * flight.mid.x + e * e * flight.to.x,
      u * u * flight.from.y + 2 * u * e * flight.mid.y + e * e * flight.to.y,
      u * u * flight.from.z + 2 * u * e * flight.mid.z + e * e * flight.to.z);
    balloon.rotation.y += dt * .4;
    cam.goal.set(balloon.position.x, balloon.position.y - 6, balloon.position.z);
    if (k >= 1) land();
  }
  if (calm) return;
  if (globeSpin) globeSpin.rotation.y += dt * (t < globeBoost ? 1.6 : (hovered?.userData.globePin ? 0 : .07));
  if (travelPlane) travelPlane.rotation.y += dt * .5;
  if (fountainWater) {
    fountainWater.position.y = .58 + Math.sin(t * 2) * .015;
    const f = fountainWater.parent, boost = t < fountainBoost ? 1.6 : 1;
    f.children.forEach(d => {
      if (d.userData.drop === undefined) return;
      const ph = (t * .9 * boost + d.userData.drop / 10) % 1, a = d.userData.drop / 10 * Math.PI * 2;
      d.position.set(Math.cos(a) * (.2 + ph * 1.2 * boost), 2.1 + Math.sin(ph * Math.PI) * .9 * boost - ph * 1.2, Math.sin(a) * (.2 + ph * 1.2 * boost));
    });
  }
}

// ---------- night lights (each island lights up after dark) ----------
const glows = [];
let haloTex = null;
function haloTexture() {
  if (haloTex) return haloTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(.6, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  haloTex = new THREE.CanvasTexture(cv); return haloTex;
}
function glow(parent, pos, { color = '#ffd98a', max = 8, dist = 8, flicker = 0, bulb = true, halo = 1.5, pool = true, everywhere = false, real = true } = {}) {
  const light = new THREE.PointLight(color, 0, dist, 1.6); light.position.set(...pos); if (real) parent.add(light);
  let b = null;
  if (bulb) { b = mesh(sph(.18, 14, 10), new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: color, emissiveIntensity: .3 }), { pos, cast: false }); parent.add(b); }
  const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  h.position.set(...pos); h.scale.setScalar(halo); h.renderOrder = 2; parent.add(h);
  let p = null;
  if (pool) {
    p = new THREE.Mesh(new THREE.CircleGeometry(dist * .45, 32), new THREE.MeshBasicMaterial({ map: haloTexture(), color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    p.rotation.x = -Math.PI / 2; p.position.set(pos[0], .06, pos[2]); parent.add(p);
  }
  const g = { light, bulb: b, halo: h, haloSize: halo, pool: p, max, flicker, island: everywhere ? '*' : building, seed: glows.length * 1.7 };
  glows.push(g); return g;
}
function streetLamp() {
  const l = new THREE.Group();
  l.add(mesh(cyl(.08, .11, 2.8, 10), '#5b5566', { pos: [0, 1.4, 0] }), mesh(cyl(.22, .27, .12, 12), '#5b5566', { pos: [0, .06, 0] }));
  l.add(mesh(new THREE.ConeGeometry(.32, .28, 6), '#4a4555', { pos: [0, 3.12, 0] }));
  glow(l, [0, 2.88, 0]);
  return l;
}
function gardenLantern() {
  const g = new THREE.Group();
  g.add(mesh(cyl(.05, .06, 1.1, 8), '#4a4555', { pos: [0, .55, 0] }));
  g.add(mesh(rbox(.42, .08, .42, .03), '#4a4555', { pos: [0, 1.62, 0] }), mesh(rbox(.36, .06, .36, .02), '#4a4555', { pos: [0, 1.12, 0] }));
  g.add(new THREE.Mesh(box(.3, .42, .3), new THREE.MeshStandardMaterial({ color: '#fff1d0', transparent: true, opacity: .45, roughness: .2 })));
  g.children[3].position.y = 1.37;
  const k = glow(g, [0, 1.37, 0], { color: '#ffb35c', max: 6, dist: 6.5, flicker: .25 }); k.bulb.scale.setScalar(.8);
  return g;
}
function tikiTorch() {
  const t = new THREE.Group();
  t.add(mesh(cyl(.07, .09, 2, 8), '#8a5c3c', { pos: [0, 1, 0] }), mesh(cyl(.17, .12, .35, 10), '#6b4a3a', { pos: [0, 2.12, 0] }));
  const flame = mesh(new THREE.ConeGeometry(.13, .42, 10), new THREE.MeshStandardMaterial({ color: '#ffd36b', emissive: '#ff8a2a', emissiveIntensity: 1.6 }), { pos: [0, 2.5, 0], cast: false });
  t.add(flame);
  const k = glow(t, [0, 2.55, 0], { color: '#ff9a45', max: 7, dist: 7.5, flicker: .5, bulb: false }); k.flame = flame;
  return t;
}
function nightLevel() { return tod === 'night' ? 1 : tod === 'evening' ? .4 : 0; }
function applyGlows() {
  const n = nightLevel();
  for (const g of glows) {
    const here = g.island === island || g.island === '*';
    g.light.visible = n > 0 && here;
    g.light.intensity = g.max * n;
    if (g.bulb) g.bulb.material.emissiveIntensity = .3 + n * 1.9;
    g.halo.visible = n > 0; g.halo.material.opacity = n * (here ? .55 : .95); g.halo.scale.setScalar(g.haloSize * (here ? 1 : 2.6));
    if (g.pool) { g.pool.visible = n > 0 && !here; g.pool.material.opacity = n * .85; }
  }
  paintingMats.forEach(m => { m.emissive.set(n ? '#fff2d8' : '#000'); m.emissiveIntensity = n * .55; });
  archGlowMats.forEach(m => { m.emissive.set(n ? '#ffffff' : '#000'); m.emissiveIntensity = n * .45; });
  clockFaces.forEach(m => { m.emissive.set(n ? '#ffe7b0' : '#000'); m.emissiveIntensity = n * .38; });
  if (balloonEnv) { balloonEnv.emissive.set('#ff8a4a'); balloonEnv.emissiveIntensity = n * .22; }
  if (globeMat) { globeMat.emissive.set(n ? '#fff4d6' : '#000'); globeMat.emissiveIntensity = n * .35; }
}
function updateGlows(t, calm) {
  const nl = nightLevel();
  archBulbs.forEach(b => { b.material.emissiveIntensity = nl ? nl * (calm ? 1.4 : 1 + .8 * Math.sin(t * 3 + b.userData.twinkle * 1.3)) : 0; });
  if (calm) return;
  if (balloonFire) {
    const burst = (Math.sin(t * .8) > .55 || flight) ? 1.25 : .8, f = burst * (.85 + .2 * Math.sin(t * 23) * Math.sin(t * 13));
    balloonFire.scale.set(1, f, 1);
    if (balloonEnv && nightLevel()) balloonEnv.emissiveIntensity = nightLevel() * (.14 + .14 * burst);
  }
  const n = nightLevel(); if (!n) return;
  for (const g of glows) {
    if (!g.flicker || (g.island !== island && g.island !== '*')) continue;
    const f = 1 - g.flicker * (.5 + .5 * Math.sin(t * 9 + g.seed) * Math.sin(t * 5.3 + g.seed * 2));
    g.light.intensity = g.max * n * f;
    if (g.flame) g.flame.scale.set(1, .85 + .3 * f, 1);
  }
}

// ---------- the garden along the road (flowers most of the year, a winter garden in December) ----------
let gardenFlowers = null, gardenWinter = null;
const FLOWER_COLS = ['#f6a5b5', '#ffffff', '#f9d48a', '#c3a6f0', '#ff8fa3', '#9fd3f2'];
function bush(r, col = '#7fb873') { return mesh(new THREE.IcosahedronGeometry(r, 1), col, { mat: { flatShading: true } }); }
function flower(col, h = .38) {
  const f = new THREE.Group();
  f.add(mesh(cyl(.018, .018, h, 5), '#5f8f5f', { pos: [0, h / 2, 0], cast: false }));
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; f.add(mesh(sph(.06, 8, 6), col, { pos: [Math.cos(a) * .065, h, Math.sin(a) * .065], cast: false })); }
  f.add(mesh(sph(.045, 8, 6), '#f2b64a', { pos: [0, h + .02, 0], cast: false }));
  return f;
}
function picketFence(n = 5) {
  const g = new THREE.Group(), w = (n - 1) * .26;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + i * .26;
    g.add(mesh(box(.1, .55, .05), '#fff6ea', { pos: [x, .28, 0] }), mesh(new THREE.ConeGeometry(.07, .1, 4), '#fff6ea', { pos: [x, .6, 0], rot: [0, Math.PI / 4, 0] }));
  }
  g.add(mesh(box(w + .16, .06, .04), '#f1e4d2', { pos: [0, .38, -.04] }), mesh(box(w + .16, .06, .04), '#f1e4d2', { pos: [0, .18, -.04] }));
  return g;
}
function snowman() {
  const s = new THREE.Group(), white = '#fbfdff';
  s.add(mesh(sph(.42, 20, 14), white, { pos: [0, .38, 0] }), mesh(sph(.3, 20, 14), white, { pos: [0, .95, 0] }), mesh(sph(.22, 20, 14), white, { pos: [0, 1.38, 0] }));
  [-.08, .08].forEach(x => s.add(mesh(sph(.03, 8, 6), '#2b2326', { pos: [x, 1.44, .2], cast: false })));
  [1.02, .9, .78].forEach(y => s.add(mesh(sph(.035, 8, 6), '#2b2326', { pos: [0, y, .29], cast: false })));
  s.add(mesh(new THREE.ConeGeometry(.04, .22, 8), '#ff8a3d', { pos: [0, 1.38, .3], rot: [Math.PI / 2, 0, 0], cast: false }));
  s.add(mesh(new THREE.TorusGeometry(.2, .06, 8, 20), '#d6546f', { pos: [0, 1.2, 0], rot: [Math.PI / 2, 0, 0] }));
  s.add(mesh(box(.1, .3, .04), '#d6546f', { pos: [.12, 1.05, .2], rot: [0, 0, .2] }));
  s.add(mesh(cyl(.17, .17, .04, 16), '#3a2a30', { pos: [0, 1.56, 0] }), mesh(cyl(.12, .12, .24, 16), '#3a2a30', { pos: [0, 1.7, 0] }));
  [-1, 1].forEach(sd => s.add(mesh(cyl(.015, .02, .5, 5), '#6b4a3a', { pos: [sd * .4, 1.05, 0], rot: [0, 0, sd * -1.0], cast: false })));
  return s;
}
function buildGarden() {
  pinsGroup.clear();
  gardenFlowers = new THREE.Group(); gardenWinter = new THREE.Group(); gardenWinter.visible = false;
  const spots = [.33, .4, .47, .55, .62];
  spots.forEach((t, i) => {
    const side = i % 2 ? -1 : 1, spot = new THREE.Group();
    placeOnRoad(spot, t, side, 1.75);
    const kind = i % 3;
    if (kind === 0) { // flower bed with a little border
      spot.add(mesh(rbox(1.6, .18, .8, .08), '#8a6a55', { pos: [0, .09, 0], receive: true }));
      const fl = new THREE.Group();
      for (let k = 0; k < 9; k++) { const f = flower(FLOWER_COLS[(k + i) % FLOWER_COLS.length], .3 + (k % 3) * .06); f.position.set(-.6 + (k % 5) * .3, .16, k < 5 ? -.15 : .17); fl.add(f); }
      fl.position.copy(spot.position); fl.rotation.y = spot.rotation.y; gardenFlowers.add(fl);
      const w = new THREE.Group(); // winter: the bed under snow with little evergreens poking out
      w.add(mesh(rbox(1.62, .12, .82, .06), '#fbfdff', { pos: [0, .22, 0], cast: false }));
      [-.5, .1, .55].forEach((x, k) => w.add(mesh(new THREE.ConeGeometry(.13, .42, 8), '#4f8a63', { pos: [x, .45, k % 2 ? .12 : -.1] })));
      w.position.copy(spot.position); w.rotation.y = spot.rotation.y; gardenWinter.add(w);
      { const b_ = bush(.28); b_.position.set(-.95, .22, 0); spot.add(b_); } { const b_ = bush(.22, '#8cc47d'); b_.position.set(.95, .18, .05); spot.add(b_); }
    } else if (kind === 1) { // fence with roses climbing it
      spot.add(picketFence(6));
      const fl = new THREE.Group();
      for (let k = 0; k < 5; k++) { const f = flower(k % 2 ? '#ff8fa3' : '#f6a5b5', .42 + (k % 2) * .12); f.position.set(-.55 + k * .27, 0, .12); fl.add(f); }
      fl.position.copy(spot.position); fl.rotation.y = spot.rotation.y; gardenFlowers.add(fl);
      { const b_ = bush(.34); b_.position.set(.95, .26, .1); spot.add(b_); }
      if (i === 1) { const sm = snowman(); sm.position.set(spot.position.x, 0, spot.position.z); sm.rotation.y = spot.rotation.y + .3; sm.translateZ(.8); gardenWinter.add(sm); }
    } else { // bush cluster with a lantern
      { const b_ = bush(.42); b_.position.set(-.35, .32, 0); spot.add(b_); } { const b_ = bush(.32, '#8cc47d'); b_.position.set(.3, .25, .15); spot.add(b_); } { const b_ = bush(.26); b_.position.set(.1, .2, -.35); spot.add(b_); }
      const fl = new THREE.Group();
      for (let k = 0; k < 4; k++) { const f = flower(FLOWER_COLS[(k * 2 + i) % FLOWER_COLS.length], .26); f.position.set(-.6 + k * .4, 0, .5); fl.add(f); }
      fl.position.copy(spot.position); fl.rotation.y = spot.rotation.y; gardenFlowers.add(fl);
      const l = gardenLantern(); l.position.set(.75, 0, -.1); spot.add(l);
    }
    pinsGroup.add(spot);
  });
  pinsGroup.add(gardenFlowers, gardenWinter);
}

// ---------- bonfire ----------
let fireFlames = [], fireSparks = [], fireGlow = null, cocoa = null, fireBoost = 0;
function logBench(len = 1.7) {
  const b = new THREE.Group();
  b.add(mesh(cyl(.22, .24, len, 14), '#8a5c3c', { rot: [0, 0, Math.PI / 2], pos: [0, .24, 0] }));
  [-1, 1].forEach(sd => b.add(mesh(cyl(.2, .2, .03, 14), '#d9b48a', { rot: [0, 0, Math.PI / 2], pos: [sd * len / 2, .24, 0], cast: false })));
  return b;
}
function makeBonfire() {
  const f = new THREE.Group();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; f.add(mesh(new THREE.DodecahedronGeometry(.2, 0), i % 2 ? '#a49b97' : '#8d8580', { pos: [Math.cos(a) * .72, .12, Math.sin(a) * .72], rot: [i, i * 2, 0], scale: [1, .7, 1] })); }
  f.add(mesh(cyl(.62, .62, .04, 20), '#3a2a30', { pos: [0, .03, 0], cast: false }));
  [0, 1.1, 2.2].forEach(r => f.add(mesh(cyl(.07, .08, .95, 8), '#6b4a3a', { pos: [0, .16, 0], rot: [0, r, Math.PI / 2 - .25] })));
  fireFlames = [];
  [[0, .95, 0, '#ffd36b', '#ff7a2a', .26, .9], [.13, .7, .08, '#ffb347', '#ff5a1f', .18, .65], [-.12, .7, -.06, '#ffb347', '#ff5a1f', .17, .6], [0, .55, .14, '#fff0b0', '#ffc44d', .12, .4]].forEach(([x, h, z, c, e, r, hh], i) => {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(r, hh, 10), new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: 1.8, transparent: true, opacity: .92 }));
    fl.position.set(x, .2 + hh / 2, z); fl.userData = { h: hh, base: .2 + hh / 2, seed: i * 1.9 }; f.add(fl); fireFlames.push(fl);
  });
  fireSparks = [];
  for (let i = 0; i < 9; i++) {
    const sp = new THREE.Mesh(sph(.035, 6, 5), new THREE.MeshBasicMaterial({ color: '#ffcf6b', transparent: true }));
    sp.userData.phase = i / 9; f.add(sp); fireSparks.push(sp);
  }
  fireGlow = glow(f, [0, .9, 0], { color: '#ff8a3a', max: 12, dist: 11, flicker: .35, bulb: false, halo: 3 });
  // two log benches around it and marshmallows on sticks
  [[0, 1.75, 0], [1.6, -.7, -1.15]].forEach(([x, z, r]) => { const b = logBench(); b.position.set(x, 0, z); b.rotation.y = r; f.add(b); });
  [[-.55, .95, -.6], [.6, .9, .55]].forEach(([x, z, r]) => {
    const st = new THREE.Group(); st.position.set(x, .3, z); st.rotation.set(-.75, r, 0);
    st.add(mesh(cyl(.012, .015, 1.1, 5), '#8a5c3c', { pos: [0, .55, 0], cast: false }), mesh(cyl(.07, .07, .1, 10), '#fff6ea', { pos: [0, 1.08, 0], cast: false }));
    f.add(st);
  });
  // December: a pot of hot cocoa warming by the fire
  cocoa = new THREE.Group(); cocoa.position.set(-.95, 0, .35); cocoa.visible = false;
  cocoa.add(mesh(cyl(.2, .17, .3, 16), '#5b5566', { pos: [0, .15, 0] }), mesh(cyl(.18, .18, .02, 16), '#6b3f2a', { pos: [0, .29, 0], cast: false }));
  cocoa.add(mesh(new THREE.TorusGeometry(.12, .02, 6, 12, Math.PI), '#4a4555', { pos: [0, .32, 0], rot: [0, Math.PI / 2, 0], cast: false }));
  [[.32, .08], [.3, -.2]].forEach(([x, z]) => cocoa.add(mesh(cyl(.07, .06, .15, 12), '#d6546f', { pos: [x, .08, z] }), mesh(cyl(.06, .06, .01, 12), '#6b3f2a', { pos: [x, .155, z], cast: false })));
  const steam = [];
  for (let i = 0; i < 3; i++) { const st = new THREE.Mesh(sph(.06, 8, 6), new THREE.MeshStandardMaterial({ color: '#fff', transparent: true, opacity: .5 })); st.userData.phase = i / 3; cocoa.add(st); steam.push(st); }
  cocoa.userData.steam = steam;
  f.add(cocoa);
  return f;
}
function updateFire(dt, t, calm) {
  if (!fireFlames.length) return;
  const n = nightLevel(), boost = t < fireBoost ? 1.6 : 1, size = (.75 + .35 * n) * boost;
  fireFlames.forEach(fl => {
    const d = fl.userData, w = calm ? 1 : 1 + .18 * Math.sin(t * 11 + d.seed) * Math.sin(t * 7.3 + d.seed);
    fl.scale.set(size * (2 - w) * .9, size * w, size * (2 - w) * .9);
    fl.position.y = .2 + d.h * fl.scale.y / 2;
    if (!calm) fl.rotation.y = t * (1 + d.seed * .2);
  });
  if (fireGlow && n) fireGlow.light.intensity *= boost;
  fireSparks.forEach(sp => {
    if (calm) { sp.visible = false; return; }
    const k = (t * (.45 * boost) + sp.userData.phase) % 1, a = sp.userData.phase * 40;
    sp.visible = true;
    sp.position.set(Math.sin(a + t) * .25 * k, .6 + k * (2.2 + n), Math.cos(a + t * .7) * .25 * k);
    sp.material.opacity = (1 - k) * (.5 + .5 * n);
  });
  if (cocoa?.visible && !calm) cocoa.userData.steam.forEach(st => {
    const k = (t * .35 + st.userData.phase) % 1;
    st.position.set(Math.sin(k * 6) * .05, .35 + k * .7, 0); st.scale.setScalar(.6 + k * 1.2); st.material.opacity = .5 * (1 - k);
  });
}

window.World3D = { mount, unmount, fit, setTime, setIdeasCount, setAlbums, supported, setNotes, setGrowth, setSeason };
export default window.World3D;








