import * as THREE from '../vendor/three.module.min.js';
import { CONFIG } from './config.js';
import { onWater } from './course.js';
const motion = CONFIG.motion;
export function cadence(body) {
  const pace = THREE.MathUtils.smoothstep(body.speed, CONFIG.cadence.from, CONFIG.cadence.to);
  return (
    (body.superTime ? 1.15 : 1) *
    (1 + pace * CONFIG.cadence.gain + (onWater() ? CONFIG.cadence.water : 0))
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
  // Steering: he stops stepping, sinks low over both skates and leans forward.
  const carve = skating ? Math.min(1, Math.abs(turn)) : 0;
  const stroke = (a) => -Math.tanh(2.2 * Math.sin(a)) / Math.tanh(2.2);
  const stride = skating ? stroke(phase) * (1 - 0.6 * carve) : 0;
  const back = Math.max(pace, 0.9 * carve); // Both arms sweep back with speed and in turns.
  const arms = skating ? stroke(phase - 0.18) * (1 - 0.48 * back) * (1 - 0.5 * carve) : 0;
  const transfer = 1 - stride * stride;
  const roll = skating ? Math.tanh(1.6 * Math.sin(phase - 0.09)) / 0.922 * (1 - 0.7 * carve) : 0;
  const glideSway = glide ? Math.sin(t * 5.2) : 0;
  const breathe = Math.sin(t * 2.7);
  const lean = glide
    ? 0.49
    : air
      ? 0.23
      : skating
        ? THREE.MathUtils.degToRad(motion.lean) +
          0.4 * pace +
          0.22 * land +
          0.2 * carve +
          0.09 * (1 - THREE.MathUtils.smoothstep(state.speed || 0, 0, 16))
        : 0.18 + 0.025 * breathe;
  const twist = THREE.MathUtils.degToRad(motion.twist);
  const brake = Math.sin((Math.PI * (state.brake || 0)) / 0.26);
  const bank = skating ? 0.1 * turn - 0.14 * roll : 0;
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
    const drive = skating ? Math.max(0, -s * Math.cos(phase)) * transfer * (1 - 0.65 * carve) : 0;
    const flex = 0.55 * brake + land * 0.72 + (state.water ? 0.45 : 0.25) * carve; // On water he goes deeper.
    const knee = air
      ? 0.93
      : skating
        ? 0.3 + 0.35 * pace + motion.compression * transfer + (1.1 - 0.2 * pace) * push - 0.89 * drive
        : motion.crouch + 0.03 * breathe;
    const thigh = air
      ? -0.48 + s * (0.38 + 0.12 * glideSway)
      : skating
        ? -0.2 - 0.25 * pace - 0.58 * transfer + (motion.kick + 0.2 + 0.25 * pace) * push - 0.04 * load + 0.52 * drive
        : -0.55 * knee + s * 0.105;
    const spread = air ? 0.15 : skating ? 0.3 * push - 0.13 * load + 1.08 * drive : 0.12;
    {
      l.thigh(thigh - flex * 0.54, 0.13 * turn, s * (spread + 0.1 * carve));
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
