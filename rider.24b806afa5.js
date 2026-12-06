// LOCKER RUN rider v11
//
// The rider is the supplied man-rigged GLB (54-joint mixamorig skeleton, olive
// bomber / white tee / dark jeans / white sneakers, untouched).  Poses are built
// from measured geometry:
//
//   1. the sole of each shoe is measured once in the foot bone's own frame
//      (normal, forward, contact patch, footprint) straight off the skinned mesh;
//   2. each pose names a station on the real deck surface; the deck is sampled
//      across the shoe's footprint and a least-squares plane is fitted, so the
//      sole lies on the curved grip tape (concave + nose/tail kick) instead of a
//      flat 0.105 plane;
//   3. the ankle target follows from that sole plane and the leg is solved with
//      closed-form two-bone IK, so the shoe stays welded to the shin.  Nothing is
//      translated after the fact and no local/world unit conversion is involved.
import * as THREE from './three.module.0a3368c165.js';
import { POSES } from './poses.b4b8e76dff.js';
import { deckTopY, deckHalfWidth, DECK } from './board.c11c09b4c1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rad = d => d * Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const LIMBS = ['Hips', 'Spine', 'Spine01', 'Spine02', 'neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
const SPINES = ['Spine', 'Spine01', 'Spine02'];
const CHILD = {
  LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot'
};

function frameQ(dir, up) {
  const y = dir.clone().normalize();
  let z = up.clone().addScaledVector(y, -up.dot(y));
  if (z.lengthSq() < 1e-8) { z = V(0, 0, 1).addScaledVector(y, -y.z); if (z.lengthSq() < 1e-8) z = V(1, 0, 0); }
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
const dirOf = (a, b) => V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
const eulerQ = (yaw, pitch, roll) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(pitch || 0), rad(yaw || 0), rad(roll || 0), 'YXZ'));
const basisPairQ = (F, L, N, f, l, n) => new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(F, L, N).multiply(new THREE.Matrix4().makeBasis(f, l, n).transpose()));

