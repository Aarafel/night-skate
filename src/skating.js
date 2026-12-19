// How Shadow and Eclipse skate. Nothing here is a recorded animation.
// 1. A table says where each foot is during one cycle.
// 2. The hips ride above the feet, and their height says how deep he crouches.
// 3. bendLeg() finds the hip and knee angles that put the foot there.
import * as THREE from '../vendor/three.module.min.js';
import { CONFIG } from './config.js';
import { onWater } from './course.js';
const { smoothstep, lerp, clamp } = THREE.MathUtils;
const PERIOD = CONFIG.motion.period; // seconds for one cycle: a left and a right stride

// The path of one foot. Lengths are parts of the leg length, measured from the hips.
// time: part of the cycle. out: to the side. back: behind him. up: above the road.
const FOOT = [
  // time, out, back, up
  [0.0, 0.52, 0.1, 0], // the push begins
  [0.09, 0.95, 0.24, 0], // the leg is long: end of the push
  [0.18, 0.88, 0.5, 0.2], // the foot leaves the road
  [0.28, 0.52, 0.74, 0.48], // it swings round behind him
  [0.4, 0.2, 0.62, 0.5], // and folds up, sole to the sky
  [0.5, 0.06, 0.1, 0.12],
  [0.56, 0.02, -0.16, 0], // it lands in front and takes his weight
  [0.72, 0.02, -0.06, 0], // the long glide
  [0.88, 0.1, 0.0, 0],
  [0.95, 0.27, 0.04, 0],
];
// Height of the hips during one stride: low at the push, high in the glide.
const HIPS = [
  [0, 0.7],
  [0.2, 0.74],
  [0.5, 0.86],
  [0.8, 0.82],
];
// Three gaits. He changes smoothly from one to the next as he gets faster.
const GAITS = {
  //       cruise, fast, blade
  rate: [0.85, 1, 1.12], // strides get quicker
  lean: [0.4, 0.72, 1.15], // the chest comes down
  low: [0, 0.05, 0.12], // the hips sink
  wide: [0.85, 1, 1.08], // the push goes further out
  long: [0.85, 1.05, 1.3], // and further back
  swing: [0.8, 1, 0.3], // arms swing across the body...
  sweep: [0, 0.1, 1], // ...and are swept back at full speed
  sway: [0.6, 0.75, 0.6], // width of his S-shaped path
};
// What is added while the player steers with A or D.
const CARVE = { rate: 1.75, hurry: 6, shift: 0.2, low: 0.06, wide: 0.15, roll: 0.2 };

export const paceOf = (speed) => smoothstep(speed, 25, 52);
const gait = (list, pace) => (pace < 0.5 ? lerp(list[0], list[1], pace * 2) : lerp(list[1], list[2], pace * 2 - 1));

// A smooth line through the rows of a table that repeats (cubic Hermite curve).
function curve(table, column, time) {
  const n = table.length;
  const at = (i) => table[((i % n) + n) % n][column];
  const when = (i) => table[((i % n) + n) % n][0] + Math.floor(i / n);
  let i = n - 1;
  while (i > 0 && table[i][0] > time) i--;
  const gap = when(i + 1) - when(i);
  const u = (time - when(i)) / gap;
  const slope = (k) => (at(k + 1) - at(k - 1)) / (when(k + 1) - when(k - 1));
  const a = 2 * u ** 3 - 3 * u ** 2 + 1;
  return a * at(i) + (1 - a) * at(i + 1) + gap * ((u ** 3 - 2 * u ** 2 + u) * slope(i) + (u ** 3 - u ** 2) * slope(i + 1));
}

// Two bones, one target. The law of cosines gives the knee angle.
// `out`, `back` and `down` are the way from the hip joint to the ankle.
const SPLAY = 0.172; // in the resting pose the legs already point this far outwards
function bendLeg([thigh, shin], out, back, down) {
  const side = Math.hypot(out, down);
  const reach = clamp(Math.hypot(side, back), Math.abs(thigh - shin) + 0.02, (thigh + shin) * 0.997);
  const knee = Math.acos(clamp((reach ** 2 - thigh ** 2 - shin ** 2) / (2 * thigh * shin), -1, 1));
  const hip = Math.atan2(back, side) - Math.atan2(shin * Math.sin(knee), thigh + shin * Math.cos(knee));
  return { hip, knee, spread: Math.atan2(out, down) - SPLAY };
}

// --- Rhythm, used by the rules ---
// Every half cycle is one stride. In odd strides the left leg pushes and he stands on the right one.
const strideOf = (p) => Math.floor((p.skate * 2) / PERIOD);
export function strideRate(p, steer) {
  // Going right needs a push from the left leg. A new key press hurries to that stride.
  if (steer && steer !== p.edgeSide) {
    p.edgeSide = steer;
    p.hurryTo = strideOf(p) + ((Math.abs(strideOf(p)) % 2 === 1) === (steer === 1) ? 0 : 1);
  }
  const hurry = strideOf(p) < p.hurryTo;
  const done = (p.skate * 2) / PERIOD - strideOf(p) > 0.6; // a short tap still finishes its push
  if (!steer && !hurry && done) p.edgeSide = 0;
  const rate = gait(GAITS.rate, paceOf(p.speed)) * (onWater() ? 1.12 : 1);
  return rate * (hurry ? CARVE.hurry : p.edgeSide ? CARVE.rate : 1);
}
// For the sparks: which push this is, and on which side (-1 left, 1 right).
export const lastPush = (p) => ({ id: strideOf(p), side: strideOf(p) % 2 ? -1 : 1, hard: p.edgeSide !== 0 });

