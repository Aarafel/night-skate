// ALPHA, the style of the first version of the game. The legs follow one sine wave.
import * as THREE from '../vendor/three.module.min.js';
const motion = { lean: 25, twist: 15, period: 1.3, sway: 0.46, bank: 0.19, arm: 0.66, spread: 0.79, kick: 0.68, crouch: 0.42, compression: 1.28 };

// The strides only depend on his speed, not on the steering.
export const strideRate = (p) => {
  p.edgeSide = 0;
  return 0.76 + p.speed * 0.014;
};
const strideOf = (p) => Math.floor((p.skate * 2) / motion.period);
export const lastPush = (p) => ({ id: strideOf(p), side: strideOf(p) % 2 ? -1 : 1, hard: false });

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
  const stroke = (a) => -Math.tanh(2.2 * Math.sin(a)) / Math.tanh(2.2);
  const stride = skating ? stroke(phase) : 0;
  const arms = skating ? stroke(phase - 0.18) * (1 - 0.48 * pace) : 0;
  const transfer = 1 - stride * stride;
  const roll = skating ? Math.tanh(1.6 * Math.sin(phase - 0.09)) / 0.922 : 0;
  const glideSway = glide ? Math.sin(t * 5.2) : 0;
  const breathe = Math.sin(t * 2.7);
  const lean = glide
    ? 0.49
    : air
      ? 0.23
      : skating
        ? THREE.MathUtils.degToRad(motion.lean) +
          0.29 * pace +
          0.22 * land +
          0.09 * (1 - THREE.MathUtils.smoothstep(state.speed || 0, 0, 16))
        : 0.18 + 0.025 * breathe;
  const twist = THREE.MathUtils.degToRad(motion.twist);
  const brake = Math.sin((Math.PI * (state.brake || 0)) / 0.26);
  const bank = skating ? (motion.bank + 0.1) * turn - 0.14 * roll : 0;
  const sway = skating ? motion.sway * roll : 0;
  pivot.position.x += (sway - pivot.position.x) * blend;
  pivot.position.y = 0;
  if (!kick)
    pivot.rotation.y += ((skating ? 0.24 * Math.cos(phase) * transfer : 0) - pivot.rotation.y) * blend;
  pivot.rotation.z += (bank * 0.35 - pivot.rotation.z) * blend;
  if (!kick) pivot.rotation.y += 0.85 * brake * blend;
  spine(
    lean +
      0.34 * Math.sin(Math.PI * Math.min(1, progress / 0.26)) -
      0.35 * strike +
      (skating ? 0.48 * transfer : 0),
    -twist * arms + (skating ? 0.32 * Math.cos(phase) * transfer : 0),
    bank * 0.65 + 0.04 * glideSway,
  );
  head(
    -0.12 - 0.76 * lean + (skating ? 0.17 * transfer : 0),
    twist * arms * 0.78 + 0.23 * steer,
    -0.65 * bank,
  );
  for (const l of limbs) {
    const s = l.side;
    const push = Math.max(0, s * stride);
    const load = Math.max(0, -s * stride);
    const reach = 0.5 - 0.5 * s * arms;
    const drive = skating ? Math.max(0, -s * Math.cos(phase)) * transfer : 0;
    const flex = 0.55 * brake + land * 0.72 + 0.32 * Math.max(0, s * turn);
    const knee = air
      ? 0.93
      : skating
        ? 0.48 + motion.compression * transfer + 0.78 * push - 0.89 * drive
        : motion.crouch + 0.03 * breathe;
    const thigh = air
      ? -0.48 + s * (0.38 + 0.12 * glideSway)
      : skating
        ? -0.32 - 0.58 * transfer + (motion.kick + 0.32) * push - 0.09 * load + 0.52 * drive
        : -0.55 * knee + s * 0.105;
    const spread = air ? 0.15 : skating ? 0.39 * push - 0.16 * load + 0.91 * drive : 0.12;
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
      l.arm(
        -0.99 * pace + -1.18 + (1.18 + motion.arm) * reach,
        -0.36 * s * reach,
        s * (0.32 + motion.spread * reach) - bank,
      );
      l.elbow(-0.98 + 0.77 * reach, 0, s * 0.15);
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
