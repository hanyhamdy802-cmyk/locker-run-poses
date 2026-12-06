import * as THREE from './three.module.0a3368c165.js';
import { GLTFLoader } from './GLTFLoader.064b1b357c.js';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.a1f92a5b8c.js';
import { buildRider } from './rider.549ac256e8.js';
import { createBoard } from './board.c11c09b4c1.js';

const $ = s => document.querySelector(s);
const Q = new URLSearchParams(location.search);
const stage = $('#stage'), canvas = $('#c');
const RB = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b2030);
scene.fog = new THREE.Fog(0x1b2030, 10, 26);
const camera = new THREE.PerspectiveCamera(38, 9 / 16, 0.05, 60);

scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a4260, 1.7));
const key = new THREE.DirectionalLight(0xfff3e0, 2.3); key.position.set(3, 6, 4); scene.add(key);
const rim = new THREE.DirectionalLight(0x9fc0ff, 1.0); rim.position.set(-4, 3, -4); scene.add(rim);

// ---- ground ----
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(50, 50).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x252b40, roughness: 1 })));
const lanePts = [], rowPts = [];
for (let x = -7; x <= 7; x++) lanePts.push(x, 0.004, -22, x, 0.004, 22);
for (let z = -22; z <= 22; z++) rowPts.push(-7, 0.004, z, 7, 0.004, z);
const lines = (pts, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: c })); };
scene.add(lines(lanePts, 0x333b58));
const rows = lines(rowPts, 0x333b58); scene.add(rows);
const blob = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32 }));
blob.position.y = 0.005; blob.scale.set(1, 1, 1.7); scene.add(blob);

// ---- skateboard: board.js (deck top surface at local y = 0, wheel bottoms at -0.105) ----
const DECK_TOP = 0.105;
const board = createBoard();
scene.add(board);
const placeBoard = p => { board.position.set(p.x, p.y + DECK_TOP, p.z); };

// ---- rider ----
const ORDER = ['ride', 'leanL', 'leanR', 'slide', 'ollie', 'high', 'push', 'idle', 'crash', 'getup'];
const NAMES = {
  ride: ['Ride', 'ركوب'], leanL: ['Lean L', 'ميل شمال'], leanR: ['Lean R', 'ميل يمين'],
  slide: ['Powerslide', 'انزلاق'], ollie: ['Ollie', 'نطة'], high: ['High jump', 'نطة عالية'],
  push: ['Push', 'دفعة'], idle: ['Idle', 'وقوف'], crash: ['Crash', 'وقعة'], getup: ['Get up', 'نهوض']
};
let R = null, poseName = 'ride', frozen = Q.get('freeze') === '1';

