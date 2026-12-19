// Choreography of every fight move: when each hit lands, where Shadow stands,
// how the boss is thrown and where the camera goes. Plain numbers, no graphics.
//
// Directions: x is right, y is up, z points back towards the camera.
// `side` is the side of the boss that Shadow attacks from (-1 left, 1 right).

export const KICK = 0.72; // Seconds of one teleport kick.
export const CONTACT = 0.44; // How far through a kick animation the foot lands (0 to 1).
const KICK_HIT = CONTACT * KICK;

// Chaos Control combo: three kicks. Each one launches the boss, and Shadow
// teleports to the place where he flies, always facing him.
export const COMBO_BEATS = [0.5, 1.28, 2.06];
const COMBO_STARTS = [0, 0.88, 1.66];
export const COMBO_TIME = 2.75;
export const COMBO_DAMAGE = 40;
const COMBO_CLIPS = ['Side Kick', 'Crescent Kick', 'Flip Kick'];
// `from`: where Shadow stands, seen from the boss. `to`: how far the kick throws the boss.
// The x values are mirrored with `side`. The last kick always comes from above.
const ROUTES = [
  [{ from: [1, 0.5], to: [-4.2, 0.9, -1.2] }, { from: [-0.9, -0.5], to: [2, 3, -1.4] }, { from: [0.3, 1], to: [0.4, 0, -3.6] }],
  [{ from: [0.35, 1], to: [-0.8, 1, -4.6] }, { from: [-1, -0.1], to: [2.4, 2.9, 1.2] }, { from: [-0.8, 0.7], to: [0.6, 0, -3.8] }],
  [{ from: [0.9, -0.5], to: [-3.4, 1.1, 1.4] }, { from: [-0.5, 1], to: [1, 3, -3.4] }, { from: [0.6, 0.8], to: [-0.4, 0, -3.4] }],
];

// Super Shadow's rush: six fast punches, an uppercut that throws the boss far away,
// then Shadow charges his fist, crosses the distance in an instant and lands one huge punch.
export const RUSH_HITS = [0.26, 0.38, 0.5, 0.62, 0.74, 0.86, 1.14, 2.4];
export const RUSH_TIME = 3.3;
export const RUSH_DAMAGE = [4, 4, 4, 4, 4, 4, 10, 36];
const THROW = 15; // How many metres the uppercut throws him.
const DASH_AT = [2.2, 2.33];
const PUNCHES = [0.125, 0.375, 0.5625, 0.8125]; // Moments in the clip where a fist is stretched out.

// Chaos Blast: gather energy, then explode.
export const BLAST_HIT = 1.6;
export const BLAST_TIME = 2.6;
export const BLAST_DAMAGE = 60;

// The foot that lands in each clip. player.js puts it exactly on the boss.
const LIMBS = { 'Roundhouse Kick': 'Foot_R', 'Side Kick': 'Foot_R', 'Crescent Kick': 'Foot_R', 'Flip Kick': 'Foot_R', 'Flying Kick': 'Foot_L' };
const KICK_CLIPS = ['Flying Kick', 'Roundhouse Kick', 'Crescent Kick', 'Side Kick'];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v, a, b) => ((v = clamp((v - a) / (b - a))), v * v * (3 - 2 * v));

// What makes a hit feel strong is its timing: a slow wind-up, a very fast strike,
// a short freeze on contact, and a relaxed follow-through.
function snap(time, start, hit) {
  const left = hit - time,
    strike = 0.075;
  if (left > strike) return 0.29 * smooth(time, start, hit - strike);
  if (left > 0) return 0.29 + (CONTACT - 0.29) * (1 - left / strike) ** 1.6;
  const after = -left - 0.07;
  return after < 0 ? CONTACT : Math.min(0.999, CONTACT + (1 - CONTACT) * (1 - Math.exp(-after * 4.2)));
}

