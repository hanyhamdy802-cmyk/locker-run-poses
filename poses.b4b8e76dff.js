// LOCKER RUN rider v11 - pose data.
//
// Frame: rig-local, +Y up, board long axis Z (nose -Z, tail +Z), rider chest faces +X.
//   hip    Hips-bone world position (metres, board ground origin at [0,0,0])
//   torso  [yaw, pitch, roll] degrees, YXZ, applied to the Hips
//   head   [yaw, pitch, roll] degrees, local on the Head bone (negative yaw looks
//          down the street, i.e. away from the chest, which is how a rider looks)
//   spine  up to three [yaw, pitch, roll] bends on Spine, Spine01, Spine02
//   feet   deck:   { surf:'deck', x, z, ang }   ang = deg from the nose toward +X
//          ground: { surf:'ground', x, z, ang }
//          free:   { surf:'free', ank:[x,y,z], sole:[ang,pitch,roll], pole:[x,y,z] }
//   arms   chest-frame directions: X = rider's left, Y = up, Z = chest forward
//   hands  optional world wrist targets (2-bone arm IK)
//   board  { p:[x,y,z] wheel-contact point, yaw, pitch, roll }

const ARM = {
  ride: { l: { ua: [0.44, -0.86, 0.05], fa: [0.36, -0.92, 0.1] }, r: { ua: [-0.44, -0.86, 0.05], fa: [-0.36, -0.92, 0.1] } },
  leanL: { l: { ua: [0.8, -0.52, 0.1], fa: [0.72, -0.66, 0.18] }, r: { ua: [-0.58, -0.72, 0.22], fa: [-0.34, -0.9, 0.26] } },
  leanR: { l: { ua: [0.58, -0.72, 0.22], fa: [0.34, -0.9, 0.26] }, r: { ua: [-0.8, -0.52, 0.1], fa: [-0.72, -0.66, 0.18] } },
  slide: { l: { ua: [0.2, -0.96, -0.16], fa: [0.16, -0.98, -0.08] }, r: { ua: [-0.62, -0.66, 0.2], fa: [-0.7, -0.5, 0.14] } },
  ollie: { l: { ua: [0.46, -0.5, 0.3], fa: [0.3, -0.2, 0.55] }, r: { ua: [-0.46, -0.5, 0.3], fa: [-0.3, -0.2, 0.55] } },
  high: { l: { ua: [0.62, 0.26, 0.44], fa: [0.48, -0.12, 0.76] }, r: { ua: [-0.62, 0.26, 0.44], fa: [-0.48, -0.12, 0.76] } },
  push: { l: { ua: [0.34, -0.90, 0.10], fa: [0.22, -0.96, 0.12] }, r: { ua: [-0.40, -0.80, -0.20], fa: [-0.30, -0.88, -0.24] } },
  idle: { l: { ua: [0.3, -0.94, 0.05], fa: [0.2, -0.97, 0.08] }, r: { ua: [-0.3, -0.94, 0.05], fa: [-0.2, -0.97, 0.08] } },
  getup: { l: { ua: [0.4, -0.86, 0.28], fa: [0.28, -0.95, 0.2] }, r: { ua: [-0.5, -0.8, 0.2], fa: [-0.4, -0.9, 0.1] } }
};

const DECK_STANCE = { L: { surf: 'deck', x: 0.0, z: -0.105, ang: 24 }, R: { surf: 'deck', x: 0.0, z: 0.235, ang: 34 } };
const stance = () => ({ L: { ...DECK_STANCE.L }, R: { ...DECK_STANCE.R } });