const camFocus = new THREE.Vector3(0, 0.92, 0);
const cam = { az: 118 * Math.PI / 180, el: 8 * Math.PI / 180, dist: 5.1 };
// frame each pose from the posed body + board, so the whole figure and the board stay
// inside the area above the button row at any viewport aspect (phone, 9:19.5)
const FOCUS_BONES = ['Head', 'Hips', 'LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'LeftToeBase', 'RightToeBase'];
function fitCam() {
  if (!R) return;
  const sn = R.snap();                     // snap() applies the pose to the bones; do it before measuring
  R.rig.updateMatrixWorld(true);
  R.model.updateMatrixWorld(true);
  const _fb = new THREE.Box3();
  for (const nm of FOCUS_BONES) { const b = R.bones[nm]; if (b) _fb.expandByPoint(b.getWorldPosition(new THREE.Vector3())); }
  // the mesh reaches past the bones (hair, fingers, sneakers): pad around those joints
  const pad3 = (b, r) => { if (!b) return; const p = b.getWorldPosition(new THREE.Vector3()); _fb.expandByPoint(p.clone().addScalar(r)); _fb.expandByPoint(p.clone().addScalar(-r)); };
  pad3(R.bones.Head, 0.19);
  pad3(R.bones.LeftHand, 0.09); pad3(R.bones.RightHand, 0.09);
  pad3(R.bones.LeftFoot, 0.10); pad3(R.bones.RightFoot, 0.10);
  pad3(R.bones.LeftToeBase, 0.10); pad3(R.bones.RightToeBase, 0.10);
  const ext = new THREE.Vector3(0.24, 0.14, 0.84).multiplyScalar(0.5);
  for (let i = 0; i < 8; i++) {
    _fb.expandByPoint(new THREE.Vector3((i & 1 ? 1 : -1) * ext.x, (i & 2 ? 1 : -1) * ext.y, (i & 4 ? 1 : -1) * ext.z)
      .applyQuaternion(sn.boardQ).add(sn.boardP));
  }
  const c = _fb.getCenter(new THREE.Vector3());
  const sz = _fb.getSize(new THREE.Vector3());
  // the mesh (hair, jacket, sleeves) reaches past the bones: pad the box before fitting
  const halfH = Math.max(sz.y + 0.38, 0.6) / 2;
  const halfW = Math.max(sz.x + 0.18, sz.z + 0.18, 0.6) / 2;
  const tf = Math.tan(19 * Math.PI / 180);
  // usable band: top 5% margin, bottom stops above the button row (28% + 2%)
  const dH = (halfH / 0.67) / tf;
  const dW = (halfW / 0.94) / (tf * Math.max(camera.aspect, 0.4));
  cam.dist = Math.min(12, Math.max(3.0, Math.max(dH, dW)));
  const hVis = cam.dist * tf;
  // vertical placement: lowest point at 70% of the frame height, but never let the top
  // of the subject rise above 9% (the pose title sits there)
  let fy = _fb.min.y + 0.4 * hVis;
  const boxH = _fb.max.y - _fb.min.y;
  if (boxH > 1.22 * hVis) fy = _fb.max.y - 0.82 * hVis;
  camFocus.set(c.x, fy, c.z);
  const _dbg = {};
  for (const nm of FOCUS_BONES) { const b = R.bones[nm]; _dbg[nm] = b ? +b.getWorldPosition(new THREE.Vector3()).y.toFixed(2) : 'MISSING'; }
  window.__fit = { min: _fb.min.toArray().map(v=>+v.toFixed(2)), max: _fb.max.toArray().map(v=>+v.toFixed(2)), dist: +cam.dist.toFixed(2), cy: +c.y.toFixed(2), halfH: +halfH.toFixed(2), halfW: +halfW.toFixed(2), focus: camFocus.toArray().map(v => +v.toFixed(2)), aspect: +camera.aspect.toFixed(3), bones: _dbg };
}
function placeCam() {
  const ce = Math.cos(cam.el);
  camera.position.set(camFocus.x + cam.dist * Math.sin(cam.az) * ce, camFocus.y + cam.dist * Math.sin(cam.el), camFocus.z + cam.dist * Math.cos(cam.az) * ce);
  camera.lookAt(camFocus);
}

window.__camera = camera;
new GLTFLoader().load('./man.glb', gltf => { try {
  R = buildRider(gltf, { deckTop: DECK_TOP });
  scene.add(R.rig);
  window.__R = R; window.__three = THREE;
  setPose(Q.get('pose') || 'ride');
  const b0 = R.snap(); placeBoard(b0.boardP); board.quaternion.copy(b0.boardQ);
  resize(); placeCam(); renderer.render(scene, camera);
  window.__ready = true;
  requestAnimationFrame(frame);
} catch (e) { window.__err = String(e && e.stack || e); document.title = 'ERR'; console.error(e); } });

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

let drag = null, autoOrbit = false;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); autoOrbit = false; });
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  cam.az -= (e.clientX - drag.x) * 0.009;
  cam.el = Math.min(1.2, Math.max(-0.05, cam.el + (e.clientY - drag.y) * 0.006));
  drag = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', () => drag = null);
canvas.addEventListener('pointercancel', () => drag = null);
canvas.addEventListener('wheel', e => { cam.dist = Math.min(9, Math.max(2.0, cam.dist + e.deltaY * 0.004)); e.preventDefault(); }, { passive: false });

