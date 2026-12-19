import * as THREE from '../vendor/three.module.min.js';
import { CONFIG } from './config.js';
import { onWater } from './course.js';
const motion = CONFIG.motion;

// How Shadow skates. Pairs are [at low speed, at full speed]. Angles are in radians.
const style = {
  rate: 0.92, gain: 0.3, // how quickly he steps, and how much speed adds to it
  hold: 4.5, // how long he glides on one skate before he changes legs
  lean: [0.4, 0.82], // how far he leans forward
  tilt: 0.2, // how far he leans into each curve of his path
  steer: 0.17, // how far he turns towards where the path goes
  dip: 0.5, // how deep he ducks when he changes legs
  gather: 0.3, // how far he sinks just before the next push
  twist: 0.2, shoulders: 1.5, // how far the hips and the shoulders turn with each step
  sway: 0.85, // how wide his S-shaped path is
  knee: [0.42, 0.5], thigh: [-0.3, -0.36], // the leg he stands on
  fold: [1.35, 0.95], behind: [0.8, 0.86], // the free leg folds up behind him
  sweep: 1, until: [0.5, 0.9], // first the free leg stretches out, and when that ends
  stretch: 1.5, push: 0.62, side: [0.34, 0.6], // how straight, how far back and how wide it stretches
  forward: -1.35, backward: 0.6, // how far the arms swing
  cross: 0.3, arms: 0.45, // feet at the change of legs, arms sweeping back with speed
};
// Side pushes, while the player steers with A or D. One leg shoots out wide and straight
// while the other knee bends deep and carries his weight. Then they change places.
const sideways = {
  steps: [2.2, 2.9], // steps per second
  spread: [1, 1.25], // how wide the straight leg goes
  crouch: [1.5, 1.95], // how deep the other knee bends
  lean: [0.5, 0.9], bank: 0.16, // forward, and into the turn
  hips: 0.5, // how far the hips move over the bent leg
};
export const sideSteps = (speed) => {
  const pace = THREE.MathUtils.smoothstep(speed, 25, 52);
  return sideways.steps[0] + (sideways.steps[1] - sideways.steps[0]) * pace;
};
// Counts his pushes and tells on which side the pushing foot is (-1 left, 1 right).
export function lastPush(p) {
  if (p.edgeSide) {
    const n = Math.floor(p.edge + 0.7);
    return { id: 'side' + p.edgeSide + n, side: n % 2 ? -p.edgeSide : p.edgeSide, hard: true };
  }
  const n = Math.floor((p.skate * 2) / motion.period);
  return { id: 'step' + n, side: n % 2 ? -1 : 1, hard: false };
}
export const bodyTwist = style.twist;

