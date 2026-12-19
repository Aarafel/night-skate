// Boss attacks as plain data and small functions. No graphics here.
// Each attack has strikes: moments when the player is tested. `at` is in seconds.
import { clamp, LANES } from './course.js';

const sideOf = (x) => (x > 0 ? 1 : -1);
const strike = (at, hits, info = {}) => ({ at, hits, done: false, ...info });

export const ATTACKS = {
  // Two thirds of the road explode. One lane is safe.
  split(p, fast) {
    const away = LANES.filter((x) => Math.abs(x - p.x) > 2.7);
    const safe = away[Math.floor(Math.random() * away.length)];
    return { safe, strikes: [strike(fast ? 1.15 : 1.4, (q) => Math.abs(q.x - safe) > 2.7)] };
  },
  // A low shockwave across the whole road.
  wave: (p, fast) => ({ strikes: [strike(fast ? 1.1 : 1.35, (q) => q.y < 0.66, { wave: true })] }),
  // Eclipse skates next to the player, then slams sideways into his lane.
  bump(p, fast) {
    const side = p.boss.x > p.x ? 1 : -1;
    const strikes = [strike(1.15, null, { aim: 0.3, radius: 1.8, side: p.x + side * 4 > 9 || p.x + side * 4 < -9 ? -side : side })];
    if (fast) strikes.push(strike(2.1, null, { aim: 0.3, radius: 1.8, side: -strikes[0].side }));
    return { strikes, end: strikes.at(-1).at + 0.3 };
  },
  // He skates in front of the player and leaves a burning trail in that lane.
  burn(p, fast) {
    const strikes = [];
    for (let i = 0; i < (fast ? 4 : 3); i++) strikes.push(strike(1.2 + i * 0.85, null, { aim: 0.7, radius: 1.5 }));
    return { strikes, end: strikes.at(-1).at + 0.35 };
  },
  // He curls up and rolls at the player. A homing attack knocks him back.
  spin: (p, fast) => ({ strikes: [strike(fast ? 1.35 : 1.6, null, { aim: 0.5, radius: 1.6 })], end: fast ? 1.55 : 1.8 }),
  // Only when he is angry: he disappears, then kicks from the side.
  teleport(p) {
    const strikes = [0, 1].map((i) => strike(1.15 + i * 1.1, null, { aim: 0.42, radius: 1.8, side: i ? 1 : -1 }));
    return { strikes, end: strikes[1].at + 0.35 };
  },
  // Spears thrown one after another at the player's current position.
  barrage(p, fast) {
    const strikes = [];
    for (let i = 0; i < (fast ? 5 : 3); i++) strikes.push(strike(1 + i * 0.5, null, { aim: 0.62, radius: 1.35 }));
    return { strikes };
  },
  // Phase two of Eclipse: the split, then a wave straight after it.
  cross(p) {
    const a = ATTACKS.split(p, true);
    a.strikes.push(strike(2.05, (q) => q.y < 0.66, { wave: true }));
    return a;
  },
  // Doom's eye beam sweeps across the road. Jump it as it passes.
  laser(p, fast) {
    const from = -sideOf(p.x);
    return { from, sweeps: fast ? 2 : 1, strikes: [], start: 1.15, sweep: 1.35, end: 1.15 + (fast ? 3.1 : 1.35) };
  },
  // Burning rocks that keep landing where the player is.
  meteors(p, fast) {
    const strikes = [];
    for (let i = 0; i < (fast ? 8 : 5); i++)
      strikes.push(strike(1.25 + i * (fast ? 0.38 : 0.5), null, { aim: 0.95, radius: 1.5 }));
    return { strikes };
  },
  // A giant hand crushes half of the road, then a shockwave runs out of it.
  slam(p, fast) {
    const side = sideOf(p.x);
    return {
      side,
      strikes: [
        strike(fast ? 1.2 : 1.45, (q) => q.x * side > -0.4, { slam: true }),
        strike(fast ? 1.9 : 2.25, (q) => q.y < 0.66, { wave: true }),
      ],
    };
  },
};

export const BOSSES = {
  eclipse: { name: 'ECLIPSE', hp: 270, first: ['bump', 'burn', 'spin', 'wave'], one: ['bump', 'burn', 'spin', 'wave', 'barrage', 'split'], two: ['teleport', 'bump', 'burn', 'spin', 'teleport', 'cross', 'barrage'] },
  doom: { name: 'BLACK DOOM', hp: 400, first: ['slam', 'laser', 'meteors'], one: ['slam', 'laser', 'meteors'], two: ['laser', 'meteors', 'slam', 'wave'] },
};

export function startAttack(kind, p, fast) {
  const a = { kind, age: 0, clean: true, ...ATTACKS[kind](p, fast) };
  a.end ??= a.strikes.at(-1).at;
  return a;
}

// Where Eclipse wants to be during his attack: sideways position, distance in front
// of the player, and how fast he moves there. `x` undefined means: stay near the player.
export function rivalSpot(a, p) {
  const s = a.strikes.find((q) => !q.done) || a.strikes.at(-1),
    left = s.at - a.age,
    aimed = s.x ?? p.x;
  if (a.kind === 'bump') {
    if (left > 0.16) return { x: aimed + s.side * (3.2 + 1.1 * clamp(1 - left, 0, 1)), gap: 0.5, rate: 8 };
    return { x: aimed + s.side * (left > 0 ? 0.8 : 2.6), gap: 0.3, rate: left > 0 ? 24 : 7 };
  }
  if (a.kind === 'burn') return { x: aimed, gap: 6.5, rate: 10 };
  if (a.kind === 'spin') return { x: aimed, gap: left > 0.5 ? 12 : -5 + 17 * clamp((left + 0.15) / 0.65, 0, 1), rate: left > 0.5 ? 6 : 40 };
  if (a.kind === 'teleport') return s.x === undefined ? { gap: 5, rate: 5, hidden: left < 0.55 } : { x: aimed + s.side * 1.25, gap: 0.5, rate: 200, kick: clamp(0.44 - left * 0.6, 0.01, 0.99) };
  return { gap: 9, rate: 4 };
}

// Where the laser touches the road, or null while it is off.
export function laserX(a) {
  const t = a.age - a.start;
  if (a.kind !== 'laser' || t < 0) return null;
  const pass = t < a.sweep ? 0 : 1,
    u = pass ? (t - a.sweep - 0.4) / a.sweep : t / a.sweep;
  if (u < 0 || u > 1 || pass >= a.sweeps) return null;
  return a.from * (pass ? -1 : 1) * (10.2 - 20.4 * clamp(u, 0, 1));
}

// Move the attack forward. `onHit(strike, touched)` is called for each strike.
export function stepAttack(a, p, dt, onHit) {
  a.age += dt;
  for (const s of a.strikes) {
    // Aimed strikes lock on to the player a moment before they land.
    if (s.aim && s.x === undefined && a.age >= s.at - s.aim) s.x = p.x;
    if (s.done || a.age < s.at) continue;
    s.done = true;
    onHit(s, s.aim ? Math.abs(p.x - s.x) < s.radius && p.y + p.alt < 0.95 : s.hits(p));
  }
  const beam = laserX(a);
  if (beam !== null && Math.abs(beam - p.x) < 0.7 && p.y + p.alt < 0.7) onHit(a, true);
  return a.age >= a.end;
}