// ---- UI ----
const ui = $('#ui'), views = $('#views'), btns = {};
function mkBtn(parent, id, en, ar, fn) {
  const b = document.createElement('button');
  b.innerHTML = en + (ar ? '<br><span style="font-weight:500;font-size:11px;opacity:.85">' + ar + '</span>' : '');
  b.onclick = fn; parent.appendChild(b); btns[id] = b; return b;
}
function setPose(n) {
  if (!R || !R.setPose(n)) return false;
  poseName = n;
  fitCam(); applyView();
  for (const k of ORDER) if (btns[k]) btns[k].classList.toggle('on', k === n);
  $('#pn').textContent = NAMES[n][0]; $('#pa').textContent = NAMES[n][1];
  window.__pose = n; return true;
}
let auto = false, autoT = 0;
ORDER.forEach(n => mkBtn(ui, n, NAMES[n][0], NAMES[n][1], () => { auto = false; if (btns.auto) btns.auto.classList.remove('on'); setPose(n); }));
mkBtn(ui, 'auto', 'Auto', 'تلقائي', () => { auto = !auto; autoT = 0; btns.auto.classList.toggle('on', auto); if (auto) setPose(ORDER[0]); });
const VIEWS = { Front: [118, 7], '3/4': [72, 9], Side: [34, 5], Back: [-62, 8], Low: [90, -3], Game: [-62, 23] };
// Game copies the in-game camera exactly: 23 deg above the rider, 7.5 m back, 70 deg vertical FOV.
const VIEW_LOCK = { Game: { dist: 7.5, fov: 70 } };
let activeView = null;
function applyView() {
  const lk = activeView && VIEW_LOCK[activeView];
  if (lk) { cam.dist = lk.dist; camera.fov = lk.fov; } else { camera.fov = 38; }
  camera.updateProjectionMatrix();
}
for (const [n, ae] of Object.entries(VIEWS)) mkBtn(views, 'v' + n, n, '', () => {
  cam.az = ae[0] * Math.PI / 180; cam.el = ae[1] * Math.PI / 180; autoOrbit = false;
  activeView = n; fitCam(); applyView(); placeCam(); renderer.render(scene, camera);
});
mkBtn(views, 'orbit', 'Spin', 'دوران', () => { autoOrbit = !autoOrbit; btns.orbit.classList.toggle('on', autoOrbit); });

let last = performance.now(), simT = 0, gridOff = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (!frozen && R) {
    simT += dt;
    if (auto) { autoT += dt; if (autoT > 3.6) { autoT = 0; setPose(ORDER[(ORDER.indexOf(poseName) + 1) % ORDER.length]); } }
    if (autoOrbit) cam.az += dt * 0.5;
    const b = R.update(dt);
    placeBoard(b.boardP); board.quaternion.copy(b.boardQ);
    gridOff = (gridOff + 4 * dt) % 1; rows.position.z = gridOff;
  }
  placeCam();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

window.__shotPose = n => {
  setPose(n);
  const b = R.snap();
  placeBoard(b.boardP); board.quaternion.copy(b.boardQ);
  placeCam(); renderer.render(scene, camera);
  return true;
};
window.setPose = setPose;
window.__seek = (n, az, el, dist, fy) => {
  frozen = true;
  setPose(n);
  const b = R.snap();
  placeBoard(b.boardP); board.quaternion.copy(b.boardQ);
  const box = new THREE.Box3().setFromObject(R.rig);
  if (!box.isEmpty()) box.getCenter(camFocus);
  fitCam();
  if (fy != null) camFocus.y = fy;
  if (az != null) cam.az = az * Math.PI / 180;
  if (el != null) cam.el = el * Math.PI / 180;
  if (dist != null) cam.dist = dist;
  placeCam(); renderer.render(scene, camera);
  return true;
};
window.__curl = (a, n) => R.curl(a, n);
window.__hand = () => R.handInfo();
window.__dbg = () => {
  if (!R) return null;
  const b = R.bones;
  const p = n => b[n].getWorldPosition(new THREE.Vector3()).toArray().map(v => +v.toFixed(3));
  const box = new THREE.Box3().setFromObject(R.rig);
  return {
    footL: p('LeftFoot'), footR: p('RightFoot'), toeL: p('LeftToeBase'), hips: p('Hips'), head: p('Head'),
    ankleL: R.baked[poseName] ? null : null,
    boxMin: box.min.toArray().map(v => +v.toFixed(3)), boxMax: box.max.toArray().map(v => +v.toFixed(3)),
    boardTop: +(board.position.y + DECK_TOP).toFixed(3), kLeg: +R.kLeg.toFixed(3), gaps: R.gaps
  };
};
window.__poses = ORDER;