export function cadence(body) {
  const pace = THREE.MathUtils.smoothstep(body.speed, CONFIG.cadence.from, CONFIG.cadence.to);
  return (
    (body.superTime ? 1.15 : 1) *
    style.rate *
    (1 + pace * style.gain + (onWater() ? CONFIG.cadence.water : 0))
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
  const at = ([slow, fast]) => slow + (fast - slow) * pace;
  const stroke = (a) => -Math.tanh(style.hold * Math.sin(a)) / Math.tanh(style.hold);
  const stride = skating ? stroke(phase) : 0;
  // Side push: `side` grows from 0 to 1 when the player steers. `to` is the side he goes to
  // (1 is his left). `wave` is 1 while the leading leg is out and -1 while the other one pushes.
  const side = skating ? Math.min(1, Math.abs(state.carve || 0)) : 0;
  const to = -Math.sign(state.carve || 0);
  const wave = Math.tanh(1.5 * Math.cos(Math.PI * (state.edge || 0))) / Math.tanh(1.5);
  const mix = (a, b) => a + (b - a) * side;
  const arms = skating ? mix(stroke(phase - 0.18) * (1 - 0.48 * pace * style.arms), to * wave) : 0;
  const transfer = 1 - stride * stride;
  const since = (((phase / Math.PI) % 1) + 1) % 1; // 0 right after changing legs, 1 before the next change
  const sweep = skating ? style.sweep * (1 - THREE.MathUtils.smoothstep(since, ...style.until)) : 0;
  // His path is a sine wave, so he draws an S on the road. The cosine is its slope:
  // where he is heading. He turns and leans that way.
  const path = skating ? Math.sin(phase - 0.35) : 0;
  const heading = skating ? Math.cos(phase - 0.35) : 0;
  const gather = skating ? style.gather * THREE.MathUtils.smoothstep(since, 0.68, 0.97) * (1 - transfer) : 0;
  const glideSway = glide ? Math.sin(t * 5.2) : 0;
  const breathe = Math.sin(t * 2.7);
  const upright = glide
    ? 0.49
    : air
      ? 0.23
      : skating
        ? at(style.lean) +
          0.22 * land +
          0.09 * (1 - THREE.MathUtils.smoothstep(state.speed || 0, 0, 16))
        : 0.18 + 0.025 * breathe;
  const lean = mix(upright, at(sideways.lean));
  const twist = THREE.MathUtils.degToRad(motion.twist);
  const brake = Math.sin((Math.PI * (state.brake || 0)) / 0.26);
  const calm = 1 - side; // the glide makes way for the side push
  const bank = skating ? mix(-style.tilt * heading, -sideways.bank * to) : 0;
  const sway = skating ? mix(style.sway * path, -sideways.hips * to * wave) : 0;
  pivot.position.x += (sway - pivot.position.x) * blend;
  pivot.position.y = 0;
  if (!kick)
    pivot.rotation.y += (style.steer * calm * heading - pivot.rotation.y) * blend;
  pivot.rotation.z += (bank * 0.35 - pivot.rotation.z) * blend;
  if (!kick) pivot.rotation.y += 0.85 * brake * blend;
  spine(
    lean +
      0.34 * Math.sin(Math.PI * Math.min(1, progress / 0.26)) -
      0.35 * strike +
      (skating ? calm * (style.dip * transfer + 0.4 * gather) : 0),
    -twist * style.shoulders * arms + (skating ? 0.32 * style.twist * Math.cos(phase) * transfer : 0),
    bank * 0.65 + 0.04 * glideSway,
  );
  head(
    -0.12 - 0.76 * lean + (skating ? 0.17 * calm * transfer : 0),
    twist * style.shoulders * arms * 0.78 + 0.23 * style.twist * steer,
    -mix(0.65, 1) * bank, // the head stays level
  );
  for (const l of limbs) {
    const s = l.side;
    const push = Math.max(0, s * stride);
    const load = Math.max(0, -s * stride);
    const reach = 0.5 - 0.5 * s * arms;
    const drive = skating ? Math.max(0, -s * Math.cos(phase)) * transfer * style.cross : 0;
    const out = push * sweep; // the free leg is still swinging out to the side
    const flex = 0.55 * brake + land * 0.72;
    let knee = air
      ? 0.93
      : skating
        ? at(style.knee) + gather * (1 - push) + motion.compression * transfer + at(style.fold) * push - 0.89 * drive - style.stretch * out
        : motion.crouch + 0.03 * breathe;
    let thigh = air
      ? -0.48 + s * (0.38 + 0.12 * glideSway)
      : skating
        ? at(style.thigh) - 0.6 * gather * (1 - push) - 0.58 * transfer + at(style.behind) * push - 0.04 * load + 0.52 * drive + style.push * out
        : -0.55 * knee + s * 0.105;
    let spread = air ? 0.15 : skating ? 0.3 * push - 0.13 * load + 1.08 * drive + at(style.side) * out : 0.12;
    let lift = 1.66 * push + 0.61 * drive;
    if (side) {
      const wide = Math.max(0, s * to * wave); // this leg is stretched out
      const bent = Math.max(0, -s * to * wave); // this leg carries him
      const change = 1 - wave * wave; // feet close together
      const pull = s === to ? 0 : Math.max(0, -Math.sin(Math.PI * state.edge)); // the pushing leg lifts and comes back in
      const crouch = at(sideways.crouch);
      knee = mix(knee, 0.1 * wide + crouch * bent + 0.9 * change + 0.6 * pull);
      thigh = mix(thigh, (s === to ? -0.3 : 0.3) * wide - 0.62 * crouch * bent - 0.5 * change + 0.45 * pull);
      spread = mix(spread, at(sideways.spread) * wide - 0.1 * bent);
      lift = mix(lift, 0.9 * pull);
    }
    {
      l.thigh(thigh - flex * 0.54, 0.13 * turn, s * spread);
      l.knee(knee + flex, 0, 0);
      // The supporting sole stays level. The raised sole faces the chase camera.
      l.ankle(
        air ? -0.2 : -(thigh + knee + 0.46 * flex) + lift,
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
      const front = style.forward + 0.75 * back;
      const wide = style.backward + 0.95 * back;
      // In a long, fast turn the inner hand stays low, close to the ground.
      const low = s === to ? side * pace * THREE.MathUtils.smoothstep(state.edge || 0, 1.1, 1.8) : 0;
      l.arm(
        THREE.MathUtils.lerp(THREE.MathUtils.lerp(front, wide, reach), -0.35, low),
        -0.36 * s * reach * (1 - low),
        THREE.MathUtils.lerp(s * (0.3 + (motion.spread - 0.45 * back) * reach) - bank, s * 0.55, low),
      );
      l.elbow(THREE.MathUtils.lerp(-1.05 + 0.85 * reach + 0.3 * back * (1 - reach), -0.1, low), 0, s * 0.15);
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