export const POSES = {
  ride: {
    hip: [0.0, 0.88, 0.065], torso: [125, 11, 0], head: [-32, -4, 0],
    feet: stance(), arms: ARM.ride, board: { p: [0, 0, 0], yaw: 0 }
  },
  leanL: {
    hip: [-0.02, 0.86, 0.13], torso: [124, 8, -13], head: [-46, 46, -4],
    feet: stance(), arms: ARM.leanL, board: { p: [0, 0, 0], yaw: 0 }
  },
  leanR: {
    hip: [0.02, 0.86, 0.14], torso: [126, 6, 13], head: [-48, 4, 4],
    feet: stance(), arms: ARM.leanR, board: { p: [0, 0, 0], yaw: 0 }
  },
  // powerslide: board turned hard across the travel line and up on its edge,
  // hips back behind the tail, chest dropped to the front knee, trailing hand
  // hanging low next to the deck, head down the street
  slide: {
    hip: [0.10, 0.58, 0.30], torso: [145, 46, 0], head: [-46, -8, 0],
    feet: stance(), arms: ARM.slide, hands: { r: [-0.02, 0.17, 0.34] },
    board: { p: [0, 0, 0], yaw: 76, roll: -8 }
  },
  ollie: {
    hip: [0.0, 1.19, 0.075], torso: [125, 14, 0], head: [-38, -4, 0],
    feet: stance(), arms: ARM.ollie, board: { p: [0, 0.30, 0], yaw: 0, pitch: 12 }
  },
  high: {
    hip: [0.0, 1.66, 0.075], torso: [125, 8, 0], head: [-34, -18, 0],
    feet: stance(), arms: ARM.high, board: { p: [0, 0.66, 0], yaw: 0, pitch: 16 }
  },
  push: {
    hip: [0.03, 0.87, 0.09], torso: [125, 28, 0], head: [-30, -14, 0],
    feet: { L: { surf: 'deck', x: 0.0, z: -0.06, ang: 28 }, R: { surf: 'ground', x: 0.21, z: 0.40, ang: 62 } },
    arms: ARM.push, board: { p: [0, 0, 0.02], yaw: 0 }
  },
  idle: {
    hip: [0.0, 0.96, 0.07], torso: [118, 3, 0], head: [-44, 12, 0],
    feet: { L: { surf: 'deck', x: 0.0, z: -0.05, ang: 26 }, R: { surf: 'deck', x: 0.0, z: 0.18, ang: 34 } },
    arms: ARM.idle, board: { p: [0, 0, 0], yaw: 0 }
  },
  // face down, head up, weight on both hands, both legs trailing back along the
  // floor with both shoes flat on it, board flat and clear of the hands
  crash: {
    hip: [0.02, 0.17, 0.02], torso: [110, 88, 10], head: [-14, -60, 0],
    spine: [[0, 0, 6], [0, 0, 5], [0, 0, 4]],
    feet: {
      L: { surf: 'free', ank: [-0.79, 0.065, -0.19], sole: [272, -8, 100], pole: [0, -1, 0] },
      R: { surf: 'free', ank: [-0.77, 0.065, 0.17], sole: [272, -8, 78], pole: [0, -1, 0] }
    },
    hands: { l: [0.40, 0.05, -0.66], r: [0.38, 0.05, 0.62] },
    handPole: { l: [0, 0.2, -1], r: [0, 0.2, 1] },
    board: { p: [-0.15, 0, -0.62], yaw: 88 }
  },
  // rear knee on the floor with shin and thigh showing, front foot planted flat,
  // right hand pressing the grip tape, board beside him and ahead, not under him
  getup: {
    hip: [-0.06, 0.34, 0.06], torso: [150, 52, 0], head: [-34, -42, 0],
    spine: [[0, 6, 0], [0, 5, 0], [0, 3, 0]],
    feet: {
      L: { surf: 'ground', x: -0.16, z: -0.32, ang: 8 },
      R: { surf: 'ground', x: 0.02, z: 0.46, ang: 190, pole: [0, -1, 0.35] }
    },
    arms: ARM.getup, hands: { r: [0.32, 0.19, -0.36] },
    board: { p: [0.32, 0, -0.36], yaw: 28 }
  }
};