export function buildRider(gltf, opts = {}) {
  const deckTop = opts.deckTop !== undefined ? opts.deckTop : 0.105;
  const model = gltf.scene;
  model.traverse(o => { if (o.isMesh) o.frustumCulled = false; });

  // the skateboard prop is weighted 100% to the right fist: hide it, the rider
  // stands on the real board prop instead.  The inverted-hull outline mesh traces
  // that hand-held board as well, so it goes too.  Clothes and colours untouched.
  const props = [];
  const skinned = [];
  model.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.skinIndex) skinned.push(o); });
  for (const m of skinned) {
    const sk = m.skeleton;
    const rh = sk.bones.findIndex(b => /RightHand/i.test(b.name));
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
    const used = new Set();
    for (let i = 0; i < si.count; i++) {
      for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > 0.5) used.add(si.getComponent(i, k));
    }
    if (rh >= 0 && used.size === 1 && used.has(rh)) { m.visible = false; props.push(m.name || 'prop'); }
  }
  model.traverse(o => { if (o.isMesh && /outline/i.test(o.name)) o.visible = false; });

  const bones = {};
  model.traverse(o => { if (o.isBone) { bones[o.name.replace(/^mixamorig/i, '')] = o; } });
  model.updateMatrixWorld(true);

  const restQ = {}, restP = {}, restL = {};
  for (const k in bones) {
    restQ[k] = bones[k].getWorldQuaternion(new THREE.Quaternion());
    restP[k] = bones[k].getWorldPosition(new THREE.Vector3());
    restL[k] = bones[k].quaternion.clone();
  }
  const lThigh = restP.LeftUpLeg.distanceTo(restP.LeftLeg);
  const lShin = restP.LeftLeg.distanceTo(restP.LeftFoot);
  const rThigh = restP.RightUpLeg.distanceTo(restP.RightLeg);
  const rShin = restP.RightLeg.distanceTo(restP.RightFoot);
  const lUpArm = restP.LeftArm.distanceTo(restP.LeftForeArm);
  const lForeArm = restP.LeftForeArm.distanceTo(restP.LeftHand);
  const rUpArm = restP.RightArm.distanceTo(restP.RightForeArm);
  const rForeArm = restP.RightForeArm.distanceTo(restP.RightHand);

  const rig = new THREE.Group();
  rig.add(model);

  // --- helpers -------------------------------------------------------------
  function applyDelta(bone, delta) {
    const nm = bone.name.replace(/^mixamorig/i, '');
    const pw = new THREE.Quaternion(); bone.parent.getWorldQuaternion(pw);
    bone.quaternion.copy(pw.invert().multiply(delta).multiply(restQ[nm]));
    bone.updateMatrixWorld(true);
  }
  function localRot(bone, yaw, pitch, roll) {
    const nm = bone.name.replace(/^mixamorig/i, '');
    bone.quaternion.copy(restL[nm]).multiply(eulerQ(yaw, pitch, roll));
    bone.updateMatrixWorld(true);
  }
  function setWorldQ(bone, q) {
    const pw = new THREE.Quaternion(); bone.parent.getWorldQuaternion(pw);
    bone.quaternion.copy(pw.invert().multiply(q));
    bone.updateMatrixWorld(true);
  }
  function aimDir(bone, dir, upHint, restDir) {
    if (dir.lengthSq() < 1e-12) return;
    applyDelta(bone, frameQ(dir, upHint).multiply(frameQ(restDir, V(0, 0, 1)).invert()));
  }
  function aimVec(bone, from, to, upHint) {
    const nm = bone.name.replace(/^mixamorig/i, '');
    aimDir(bone, to.clone().sub(from), upHint, dirOf(restP[nm].toArray(), restP[CHILD[nm]].toArray()));
  }

  // --- relaxed hand --------------------------------------------------------
  const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
  const CURL = { Index: [0.30, 0.40, 0.26], Middle: [0.32, 0.44, 0.28], Ring: [0.34, 0.46, 0.30], Pinky: [0.36, 0.48, 0.32] };
  const THUMB = [0.16, 0.20, 0.16];
  function fingerChain(side, f) { const pre = side + 'Hand' + f; return [bones[pre + '1'], bones[pre + '2'], bones[pre + '3']]; }
  function relaxFingers() {
    for (const side of ['Left', 'Right']) {
      for (const f of FINGERS.concat(['Thumb'])) {
        const ch = fingerChain(side, f);
        if (!ch[0]) continue;
        for (const b of ch) if (b) b.quaternion.copy(restQ[b.name.replace(/^mixamorig/i, '')]);
      }
    }
    bones.LeftHand.updateMatrixWorld(true); bones.RightHand.updateMatrixWorld(true);
    for (const side of ['Left', 'Right']) {
      const hand = bones[side + 'Hand'], fa = bones[side + 'ForeArm'];
      if (!hand || !fa) continue;
      const hp = hand.getWorldPosition(new THREE.Vector3());
      const fp = fa.getWorldPosition(new THREE.Vector3());
      const dHand = hp.clone().sub(fp);
      if (dHand.lengthSq() < 1e-8) continue;
      dHand.normalize();
      const t1 = bones[side + 'HandThumb1'].getWorldPosition(new THREE.Vector3());
      const t3 = bones[side + 'HandThumb3'].getWorldPosition(new THREE.Vector3());
      const sideDir = t1.clone().sub(hp);
      sideDir.addScaledVector(dHand, -sideDir.dot(dHand));
      if (sideDir.lengthSq() < 1e-8) continue;
      sideDir.normalize();
      const palmN = new THREE.Vector3().crossVectors(dHand, sideDir).normalize();
      const sgn = (t3.clone().sub(hp).dot(palmN) >= 0) ? 1 : -1;
      const axis = sideDir.clone().multiplyScalar(sgn);
      const rot = new THREE.Quaternion();
      const doChain = (f, angs) => {
        const ch = fingerChain(side, f);
        if (!ch[0]) return;
        for (let k = 0; k < 3; k++) {
          const b = ch[k]; if (!b) continue;
          const nm = b.name.replace(/^mixamorig/i, '');
          if (!restQ[nm]) continue;
          const prev = k > 0 ? ch[k - 1] : null;
          const restDir = k < 2 && ch[k + 1]
            ? dirOf(restP[nm].toArray(), restP[ch[k + 1].name.replace(/^mixamorig/i, '')].toArray())
            : dirOf(restP[prev.name.replace(/^mixamorig/i, '')].toArray(), restP[nm].toArray());
          const wq = b.getWorldQuaternion(new THREE.Quaternion());
          const delta = wq.clone().multiply(restQ[nm].clone().invert());
          const cur = restDir.clone().applyQuaternion(delta).normalize();
          rot.setFromAxisAngle(axis, angs[k]);
          aimDir(b, cur.clone().applyQuaternion(rot), palmN, restDir);
        }
      };
      for (const f of FINGERS) doChain(f, CURL[f]);
      doChain('Thumb', THUMB);
    }
  }

  // --- measure each shoe's sole once, in the foot bone's own frame ---------
  let skinMesh = null;
  const footIdx = { L: [], R: [] };
  for (const m of skinned) {
    const sk = m.skeleton, g = m.geometry;
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position;
    if (!si || !sw || !pos) continue;
    const nmOf = i => (sk.bones[i] ? sk.bones[i].name.replace(/^mixamorig/i, '') : '');
    const L = [], R = [];
    for (let i = 0; i < si.count; i++) {
      let bi = -1, best = 0;
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } }
      const n = nmOf(bi);
      if (n === 'LeftFoot' || n === 'LeftToeBase') L.push(i);
      else if (n === 'RightFoot' || n === 'RightToeBase') R.push(i);
    }
    if (L.length && R.length) { skinMesh = m; footIdx.L = L; footIdx.R = R; break; }
  }

  const _v = new THREE.Vector3();
  const FOOT = {};
  function measureFoot(side) {
    const bone = bones[side === 'L' ? 'LeftFoot' : 'RightFoot'];
    const toe = bones[side === 'L' ? 'LeftToeBase' : 'RightToeBase'];
    const m = skinMesh;
    const inv = new THREE.Matrix4().copy(bone.matrixWorld).invert();
    const invQ = bone.getWorldQuaternion(new THREE.Quaternion()).invert();
    const sc = bone.getWorldScale(new THREE.Vector3()).x;         // bone-local units are cm
    const pos = m.geometry.attributes.position;
    const world = [];
    for (const i of footIdx[side]) {
      _v.fromBufferAttribute(pos, i); m.applyBoneTransform(i, _v); _v.applyMatrix4(m.matrixWorld);
      world.push(_v.clone());
    }
    const ys = world.map(p => p.y).sort((a, b) => a - b);
    const lowWorld = world.filter(p => p.y <= ys[0] + 0.012);      // the rubber tread
    const nW = V(0, -1, 0);                                        // flat at rest
    const ankleW = bone.getWorldPosition(new THREE.Vector3());
    const toeW = toe.getWorldPosition(new THREE.Vector3());
    const rawF = toeW.clone().sub(ankleW);
    const fW = rawF.clone().addScaledVector(nW, -rawF.dot(nW)).normalize();
    const nL = nW.clone().applyQuaternion(invQ).normalize();
    const fL = fW.clone().applyQuaternion(invQ).normalize();
    const lL = new THREE.Vector3().crossVectors(nL, fL).normalize();
    const low = lowWorld.map(p => p.clone().applyMatrix4(inv));
    let cMax = -Infinity, a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const p of low) {
      const c = p.dot(nL), a = p.dot(fL), b = p.dot(lL);
      if (c > cMax) cMax = c;
      if (a < a0) a0 = a; if (a > a1) a1 = a;
      if (b < b0) b0 = b; if (b > b1) b1 = b;
    }
    const ac = (a0 + a1) / 2, bc = (b0 + b1) / 2;
    const contact = fL.clone().multiplyScalar(ac).addScaledVector(lL, bc).addScaledVector(nL, cMax).multiplyScalar(sc);
    let A0 = Infinity, A1 = -Infinity, B0 = Infinity, B1 = -Infinity;
    for (const p of world) {
      const q = p.clone().applyMatrix4(inv);
      const a = q.dot(fL), b = q.dot(lL);
      if (a < A0) A0 = a; if (a > A1) A1 = a;
      if (b < B0) B0 = b; if (b > B1) B1 = b;
    }
    return {
      n: nL, f: fL, l: lL, contact, scale: sc,
      foot: { a0: (a0 - ac) * sc, a1: (a1 - ac) * sc, b0: (b0 - bc) * sc, b1: (b1 - bc) * sc },
      shoe: { a0: (A0 - ac) * sc, a1: (A1 - ac) * sc, b0: (B0 - bc) * sc, b1: (B1 - bc) * sc },
      ankleH: +(ankleW.y - ys[0]).toFixed(4),
      soleLocal: low.map(p => p.clone().multiplyScalar(sc)),
      verts: world.length
    };
  }
  if (skinMesh) { FOOT.L = measureFoot('L'); FOOT.R = measureFoot('R'); }

  // --- deck plane under a shoe footprint (board-local) ---------------------
  const UPV = V(0, 1, 0);
  function deckPlane(x, z, ang, side) {
    const F = V(Math.sin(rad(ang)), 0, -Math.cos(rad(ang)));
    const L = new THREE.Vector3().crossVectors(UPV, F).normalize();
    const fp = FOOT[side].foot;
    let n = 0, sx = 0, sz = 0, sy = 0, sxx = 0, szz = 0, sxz = 0, sxy = 0, szy = 0;
    const NA = 11, NB = 9;
    for (let i = 0; i < NA; i++) for (let j = 0; j < NB; j++) {
      const a = fp.a0 + (fp.a1 - fp.a0) * i / (NA - 1);
      const b = fp.b0 + (fp.b1 - fp.b0) * j / (NB - 1);
      const px = x + F.x * a + L.x * b, pz = z + F.z * a + L.z * b;
      if (Math.abs(pz) > DECK.L / 2 * 0.995) continue;
      if (Math.abs(px) > deckHalfWidth(pz) * 0.995) continue;
      const py = deckTopY(px, pz);
      n++; sx += px; sz += pz; sy += py;
      sxx += px * px; szz += pz * pz; sxz += px * pz; sxy += px * py; szy += pz * py;
    }
    let cx = 0, cz = 0, c0 = deckTopY(x, z);
    if (n >= 8) {
      const A = [[n, sx, sz], [sx, sxx, sxz], [sz, sxz, szz]];
      const B = [sy, sxy, szy];
      const det = A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1])
        - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0])
        + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
      if (Math.abs(det) > 1e-14) {
        const inv = m => {
          const d = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
            - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
            + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
          return [
            [(m[1][1] * m[2][2] - m[1][2] * m[2][1]) / d, (m[0][2] * m[2][1] - m[0][1] * m[2][2]) / d, (m[0][1] * m[1][2] - m[0][2] * m[1][1]) / d],
            [(m[1][2] * m[2][0] - m[1][0] * m[2][2]) / d, (m[0][0] * m[2][2] - m[0][2] * m[2][0]) / d, (m[0][2] * m[1][0] - m[0][0] * m[1][2]) / d],
            [(m[1][0] * m[2][1] - m[1][1] * m[2][0]) / d, (m[0][1] * m[2][0] - m[0][0] * m[2][1]) / d, (m[0][0] * m[1][1] - m[0][1] * m[1][0]) / d]
          ];
        };
        const Ai = inv(A);
        c0 = Ai[0][0] * B[0] + Ai[0][1] * B[1] + Ai[0][2] * B[2];
        cx = Ai[1][0] * B[0] + Ai[1][1] * B[1] + Ai[1][2] * B[2];
        cz = Ai[2][0] * B[0] + Ai[2][1] * B[1] + Ai[2][2] * B[2];
      }
    }
    return { p: V(x, c0 + cx * x + cz * z, z), n: V(-cx, 1, -cz).normalize(), F, L };
  }

  // --- closed-form two-bone IK --------------------------------------------
  function ik2(upperName, lowerName, a, b, target, pole) {
    const upper = bones[upperName], lower = bones[lowerName];
    const H = upper.getWorldPosition(new THREE.Vector3());
    const d = target.clone().sub(H);
    const L = d.length();
    if (L < 1e-6) return { ext: 0 };
    const u = d.clone().divideScalar(L);
    const Lc = Math.min(L, (a + b) * 0.9995);
    const cosA = clamp((a * a + Lc * Lc - b * b) / (2 * a * Lc), -1, 1);
    const alpha = Math.acos(cosA);
    let nrm = pole.clone().addScaledVector(u, -pole.dot(u));
    if (nrm.lengthSq() < 1e-8) nrm = V(0, 1, 0).addScaledVector(u, -u.y);
    nrm.normalize();
    const dir = u.clone().multiplyScalar(Math.cos(alpha)).addScaledVector(nrm, Math.sin(alpha)).normalize();
    const K = H.clone().addScaledVector(dir, a);
    aimVec(upper, H, K, nrm);
    aimVec(lower, K, K.clone().addScaledVector(target.clone().sub(K).normalize(), b), nrm);
    return { ext: L / (a + b), knee: K };
  }

  // --- pose builder -------------------------------------------------------
  function bake(name, P) {
    rig.position.set(0, 0, 0); rig.quaternion.identity();
    for (const b of LIMBS) bones[b].quaternion.copy(restL[b]);
    model.updateMatrixWorld(true);

    const boardQ = eulerQ(P.board.yaw || 0, P.board.pitch || 0, P.board.roll || 0);
    const boardP = V(...(P.board.p || [0, 0, 0]));
    const boardTopP = boardP.clone().add(V(0, deckTop, 0));

    rig.position.copy(V(...P.hip)).sub(restP.Hips);
    rig.updateMatrixWorld(true);
    applyDelta(bones.Hips, eulerQ(P.torso[0], P.torso[1], P.torso[2]));
    if (P.spine) P.spine.forEach((e, i) => { const b = bones[SPINES[i]]; if (b) localRot(b, e[0], e[1], e[2]); });
    if (P.head) localRot(bones.Head, P.head[0], P.head[1], P.head[2]);
    model.updateMatrixWorld(true);

    // foot targets: sole plane on the real deck / floor -> ankle + foot rotation
    const ft = {};
    for (const side of ['L', 'R']) {
      const spec = P.feet[side];
      let ank, q, plane = null, Fw = null;
      if (spec.surf === 'free') {
        const N0 = V(0, -1, 0);
        const F0 = V(Math.sin(rad(spec.sole[0])), 0, -Math.cos(rad(spec.sole[0])));
        const L0 = new THREE.Vector3().crossVectors(N0, F0).normalize();
        const qp = new THREE.Quaternion().setFromAxisAngle(L0, rad(spec.sole[1] || 0));
        let N = N0.clone().applyQuaternion(qp), F = F0.clone().applyQuaternion(qp);
        const qr = new THREE.Quaternion().setFromAxisAngle(F, rad(spec.sole[2] || 0));
        N.applyQuaternion(qr); F.applyQuaternion(qr);
        F.addScaledVector(N, -F.dot(N)).normalize();
        const Lx = new THREE.Vector3().crossVectors(N, F).normalize();
        q = basisPairQ(F, Lx, N, FOOT[side].f, FOOT[side].l, FOOT[side].n);
        ank = V(...spec.ank);
        Fw = F;
      } else {
        let Pw, Nw;
        if (spec.surf === 'deck') {
          const pl = deckPlane(spec.x || 0, spec.z, spec.ang, side);
          Pw = pl.p.clone().applyQuaternion(boardQ).add(boardTopP);
          Nw = pl.n.clone().applyQuaternion(boardQ).normalize();
          plane = { p: Pw, n: Nw };
        } else {
          Pw = V(spec.x, 0, spec.z);
          Nw = V(0, 1, 0);
          plane = { p: Pw, n: Nw };
        }
        const Fb = V(Math.sin(rad(spec.ang)), 0, -Math.cos(rad(spec.ang)));
        Fw = Fb.clone().applyQuaternion(boardQ);
        const N = Nw.clone().negate();
        const F = Fw.clone().addScaledVector(Nw, -Fw.dot(Nw)).normalize();
        const Lx = new THREE.Vector3().crossVectors(N, F).normalize();
        q = basisPairQ(F, Lx, N, FOOT[side].f, FOOT[side].l, FOOT[side].n);
        ank = Pw.clone().sub(FOOT[side].contact.clone().applyQuaternion(q));
      }
      ft[side] = { ank, q, plane, F: Fw };
    }

    // hips walk toward the ankles only if a leg cannot reach
    const hipTarget = rig.position.clone().add(restP.Hips);
    const legInfo = {};
    for (let iter = 0; iter < 12; iter++) {
      rig.position.copy(hipTarget).sub(restP.Hips);
      rig.updateMatrixWorld(true);
      model.updateMatrixWorld(true);
      const corr = new THREE.Vector3(); let bad = 0;
      for (const side of ['L', 'R']) {
        const H = bones[side === 'L' ? 'LeftUpLeg' : 'RightUpLeg'].getWorldPosition(new THREE.Vector3());
        const a = side === 'L' ? lThigh : rThigh, b = side === 'L' ? lShin : rShin;
        const L = H.distanceTo(ft[side].ank);
        legInfo[side] = { ext: +(L / (a + b)).toFixed(3) };
        if (L > (a + b) * 0.985) { corr.add(ft[side].ank.clone().sub(H).normalize().multiplyScalar(L - (a + b) * 0.985)); bad++; }
      }
      if (!bad) break;
      hipTarget.add(corr.divideScalar(bad));
    }
    rig.position.copy(hipTarget).sub(restP.Hips);
    rig.updateMatrixWorld(true);
    model.updateMatrixWorld(true);

    for (const side of ['L', 'R']) {
      const upName = side === 'L' ? 'LeftUpLeg' : 'RightUpLeg';
      const loName = side === 'L' ? 'LeftLeg' : 'RightLeg';
      const ftName = side === 'L' ? 'LeftFoot' : 'RightFoot';
      const spec = P.feet[side];
      const pole = spec.pole ? V(...spec.pole) : (P.knee ? V(...P.knee) : (ft[side].F ? ft[side].F.clone() : V(1, 0, 0)));
      ik2(upName, loName, side === 'L' ? lThigh : rThigh, side === 'L' ? lShin : rShin, ft[side].ank, pole);
      setWorldQ(bones[ftName], ft[side].q);
    }
    model.updateMatrixWorld(true);

    // arms
    const torsoQ = eulerQ(P.torso[0], P.torso[1], P.torso[2]);
    const chestUp = V(0, 1, 0).applyQuaternion(torsoQ);
    if (P.arms) {
      const bw = v => V(v[0], v[1], v[2]).applyQuaternion(torsoQ).normalize();
      for (const side of ['L', 'R']) {
        const up = side === 'L' ? 'LeftArm' : 'RightArm';
        const fa = side === 'L' ? 'LeftForeArm' : 'RightForeArm';
        const d = P.arms[side === 'L' ? 'l' : 'r'];
        aimDir(bones[up], bw(d.ua), chestUp, dirOf(restP[up].toArray(), restP[CHILD[up]].toArray()));
        aimDir(bones[fa], bw(d.fa), chestUp, dirOf(restP[fa].toArray(), restP[CHILD[fa]].toArray()));
      }
    }
    if (P.hands) {
      for (const side of ['L', 'R']) {
        const t = P.hands[side === 'L' ? 'l' : 'r'];
        if (!t) continue;
        const hp = P.handPole && P.handPole[side === 'L' ? 'l' : 'r'];
        const pole = hp ? V(...hp) : V(side === 'L' ? 0.8 : -0.8, -0.4, 0.3);
        ik2(side === 'L' ? 'LeftArm' : 'RightArm', side === 'L' ? 'LeftForeArm' : 'RightForeArm',
          side === 'L' ? lUpArm : rUpArm, side === 'L' ? lForeArm : rForeArm, V(...t), pole);
      }
    }
    relaxFingers();
    model.updateMatrixWorld(true);

    // --- measure: sole against the deck, footprint against the deck outline
    const invBoard = new THREE.Matrix4().compose(boardTopP, boardQ, V(1, 1, 1)).invert();
    const meas = {};
    for (const side of ['L', 'R']) {
      const bone = bones[side === 'L' ? 'LeftFoot' : 'RightFoot'];
      const bw = bone.matrixWorld;
      const sc = FOOT[side] ? FOOT[side].scale : 0.01;
      let dMin = Infinity, dMax = -Infinity;
      if (ft[side].plane) {
        for (const p of FOOT[side].soleLocal) {
          const w = p.clone().applyMatrix4(bw);
          const d = w.clone().sub(ft[side].plane.p).dot(ft[side].plane.n);
          if (d < dMin) dMin = d; if (d > dMax) dMax = d;
        }
      }
      let overTail = 0, overEdge = 0;
      if (FOOT[side]) {
        const F = FOOT[side].f, Lv = FOOT[side].l, C = FOOT[side].contact;
        const qw = bone.getWorldQuaternion(new THREE.Quaternion());
        const ank = bone.getWorldPosition(new THREE.Vector3());
        for (const a of [FOOT[side].shoe.a0, FOOT[side].shoe.a1]) {
          for (const b of [FOOT[side].shoe.b0, FOOT[side].shoe.b1]) {
            const local = C.clone().addScaledVector(F, a).addScaledVector(Lv, b);
            const w = local.clone().applyQuaternion(qw).add(ank);
            const bp = w.clone().applyMatrix4(invBoard);
            overTail = Math.max(overTail, Math.abs(bp.z) - DECK.L / 2);
            overEdge = Math.max(overEdge, Math.abs(bp.x) - deckHalfWidth(bp.z));
          }
        }
      }
      meas[side] = {
        gapMin: isFinite(dMin) ? +(dMin * 1000).toFixed(2) : null,
        gapMax: isFinite(dMax) ? +(dMax * 1000).toFixed(2) : null,
        overTail: +(overTail * 1000).toFixed(1),
        overEdge: +(overEdge * 1000).toFixed(1),
        ext: legInfo[side] ? legInfo[side].ext : null,
        ankle: ft[side].ank.toArray().map(v => +v.toFixed(3))
      };
    }

    const q = {};
    for (const b of LIMBS) q[b] = bones[b].quaternion.clone();
    const fp = { LeftFoot: bones.LeftFoot.position.clone(), RightFoot: bones.RightFoot.position.clone() };
    return { q, fp, rigQ: rig.quaternion.clone(), rigP: rig.position.clone(), boardP, boardQ, meas };
  }

  const baked = {}, gaps = {};
  for (const name in POSES) {
    const out = bake(name, POSES[name]);
    baked[name] = out;
    gaps[name] = out.meas;
  }

  const cur = {
    q: {}, fp: { LeftFoot: new THREE.Vector3(), RightFoot: new THREE.Vector3() },
    rigQ: new THREE.Quaternion(), rigP: new THREE.Vector3(), boardP: new THREE.Vector3(), boardQ: new THREE.Quaternion()
  };
  let target = baked.ride;
  for (const b of LIMBS) cur.q[b] = baked.ride.q[b].clone();
  cur.fp.LeftFoot.copy(baked.ride.fp.LeftFoot); cur.fp.RightFoot.copy(baked.ride.fp.RightFoot);
  cur.rigQ.copy(baked.ride.rigQ); cur.rigP.copy(baked.ride.rigP);
  cur.boardP.copy(baked.ride.boardP); cur.boardQ.copy(baked.ride.boardQ);

  function setPose(name) { if (!baked[name]) return false; target = baked[name]; return true; }
  function write() {
    rig.quaternion.copy(cur.rigQ); rig.position.copy(cur.rigP);
    for (const b of LIMBS) bones[b].quaternion.copy(cur.q[b]);
    bones.LeftFoot.position.copy(cur.fp.LeftFoot);
    bones.RightFoot.position.copy(cur.fp.RightFoot);
    return { boardP: cur.boardP, boardQ: cur.boardQ };
  }
  function snap() {
    for (const b of LIMBS) cur.q[b].copy(target.q[b]);
    cur.fp.LeftFoot.copy(target.fp.LeftFoot); cur.fp.RightFoot.copy(target.fp.RightFoot);
    cur.rigQ.copy(target.rigQ); cur.rigP.copy(target.rigP);
    cur.boardP.copy(target.boardP); cur.boardQ.copy(target.boardQ);
    return write();
  }
  function update(dt) {
    const k = 1 - Math.exp(-dt * 11);
    for (const b of LIMBS) cur.q[b].slerp(target.q[b], k);
    cur.fp.LeftFoot.lerp(target.fp.LeftFoot, k); cur.fp.RightFoot.lerp(target.fp.RightFoot, k);
    cur.rigQ.slerp(target.rigQ, k); cur.rigP.lerp(target.rigP, k);
    cur.boardP.lerp(target.boardP, k); cur.boardQ.slerp(target.boardQ, k);
    return write();
  }
  write();
  return {
    rig, model, bones, setPose, snap, update, LIMBS, baked, props, gaps, foot: FOOT,
    kLeg: (lThigh + lShin) / 0.68, lThigh, lShin, curl: () => 0, handInfo: () => null
  };
}
