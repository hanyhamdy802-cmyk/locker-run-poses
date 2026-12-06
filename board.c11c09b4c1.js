// LOCKER RUN - skateboard prop. ES module, only import is 'three'.
// Contract: deck TOP surface at local y=0, long axis Z (nose -Z, tail +Z),
// length 0.80, width 0.20, thickness 0.011, ~0.105 below deck incl. wheels.
import * as THREE from './three.module.0a3368c165.js';

const L = 0.8, HW = 0.1, T = 0.011, GRIP_T = 0.0025;
const NZ = 56, NX = 12;

function halfW(z) {
  const a = Math.abs(z), r = 0.1, s = L / 2 - r;
  if (a <= s) return HW;
  const d = (a - s) / r;
  return HW * Math.sqrt(Math.max(0, 1 - d * d));
}
function kick(z) {            // nose and tail curve up, middle flat at y=0
  const a = Math.abs(z), s = 0.215;
  if (a <= s) return 0;
  const u = (a - s) / (L / 2 - s);
  return 0.068 * (u * u * (0.55 + 0.45 * u));
}
function topY(x, z) {         // slight concave: edges rise above the centre
  const hw = Math.max(halfW(z), 1e-4);
  const c = 0.0055 * Math.pow(Math.min(1, Math.abs(x) / hw), 2) * Math.min(1, halfW(z) / HW);
  return kick(z) + c;
}

function gripTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#26282b'; g.fillRect(0, 0, 256, 1024);
  const img = g.getImageData(0, 0, 256, 1024), d = img.data;
  let s = 12345;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 46 + (rnd() > 0.93 ? 22 : 0);
    d[i] += n; d[i + 1] += n; d[i + 2] += n * 1.05;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildDeckGeometry() {
  const pos = [], uv = [], idx0 = [], idx1 = [];
  const vert = (x, y, z, u, v) => { pos.push(x, y, z); uv.push(u, v); return pos.length / 3 - 1; };
  const zs = [];
  for (let j = 0; j <= NZ; j++) zs.push(-L / 2 + L * (0.5 - 0.5 * Math.cos(Math.PI * j / NZ)));
  const grid = (yoff, ids) => {
    const g = [];
    for (let j = 0; j <= NZ; j++) {
      const z = zs[j], hw = halfW(z); g.push([]);
      for (let i = 0; i <= NX; i++) {
        const x = hw * (-1 + 2 * i / NX);
        g[j].push(vert(x, topY(x, z) + yoff, z, x / (2 * HW) + 0.5, z / L + 0.5));
      }
    }
    return g;
  };
  const top = grid(0), bot = grid(-T);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const a = top[j][i], b = top[j + 1][i], c = top[j][i + 1], d = top[j + 1][i + 1];
    idx0.push(a, b, c, c, b, d);
    const a2 = bot[j][i], b2 = bot[j + 1][i], c2 = bot[j][i + 1], d2 = bot[j + 1][i + 1];
    idx1.push(a2, c2, b2, c2, d2, b2);
  }
  // side walls: upper strip = grip tape wrap (group 0), lower = bare wood (group 1)
  for (const col of [0, NX]) {
    const rows = [];
    for (let j = 0; j <= NZ; j++) {
      const z = zs[j], x = halfW(z) * (col === 0 ? -1 : 1), y = topY(x, z);
      rows.push([vert(x, y, z, 0.5, 0.5), vert(x, y - GRIP_T, z, 0.5, 0.5), vert(x, y - T, z, 0.5, 0.5)]);
    }
    for (let j = 0; j < NZ; j++) {
      const A = rows[j], B = rows[j + 1];
      const f = col === 0;
      const q = (p0, p1, p2, p3, arr) => f ? arr.push(p0, p1, p2, p2, p1, p3) : arr.push(p0, p2, p1, p1, p2, p3);
      // p0=A upper, p1=B upper, p2=A lower, p3=B lower  (winding fixed by flag)
      q(A[0], B[0], A[1], B[1], idx0);
      q(A[1], B[1], A[2], B[2], idx1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...idx0, ...idx1]);
  g.addGroup(0, idx0.length, 0);
  g.addGroup(idx0.length, idx1.length, 1);
  g.computeVertexNormals();
  return g;
}

