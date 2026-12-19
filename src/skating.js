import * as THREE from '../vendor/three.module.min.js';
import { CONFIG } from './config.js';
import { onWater } from './course.js';
const motion = CONFIG.motion;

// Skating styles. Press 1 to 4 in the game to compare them.
// hold: how long he glides on one skate. dip: how deep he ducks when he changes legs.
// twist: how far hips and chest turn with each step. sweep: how far the free leg swings out
// before it folds up. Pairs are [at low speed, at full speed].
const STYLES = [
  { name: 'CLASSIC', rate: 1, gain: 0.43, hold: 2.2, lean: [0.297, 0.697], dip: 0.48, twist: 1, knee: [0.3, 0.65], thigh: [-0.2, -0.45], fold: [1.1, 0.9], behind: [0.88, 1.13], sweep: 0, cross: 1, arms: 1, sway: 0.74 },
  { name: 'SHADOW', rate: 1.14, gain: 0.14, hold: 4.2, lean: [0.26, 0.4], dip: 0.72, twist: 0.2, knee: [0.16, 0.26], thigh: [-0.1, -0.18], fold: [1.3, 1.3], behind: [0.8, 0.86], sweep: 0.75, cross: 0.3, arms: 0.3, sway: 0.55 },
  { name: 'SPEED SKATER', rate: 0.98, gain: 0.22, hold: 2.6, lean: [0.75, 0.98], dip: 0.2, twist: 0.35, knee: [0.95, 1.1], thigh: [-0.85, -0.95], fold: [0.55, 0.45], behind: [0.95, 1.05], sweep: 1.15, cross: 0.4, arms: 0.75, sway: 0.7 },
];
// Style 4 starts like style 2 and drops into style 3 as he gets faster.
const MIXED = { name: 'MIXED', mix: true };
let chosen = 0;
export function chooseStyle(i) {
  chosen = i;
  return (STYLES[i] || MIXED).name;
}
const mixed = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => mixed(v, b[i], k)) : typeof a === 'number' ? a + (b - a) * k : a);
function styleAt(pace) {
  if (STYLES[chosen]) return STYLES[chosen];
  const k = THREE.MathUtils.smoothstep(pace, 0.45, 1) * 0.75, out = {};
  for (const key in STYLES[1]) out[key] = mixed(STYLES[1][key], STYLES[2][key], k);
  return out;
}
export const bodyTwist = () => (STYLES[chosen] || STYLES[1]).twist;
export function cadence(body) {
  const pace = THREE.MathUtils.smoothstep(body.speed, CONFIG.cadence.from, CONFIG.cadence.to);
  return (
    (body.superTime ? 1.15 : 1) *
    styleAt(pace).rate *
    (1 + pace * styleAt(pace).gain + (onWater() ? CONFIG.cadence.water : 0))
  );
}
export function skate({
  t,
  skateTime,
  skating,
  air,
  glide,
  pace,
  turn,
  steer,
  state,
  land,
  progress,
  strike,
  kick,
  running,
  blend,
  pivot,
  spine,
  head,
  limbs,
}) {
  // Hold one skate under the hips while the other folds up. Shift
  // shoulders a few frames later so the leading leg initiates each turn.
  const phase = (skateTime * Math.PI * 2) / motion.period;
  // Compress at the exchange, hold over one skate until the next push.
  const style = styleAt(pace), at = ([slow, fast]) => slow + (fast - slow) * pace;
  const stroke = (a) => -Math.tanh(style.hold * Math.sin(a)) / Math.tanh(style.hold);
  const stride = skating ? stroke(phase) : 0;
  const arms = skating ? stroke(phase - 0.18) * (1 - 0.48 * pace * style.arms) : 0;
  const transfer = 1 - stride * stride;
  const since = (((phase / Math.PI) % 1) + 1) % 1; // 0 right after changing legs, 1 before the next change
  const sweep = skating ? style.sweep * (1 - THREE.MathUtils.smoothstep(since, 0.18, 0.5)) : 0;
  const roll = skating ? Math.tanh(1.6 * Math.sin(phase - 0.09)) / 0.922 : 0;
  const glideSway = glide ? Math.sin(t * 5.2) : 0;
  const breathe = Math.sin(t * 2.7);
  const lean = glide
    ? 0.49
    : air
      ? 0.23
      : skating
        ? at(style.lean) +
          0.22 * land +
          0.09 * (1 - THREE.MathUtils.smoothstep(state.speed || 0, 0, 16))
        : 0.18 + 0.025 * breathe;
  const twist = THREE.MathUtils.degToRad(motion.twist);
  const brake = Math.sin((Math.PI * (state.brake || 0)) / 0.26);
  const bank = skating ? (motion.bank + 0.1) * turn - 0.14 * roll : 0;
  const sway = skating ? style.sway * roll : 0;
  pivot.position.x += (sway - pivot.position.x) * blend;
  pivot.position.y = 0;
  if (!kick)
    pivot.rotation.y += ((skating ? 0.24 * style.twist * Math.cos(phase) * transfer : 0) - pivot.rotation.y) * blend;
  pivot.rotation.z += (bank * 0.35 - pivot.rotation.z) * blend;
  if (!kick) pivot.rotation.y += 0.85 * brake * blend;
  spine(
    lean +
      0.34 * Math.sin(Math.PI * Math.min(1, progress / 0.26)) -
      0.35 * strike +
      (skating ? style.dip * transfer : 0),
    -twist * style.twist * arms + (skating ? 0.32 * style.twist * Math.cos(phase) * transfer : 0),
    bank * 0.65 + 0.04 * glideSway,
  );
  head(
    -0.12 - 0.76 * lean + (skating ? 0.17 * transfer : 0),
    twist * style.twist * arms * 0.78 + 0.23 * style.twist * steer,
    -0.65 * bank,
  );
  for (const l of limbs) {
    const s = l.side;
    const push = Math.max(0, s * stride);
    const load = Math.max(0, -s * stride);
    const reach = 0.5 - 0.5 * s * arms;
    const drive = skating ? Math.max(0, -s * Math.cos(phase)) * transfer * style.cross : 0;
    const out = push * sweep; // the free leg is still swinging out to the side
    const flex = 0.55 * brake + land * 0.72 + 0.32 * Math.max(0, s * turn);
    const knee = air
      ? 0.93
      : skating
        ? at(style.knee) + motion.compression * transfer + at(style.fold) * push - 0.89 * drive - 0.95 * out
        : motion.crouch + 0.03 * breathe;
    const thigh = air
      ? -0.48 + s * (0.38 + 0.12 * glideSway)
      : skating
        ? at(style.thigh) - 0.58 * transfer + at(style.behind) * push - 0.04 * load + 0.52 * drive - 0.25 * out
        : -0.55 * knee + s * 0.105;
    const spread = air ? 0.15 : skating ? 0.3 * push - 0.13 * load + 1.08 * drive + 0.7 * out : 0.12;
    {
      l.thigh(thigh - flex * 0.54, 0.13 * turn, s * spread - 0.12 * turn);
      l.knee(knee + flex, 0, 0);
      // The supporting sole stays level. The raised sole faces the chase camera.
      l.ankle(
        air ? -0.2 : -(thigh + knee + 0.46 * flex) + 1.66 * push + 0.61 * drive,
        -s * (0.12 + 0.11 * load),
        -s * spread * 0.8,
      );
    }
    if (glide) {
      l.arm(-lean + 0.28 + 0.1 * s * glideSway, 0, s * (1.21 + 0.08 * glideSway));
      l.elbow(-0.16, 0, 0);
    } else if (skating) {
      // One arm swings out wide for balance while the other crosses in front.
      // At high speed both arms sweep back, like a speed skater at full pace.
      const back = pace * style.arms;
      const front = -0.95 + 0.75 * back;
      const wide = 0.1 + 0.95 * back;
      l.arm(
        THREE.MathUtils.lerp(front, wide, reach),
        -0.36 * s * reach,
        s * (0.3 + (motion.spread - 0.45 * back) * reach) - bank,
      );
      l.elbow(-1.05 + 0.85 * reach + 0.3 * back * (1 - reach), 0, s * 0.15);
    } else {
      l.arm(air ? 0.17 : 0.05 + 0.14 * s, 0, s * (air ? 0.69 : 0.13));
      l.elbow(air ? -0.11 : -0.69, 0, -s * 0.08);
    }
    l.wrist(-0.12, 0, s * (skating ? 0.22 * reach : -0.065));
    const curl = kick ? 0.96 : running || air ? 0.16 : 0.55;
    l.fingers.forEach(([base, middle, tip], index) => {
      base((index - 1.5) * (running ? 0.125 : 0.033), 0, -s * curl * 0.89);
      middle(0, 0, -s * curl * 1.18);
      tip(0, 0, -s * curl * 0.8);
    });
  }
}