// --- The pose of this moment ---
export function skate({ t, skateTime, skating, air, pace, state, progress, strike, kick, running, blend, pivot, spine, head, limbs }) {
  const cycle = (((skateTime / PERIOD) % 1) + 1) % 1;
  const angle = cycle * Math.PI * 2;
  const now = (list) => gait(list, pace);
  const on = skating ? 1 : 0;
  // His path on the road is a sine wave. The cosine is its slope: where he is heading.
  const path = on * Math.sin(angle - 0.3);
  const heading = on * Math.cos(angle - 0.3);
  // The arms and shoulders follow the legs a little later.
  const swing = (-on * Math.tanh(1.5 * Math.sin(angle - 0.45))) / Math.tanh(1.5);
  const carve = on * (state.carve || 0); // -1 going left, 1 going right
  const sharp = Math.abs(carve);
  const breathe = 0.025 * Math.sin(t * 2.7);

  const lean = skating ? now(GAITS.lean) + 0.06 * sharp + 0.07 * (1 - swing * swing) : air ? 0.23 : 0.18 + breathe;
  // Roll: into his own curves, and more into the turns of the player.
  const roll = CARVE.roll * carve - 0.13 * heading * (1 - 0.6 * sharp);

  pivot.position.y = 0; // start from the road: the model code lifts him until his lowest shoe touches it
  pivot.position.x += (now(GAITS.sway) * path * (1 - 0.4 * sharp) - pivot.position.x) * blend;
  if (!kick) pivot.rotation.y += (0.2 * heading * (1 - 0.6 * sharp) - pivot.rotation.y) * blend;
  pivot.rotation.z += (roll * 0.4 - pivot.rotation.z) * blend;
  spine(lean + 0.34 * Math.sin(Math.PI * Math.min(1, progress / 0.26)) - 0.35 * strike, -0.36 * swing * (1 - 0.5 * now(GAITS.sweep)), roll * 0.6);
  // The head stays level and looks down the road.
  head(-0.12 - 0.8 * lean, 0.3 * swing * (1 - 0.5 * now(GAITS.sweep)) - 0.12 * carve, -roll);

  const low = now(GAITS.low) + CARVE.low * sharp;
  const hips = skating ? curve(HIPS, 1, (cycle * 2) % 1) - low : 0.95 + breathe * 0.3;
  for (const l of limbs) {
    const s = l.side; // 1 is his left leg, -1 his right leg
    const size = l.leg[0] + l.leg[1];
    const time = (cycle + (s === 1 ? 0.5 : 0)) % 1; // the legs are half a cycle apart
    if (air) {
      l.thigh(-0.48 + s * 0.38, 0, s * 0.15);
      l.knee(0.93, 0, 0);
      l.ankle(-0.2, -s * 0.12, -s * 0.12);
    } else {
      const up = skating ? curve(FOOT, 3, time) : 0;
      const push = skating ? smoothstep(time, 0, 0.09) * (1 - smoothstep(time, 0.3, 0.5)) : 0;
      let out = skating ? curve(FOOT, 1, time) * (1 + (now(GAITS.wide) - 1 + CARVE.wide * sharp) * push) : 0.26;
      const back = skating ? curve(FOOT, 2, time) * now(GAITS.long) : -0.04 * s;
      out += s * CARVE.shift * carve; // in a turn his feet swing out from under him
      const { hip, knee, spread } = bendLeg(l.leg, (out - 0.1) * size, back * size, (hips - Math.max(0, up)) * size);
      l.thigh(hip, 0, s * spread);
      l.knee(knee, 0, 0);
      // A foot on the road stays flat. A lifted foot tips over and shows its sole.
      const tip = smoothstep(up, 0.03, 0.3);
      l.ankle(-(hip + knee) + 1.35 * tip, -s * (0.1 + 0.3 * push * (1 - tip)), -s * (spread + SPLAY) * 0.8 * (1 - 0.6 * tip));
    }
    if (skating) {
      const reach = 0.5 - 0.5 * s * swing; // 0: across the chest, 1: out wide
      const big = now(GAITS.swing);
      const swept = now(GAITS.sweep);
      const x = lerp(-0.45, 0.2, reach) + lerp(-0.75, 0.35, reach) * big;
      const z = 0.3 + 0.75 * reach * big;
      l.arm(lerp(x, 0.72 + 0.35 * (reach - 0.5), swept), -0.3 * s * reach * big, s * lerp(z, 0.42 + 0.25 * reach, swept) - roll * 0.5);
      l.elbow(lerp(-1.05 + 0.85 * reach, -0.15, swept), 0, s * 0.12);
      l.wrist(-0.12, 0, s * 0.22 * reach);
    } else {
      l.arm(air ? 0.17 : 0.05 + 0.14 * s, 0, s * (air ? 0.69 : 0.13));
      l.elbow(air ? -0.11 : -0.69, 0, -s * 0.08);
      l.wrist(-0.12, 0, -s * 0.065);
    }
    const curl = kick ? 0.96 : running || air ? 0.16 : 0.55;
    l.fingers.forEach(([base, middle, tip], index) => {
      base((index - 1.5) * (running ? 0.125 : 0.033), 0, -s * curl * 0.89);
      middle(0, 0, -s * curl * 1.18);
      tip(0, 0, -s * curl * 0.8);
    });
  }
}