export function createBoard() {
  const root = new THREE.Group();
  root.name = 'board';

  const gripTex = gripTexture();
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: gripTex, bumpMap: gripTex, bumpScale: 1.2,
    roughness: 0.96, metalness: 0.0, side: THREE.DoubleSide });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xb48650, roughness: 0.7, metalness: 0.0, side: THREE.DoubleSide });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.42, metalness: 0.5 });
  const metalDark = new THREE.MeshStandardMaterial({ color: 0x8e939b, roughness: 0.5, metalness: 0.45 });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0xe0b02e, roughness: 0.6, metalness: 0.0 });
  const urethane = new THREE.MeshStandardMaterial({ color: 0xece3cf, roughness: 0.42, metalness: 0.0 });
  const core = new THREE.MeshStandardMaterial({ color: 0xcfc4ab, roughness: 0.5, metalness: 0.0 });

  const deck = new THREE.Mesh(buildDeckGeometry(), [gripMat, woodMat]);
  deck.name = 'deck';
  deck.castShadow = deck.receiveShadow = true;
  root.add(deck);

  const add = (geo, mat, x, y, z, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    (parent || root).add(m); return m;
  };

  // wheel profile (revolved around Y, then turned to lie on X)
  const wr = 0.027, ww = 0.032, hw2 = ww / 2;
  const prof = [[0.011, -hw2], [0.020, -hw2], [0.0255, -hw2 + 0.0025], [wr, -hw2 + 0.0075],
    [wr, hw2 - 0.0075], [0.0255, hw2 - 0.0025], [0.020, hw2], [0.011, hw2]]
    .map(p => new THREE.Vector2(p[0], p[1]));
  const wheelGeo = new THREE.LatheGeometry(prof, 28);
  wheelGeo.rotateZ(Math.PI / 2);
  const coreGeo = new THREE.CylinderGeometry(0.0165, 0.0165, ww + 0.0006, 20); coreGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.0115, 0.0115, ww + 0.004, 18); hubGeo.rotateZ(Math.PI / 2);
  const nutGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.006, 6); nutGeo.rotateZ(Math.PI / 2);
  const axleGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.205, 10); axleGeo.rotateZ(Math.PI / 2);

  const AXLE_Y = -0.105 + wr;       // wheel bottoms land at -0.105
  const WX = 0.083;                  // wheel centre offset from the middle

  function truck(zc, dir) {         // dir=+1 tail truck, -1 nose truck
    const g = new THREE.Group(); g.position.set(0, 0, zc); root.add(g);
    // baseplate + 4 bolt nuts
    add(new THREE.BoxGeometry(0.066, 0.0045, 0.098), metalDark, 0, -T - 0.00225, 0, g);
    add(new THREE.BoxGeometry(0.05, 0.012, 0.03), metalDark, 0, -T - 0.0105, -dir * 0.012, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      add(new THREE.CylinderGeometry(0.0034, 0.0034, 0.0045, 6), metal, sx * 0.022, -T - 0.0065, sz * 0.036, g);
    // hanger: bar around the axle plus a tapered body up to the pivot
    add(new THREE.BoxGeometry(0.128, 0.017, 0.02), metal, 0, AXLE_Y, 0, g);
    const body = add(new THREE.BoxGeometry(0.04, 0.036, 0.03), metal, 0, AXLE_Y + 0.02, -dir * 0.004, g);
    body.rotation.x = dir * 0.2;
    // pivot cup
    add(new THREE.CylinderGeometry(0.008, 0.01, 0.01, 10), metal, 0, -T - 0.019, -dir * 0.012, g);
    // kingpin, tilted, with two yellow bushings and a nut
    const kp = new THREE.Group(); kp.position.set(0, -T - 0.034, dir * 0.014); kp.rotation.x = dir * 0.5; g.add(kp);
    add(new THREE.CylinderGeometry(0.0036, 0.0036, 0.05, 8), metal, 0, 0, 0, kp);
    add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.011, 14), bushMat, 0, 0.012, 0, kp);
    add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.011, 14), bushMat, 0, -0.012, 0, kp);
    add(new THREE.CylinderGeometry(0.0062, 0.0062, 0.005, 6), metal, 0, -0.027, 0, kp);
    // axle
    add(axleGeo, metal, 0, AXLE_Y, 0, g);
    for (const s of [-1, 1]) {
      const x = s * WX;
      add(wheelGeo, urethane, x, AXLE_Y, 0, g);
      add(coreGeo, core, x, AXLE_Y, 0, g);
      add(hubGeo, metal, x, AXLE_Y, 0, g);
      add(nutGeo, metalDark, s * (WX + hw2 + 0.0035), AXLE_Y, 0, g);
      add(new THREE.CylinderGeometry(0.0048, 0.0048, 0.002, 8).rotateZ(Math.PI / 2), metal,
        s * (WX - hw2 - 0.002), AXLE_Y, 0, g);   // inner spacer washer
    }
  }
  truck(-0.17, -1);
  truck(0.17, 1);
  return root;
}

// ---- measured surface helpers (board-local, metres; deck TOP at y = 0) ----
export const DECK = { L, HW, T, GRIP_T, WHEEL_DROP: 0.105 };

export function deckHalfWidth(z) { return halfW(z); }
export function deckTopY(x, z) { return topY(x, z); }

export function deckNormal(x, z) {
  const h = 1e-4;
  const dx = (topY(x + h, z) - topY(x - h, z)) / (2 * h);
  const dz = (topY(x, z + h) - topY(x, z - h)) / (2 * h);
  return new THREE.Vector3(-dx, 1, -dz).normalize();
}