// Which move is running now, and how far it is. Null when there is none.
export function strikeState(p) {
  const combo = p.real - p.combo;
  if (combo < COMBO_TIME) {
    const beat = COMBO_STARTS.findLastIndex((s) => combo >= s);
    return { kind: 'combo', beat, route: p.combos % ROUTES.length, limb: LIMBS[COMBO_CLIPS[beat]], time: combo, end: COMBO_TIME, clip: COMBO_CLIPS[beat], u: Math.max(0.001, snap(combo, COMBO_STARTS[beat], COMBO_BEATS[beat])), since: combo - COMBO_BEATS[beat] };
  }
  const rush = p.real - p.rush;
  if (rush < RUSH_TIME) {
    const beat = RUSH_HITS.findIndex((h, i) => rush < h + (i === 6 ? 0.24 : 0.05)); // hold the uppercut a little longer
    if (beat < 0 || beat === 7)
      return {
        kind: 'rush', beat: 7, limb: 'Hand_R', time: rush, end: RUSH_TIME, since: rush - RUSH_HITS[7], clip: 'Cross Punch', hold: rush < 2.75,
        u: Math.max(0.001, snap(rush, 1.2, RUSH_HITS[7])),
        charge: smooth(rush, 1.4, 2.15) * (1 - smooth(rush, 2.4, 2.5)), // the glow around his fist
        dash: smooth(rush, ...DASH_AT),
      };
    const last = beat === 6;
    // Punches: move the clip from one stretched arm to the next one.
    const n = beat,
      from = n ? PUNCHES[(n - 1) % 4] : 0.02,
      to = PUNCHES[n % 4] + (n && n % 4 === 0 ? 1 : 0);
    const k = clamp((rush - (n ? RUSH_HITS[n - 1] + 0.05 : 0.1)) / 0.06);
    return {
      kind: 'rush', beat: n, time: rush, end: RUSH_TIME, since: rush - RUSH_HITS[n],
      clip: last ? 'Uppercut' : 'Punches', hold: !last,
      u: last ? Math.max(0.001, snap(rush, RUSH_HITS[5] + 0.05, RUSH_HITS[6])) : clamp((from + (to - from) * k) % 1, 0.001, 0.999),
    };
  }
  const kick = p.time - p.strike;
  if (kick < KICK) return { kind: 'kick', beat: 0, limb: LIMBS[KICK_CLIPS[p.kicks % 4]], time: kick, end: KICK, clip: KICK_CLIPS[p.kicks % 4], u: Math.max(0.001, snap(kick, 0, KICK_HIT)), since: kick - KICK_HIT };
  return null;
}

// How far the hits have thrown the boss: offset in metres and his tilt.
const out = (t, rate) => (t > 0 ? 1 - Math.exp(-rate * t) : 0);
export function bossKnock(hit, side, time = hit.time) {
  const k = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, limp: 0, turn: 0 };
  if (hit.kind === 'kick') {
    const a = out(time - KICK_HIT, 7);
    return { ...k, x: -side * 0.9 * a, y: 1.1 * Math.sin(Math.PI * a) * a, z: -4.6 * a, pitch: -0.7 * Math.sin(Math.PI * a), limp: a };
  }
  if (hit.kind === 'rush') {
    let shake = 0;
    for (const h of RUSH_HITS.slice(0, 6)) if (time > h) shake += Math.exp(-(time - h) * 16);
    const a = out(time - RUSH_HITS[6], 4),
      b = out(time - RUSH_HITS[7], 2.4),
      back = 1 - smooth(time, RUSH_TIME - 0.28, RUSH_TIME - 0.05);
    return {
      ...k, x: 0.12 * shake * Math.sin(time * 90), y: (2.4 * a + 6 * b) * back, z: -0.35 * shake - (THROW * a + 26 * b) * back,
      pitch: -0.22 * shake - 0.5 * a - 5 * b * back, limp: (0.5 * a + 0.5 * b) * back,
    };
  }
  // Combo: add up the throws of every kick that has landed so far.
  const route = ROUTES[hit.route];
  route.forEach(({ to }, i) => {
    const a = out(time - COMBO_BEATS[i], 6.5);
    k.x += side * to[0] * a;
    k.y += to[1] * a;
    k.z += to[2] * a;
    k.limp = Math.max(k.limp, Math.min(1, a * 1.4));
  });
  // The last kick slams him onto the road, where he bounces once.
  const fall = clamp((time - COMBO_BEATS[2]) / 0.13) ** 2,
    slide = out(time - COMBO_BEATS[2] - 0.13, 4);
  k.y = k.y * (1 - fall) + 0.7 * Math.sin(Math.PI * slide) * fall;
  // He faces the kick that hit him last, and his body snaps back on contact.
  const last = COMBO_BEATS.findLastIndex((h) => time >= h);
  k.turn = facing(route[Math.max(0, last)].from, side);
  if (last >= 0) k.pitch = -0.75 * Math.exp(-(time - COMBO_BEATS[last]) * 5) - 0.25;
  return k;
}
const facing = ([x, z], side) => Math.atan2(side * x, z);

// Where Shadow stands during a move, measured from the boss's chest before the
// hit lands. `turn` 0 faces the boss from the front, PI from behind.
export function attackSpot(hit, side, doom) {
  if (hit.kind === 'kick') return { x: side * 0.7, y: 0, z: 1.15, turn: side * 0.35 };
  if (hit.beat === 7) {
    // Wait on the road where the uppercut was, then cross the distance.
    const wait = 1 - hit.dash;
    return { x: side * 0.2, y: -2.3 * wait * (doom ? 2 : 1), z: 1.1 + THROW * (doom ? 0.7 : 1) * wait, turn: 0 };
  }
  if (hit.kind === 'rush') return { x: side * 0.25, y: hit.beat === 6 ? 0.2 : 0, z: 1.0, turn: 0 };
  // Doom is too big to walk around, so Shadow stays in front of him.
  const [x, z] = ROUTES[hit.route][hit.beat].from,
    flat = Math.hypot(x, z),
    reach = doom ? 1.9 : 1.15,
    depth = doom ? Math.abs(z) + 0.5 : z;
  const top = hit.beat === 2;
  return { x: (side * x * reach) / flat, y: top ? 1.1 : 0.1, z: (depth * reach) / flat, turn: facing([x, depth], side), pitch: top ? 0.55 : 0 };
}

// One camera shot per beat: eye and look-at point measured from the boss's chest.
export function cameraShot(hit, side, doom) {
  const m = doom ? 2 : 1; // Doom is seven times as tall, so stay further away.
  const push = 1.06 - 0.1 * smooth(hit.since, -0.4, 0.5); // Every shot moves in slowly.
  const shot = (eye, look, fov = 48) => ({ eye: eye.map((v) => v * m * push), look, fov });
  if (hit.kind === 'kick') return shot([-side * 3.5, 0.45, 3.0], [side * 0.3, 0, -0.2]);
  if (hit.beat === 7) {
    const far = THROW * (doom ? 0.7 : 1), low = doom ? -4.6 : -2.3;
    // 1. Close behind his shoulder, the boss is tiny in the distance.
    if (hit.since < -0.07) return { eye: [side * 0.2 - 1.3, low + 0.85, far + 5.1 - 0.5 * hit.charge], look: [side * 0.2 + 0.25, low * 0.35 + 0.2, 3], fov: 44 + 14 * hit.dash };
    // 2. The hit from the side. 3. Suddenly far away: both are small, the boss shoots off.
    if (hit.since < 0.3) return { eye: [side * 2.9 * m, 0.3, 2.7 * m], look: [side * 0.1, 0.05, 0.2 - 2 * smooth(hit.since, 0.05, 0.3)], fov: 50 };
    return { eye: [side * 6, 1.2 + low * 0.3, 13], look: [0, 1.6, -9], fov: 46 };
  }
  if (hit.kind === 'rush') {
    const turn = 1.25 - 0.4 * smooth(hit.time, 0.2, 0.9);
    return hit.beat < 6
      ? shot([side * 4.7 * Math.sin(turn), 0.4, 4.7 * Math.cos(turn)], [side * 0.1, 0.35, 0.4], 48)
      : shot([side * 3, -0.7, 4.6], [0, 0.9 + 1.2 * smooth(hit.since, 0, 0.3), -0.6], 54);
  }
  // Combo: stand beside the line of flight, so the launch crosses the picture.
  const { from, to } = ROUTES[hit.route][hit.beat];
  const gone = smooth(hit.since, 0, 0.4), // follow the boss a little after the hit
    last = hit.beat === 2;
  let px = -side * from[1], pz = side * side * from[0];
  if (pz < 0 || (Math.abs(pz) < 0.3 && px * side > 0)) (px = -px), (pz = -pz);
  const long = Math.hypot(px, pz + 0.55);
  const far = last ? 6.4 : 4.3 + 1.3 * gone;
  return shot(
    [(px / long) * far + side * to[0] * 0.45 * gone, last ? 0.5 : 0.35 + 0.3 * gone, ((pz + 0.55) / long) * far + to[2] * 0.4 * gone],
    [side * to[0] * 0.5 * gone, last ? 0.5 - 1.3 * smooth(hit.since, -0.02, 0.2) * (doom ? 0.3 : 1) : to[1] * 0.55 * gone, to[2] * 0.5 * gone],
    last ? 60 : 50,
  );
}
