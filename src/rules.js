// Game rules: speed levels, stages, damage and boss fights. No graphics here,
// so rules.test.mjs can play the whole game without a browser.
import { strideRate } from './skating.js';
import { KICK, CONTACT, COMBO_BEATS, COMBO_TIME, COMBO_DAMAGE, RUSH_HITS, RUSH_TIME, RUSH_DAMAGE, BLAST_HIT, BLAST_TIME, BLAST_DAMAGE } from './fightMoves.js';
import { BOSSES, startAttack, stepAttack, rivalSpot } from './attacks.js';
import { ROAD, LANE, clamp, layout, runLength, GATES, gateX, gateY, gateS, SEGMENT, tunnelOf, AROUND, sideways } from './course.js';
import { extendRings, resetRings, PATTERN_BONUS } from './rings.js';

export const STAGES = [
  { id: 'run', name: 'MOONLIGHT BRIDGE' },
  { id: 'eclipse', name: 'ECLIPSE' },
  { id: 'flood', name: 'FLOOD DISTRICT' },
  { id: 'doom', name: 'BLACK DOOM' },
  { id: 'escape', name: 'SUNRISE' },
];
export const SPEEDS = [28, 37, 47]; // Metres per second at chaos levels 1 to 3.
export const SUPER_SPEED = 62;
export const SUPER_TIME = 26;
// Flying as Super Shadow: how fast he climbs, how high, and how that changes his speed.
export const FLIGHT = { climb: 10, top: 5.5, tunnel: 2.6, side: 21, trade: 1.3 };
export const BOOST = { speed: 34, time: 0.7, rest: 1.3 }; // Space while flying
export const FREE_TIME = 120; // seconds of the free run
export const COST = { spear: 5, control: 35 };
export const MAX_HP = 5;
export const DASH = { distance: LANE, rate: 15, guardEvery: 0.6, guard: 0.26 };
// Chaos Spear: spears per throw, damage of each one, seconds until the first one lands and between two.
// Super Shadow has two throws, then they reload.
export const SPEAR = { count: [1, 2, 3, 5], damage: [5, 3, 2.5, 4], flight: 0.26, gap: 0.06, loads: 2, reload: 3 };
export const CALM = 3; // Seconds of empty road between the tunnel and the last boss.
export const LASER_GAP = 2.9; // Half the width of the gap in a laser gate.
export const RINGS_PER_HEAL = 100;
// Homing attack: flight time, reach in metres, boss hits per jump, seconds until the boss can be hit again.
export const HOMING = { time: 0.2, reach: 34, bossHits: 3, bossDamage: 3, bossRest: 5 };

const never = -99;
export function fresh(free = false) {
  const p = {
    free, // free run: two minutes, no enemies, he cannot lose
    // Clocks: `time` slows down during Chaos Control, `real` does not.
    time: 0, real: 0, stage: 0, stageAge: 0, stageStart: 0,
    // Body
    x: 0, y: 0, s: 0, vx: 0, vy: 0, speed: 0, turn: 0, skate: 0, edgeSide: 0, hurryTo: 0, carve: 0,
    // Super Shadow's flight: height above the road, speed up or down, moment of the last boost
    alt: 0, climb: 0, boost: never, best: 0, sky: false,
    // Resources
    hp: MAX_HP, rings: 0, healRings: 0, healed: never, chaos: 0, superLeft: 0,
    // Moments when something last happened, used by rules and animation
    dash: never, dashSide: 0, push: 0, guard: never, hurt: never, strike: never, shot: never, spear: null, loads: SPEAR.loads, reload: 0,
    superAt: never, superEnd: never, blast: never, combo: never, rush: never, kicks: 0, combos: 0, slowUntil: never, hitReal: never, levelUp: never,
    // Homing attack. `lunge` is how far he has flown to a boss (0 to 1).
    homing: null, again: false, lunge: 0, chain: 0, bossReady: 0,
    // Course
    objects: [], gate: 0, rings3d: [], ringSegment: 0, lastPattern: '',
    // Fight
    boss: null, attack: null, window: 0, outro: 0,
    // Score
    calm: 0, pickups: 0, patterns: 0, dodges: 0, attacks: 0, hits: 0, smashed: 0, score: 0, deaths: 0, comboHits: 0,
    notice: '', noticeUntil: 0, result: '', tapKey: '', tapTime: never,
  };
  enterStage(p, 0);
  return p;
}

export const stageId = (p) => STAGES[p.stage].id;
export const isSuper = (p) => p.superLeft > 0;
export const isSlow = (p) => p.real < p.slowUntil;
export const inCombo = (p) => p.real - p.combo < COMBO_TIME;
export const inRush = (p) => p.real - p.rush < RUSH_TIME;
export const inBlast = (p) => p.real - p.blast < BLAST_TIME;
export const level = (p) => (isSuper(p) ? 4 : p.chaos >= 67 ? 3 : p.chaos >= 34 ? 2 : 1);

// A dash protects for a moment, but not again until 0.6 seconds have passed.
// Super Shadow's barrel roll protects him until he is upright again.
export const ROLL = 0.45;
export const isGuarded = (p) => p.real - p.guard < (isSuper(p) ? ROLL : DASH.guard);

export function say(p, text) {
  p.notice = text;
  p.noticeUntil = p.real + 1.1;
}
function enterStage(p, index) {
  p.stage = index;
  p.stageAge = 0;
  p.stageStart = p.s;
  p.calm = 0;
  p.sky = stageId(p) === 'escape';
  p.objects = layout(stageId(p), p.s + SEGMENT, p.free);
  p.tunnel = tunnelOf(stageId(p), Math.ceil((p.s + SEGMENT) / SEGMENT) * SEGMENT);
  resetRings(p, Math.ceil((p.s + SEGMENT) / SEGMENT) * SEGMENT - (p.s ? 0 : SEGMENT));
  p.attack = p.homing = null;
  p.lunge = p.chain = p.bossReady = 0;
  p.window = 0;
  p.gate = 0;
  const rules = BOSSES[stageId(p)];
  p.boss = rules ? { ...rules, id: stageId(p), max: rules.hp, x: 3, gap: 40, rest: 3.4, count: 0, last: '' } : null;
  // A boss fight starts with a nearly empty bar.
  if (p.boss) p.chaos = Math.min(p.chaos, 34);
  if (stageId(p) === 'escape') {
    p.superLeft = 99;
    p.superAt = p.real;
  }
}
// The free run skips the boss stages.
function nextStage(p) {
  let next = p.stage + 1;
  while (p.free && BOSSES[STAGES[next].id]) next++;
  enterStage(p, next);
}
// After losing, try the same stage again. The clock keeps running.
export function retry(p) {
  p.deaths++;
  p.hp = MAX_HP;
  p.rings = Math.max(20, p.rings);
  p.chaos = 34;
  p.superLeft = p.outro = p.push = p.x = p.y = p.vy = p.alt = p.climb = 0;
  p.combo = p.rush = p.blast = p.strike = p.slowUntil = p.hurt = never;
  p.spear = null;
  p.loads = SPEAR.loads;
  p.result = '';
  enterStage(p, p.stage);
  // Each retry makes the boss 20% weaker, so nobody gets stuck.
  p.tries = (p.tries || 0) + 1;
  if (p.boss) p.boss.hp = p.boss.max = Math.round(p.boss.max * 0.8 ** p.tries);
}
// Start at any stage with some power, to practise it.
export function practice(p, stage) {
  enterStage(p, stage);
  p.rings = 80;
  p.chaos = 60;
}
export function rank(p) {
  const dodged = p.attacks ? p.dodges / p.attacks : 0;
  const n = 50 * dodged + Math.max(0, 30 - 5 * p.hits) + Math.min(20, p.pickups / 9) - 15 * p.deaths;
  return n >= 85 ? 'S' : n >= 68 ? 'A' : n >= 48 ? 'B' : 'C';
}

function addChaos(p, amount) {
  if (isSuper(p)) return;
  if (p.boss) amount *= 0.7; // Super Shadow has to be earned inside the fight.
  const before = level(p);
  p.chaos = clamp(p.chaos + amount, 0, 100);
  if (level(p) > before) p.levelUp = p.real;
  return level(p) > before;
}
// Collected rings also fill the healing counter. Spending or losing rings does not empty it.
function addRings(p, amount, fx) {
  p.rings += amount;
  p.healRings = Math.min(RINGS_PER_HEAL, p.healRings + amount);
  // With full health the full counter waits until it is needed.
  if (p.healRings < RINGS_PER_HEAL || p.hp >= MAX_HP) return;
  p.healRings = 0;
  heal(p, 1, fx);
}
function heal(p, amount, fx) {
  p.hp = Math.min(MAX_HP, p.hp + amount);
  p.healed = p.real;
  say(p, '+' + amount + ' HEALTH');
  fx('heal');
}
function hurt(p, fx) {
  if (p.real - p.hurt < 1.4 || p.outro || p.homing || inRush(p) || inBlast(p)) return;
  p.hurt = p.real;
  p.hits++;
  if (!isSuper(p)) p.speed *= 0.62; // He stumbles and has to get up to speed again.
  p.rings = Math.max(0, p.rings - 10);
  fx('hurt');
  // Super Shadow cannot lose health, but every hit burns two seconds of power.
  if (isSuper(p)) {
    if (stageId(p) !== 'escape') p.superLeft = Math.max(0.01, p.superLeft - 2);
    return;
  }
  if (p.free) return;
  p.hp--;
  p.chaos = Math.max(0, p.chaos - 34);
  if (p.hp <= 0) p.result = 'down';
}
function damage(p, amount, fx, beat = 0) {
  const b = p.boss;
  if (!b || p.outro) return;
  const half = b.hp > b.max / 2;
  b.hp = Math.max(0, b.hp - amount);
  p.hitReal = p.real;
  p.score += Math.round(amount * 50);
  fx('hit', beat);
  if (half && b.hp <= b.max / 2 && b.hp > 0) {
    b.rage = p.real;
    b.rest = Math.max(b.rest, 1.5);
    say(p, b.name + ' IS ENRAGED');
    fx('rage');
  }
  if (!b.hp) {
    p.outro = 2.6;
    p.attack = null;
    p.window = 0;
    p.score += 3000;
    fx('defeat');
  }
}
function smash(p, o, fx) {
  o.gone = p.real;
  p.smashed++;
  p.score += 300;
  addRings(p, 3, fx);
  addChaos(p, 8);
  fx('explosion');
}

// What a second Space in the air would fly at: the nearest drone ahead, or the boss.
export function homingTarget(p) {
  if (p.y < 0.5 || p.homing || inCombo(p) || p.outro || p.time - p.strike < KICK) return null;
  const ahead = (o) => o.type === 'drone' && !o.gone && o.s - p.s > 0.5 && o.s - p.s < HOMING.reach;
  const drone = p.objects.filter(ahead).sort((a, b) => a.s - b.s)[0];
  if (drone) return drone;
  // Eclipse can always be hit while he rolls at the player.
  if (p.attack?.kind === 'spin') return p.boss;
  return p.boss && p.stageAge > 2.4 && p.time >= p.bossReady && p.chain < HOMING.bossHits ? p.boss : null;
}
function startHoming(p, fx) {
  const target = homingTarget(p);
  if (!target) return;
  p.homing = { target, age: 0, x: p.x, y: p.y, s: p.s };
  p.again = false;
  fx('launch');
}
// Fly to the target in a straight line, hit it and bounce off, ready for the next one.
function moveHoming(p, world, fx) {
  const h = p.homing,
    onBoss = h.target === p.boss;
  h.age += world;
  const u = Math.min(1, h.age / HOMING.time);
  p.y = h.y + (1.6 - h.y) * u;
  if (onBoss) p.lunge = Math.max(p.lunge, u);
  else {
    p.x = h.x + sideways(h.target.x, h.x) * u;
    p.s = h.s + (h.target.s - h.s) * u;
  }
  if (u < 1) return;
  p.homing = null;
  p.chain++;
  p.vy = 9;
  if (!onBoss) {
    smash(p, h.target, fx);
    // Space was pressed during the flight: go straight on to the next one.
    if (p.again) startHoming(p, fx);
    return;
  }
  if (p.attack?.kind === 'spin') {
    damage(p, 12, fx, 4);
    if (p.attack) endAttack(p, fx);
    return say(p, 'KNOCKED BACK');
  }
  if (p.chain >= HOMING.bossHits) p.bossReady = p.time + HOMING.bossRest;
  addChaos(p, 3);
  damage(p, HOMING.bossDamage, fx, 1);
}

// Key presses. Held keys (steering, pace) are read in tick().
export function command(p, key, fx) {
  if (p.result || inCombo(p) || inRush(p) || inBlast(p) || p.outro) return;
  const kicking = p.time - p.strike < KICK;
  const fighting = p.boss && p.stageAge > 2.4;
  if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(key)) {
    const side = key === 'KeyD' || key === 'ArrowRight' ? 1 : -1;
    const double = p.tapKey === key && p.real - p.tapTime < 0.28;
    p.tapKey = key;
    p.tapTime = double ? never : p.real; // Each dash needs two new taps.
    if (!double || kicking) return;
    // `push` is the distance still to travel. A second dash adds to the first one.
    if (p.push * side < 0) p.push = 0;
    p.push = clamp(p.push + side * DASH.distance, -2 * DASH.distance, 2 * DASH.distance);
    p.dash = p.real;
    p.dashSide = side;
    if (p.real - p.guard > DASH.guardEvery) p.guard = p.real;
    fx('launch');
  } else if (key === 'Space') {
    if (kicking) return;
    if (p.homing) return void (p.again = true);
    // Flying without a boss: Space is a short burst of speed instead of a jump.
    if (isSuper(p) && !p.boss) {
      if (p.real - p.boost < BOOST.rest) return;
      p.boost = p.real;
      p.speed += BOOST.speed;
      return fx('boost');
    }
    if (p.y > 0) return startHoming(p, fx);
    p.vy = 11;
    fx('jump');
  } else if (key === 'KeyV') {
    if (p.spear || p.real - p.shot < 0.4) return;
    const golden = isSuper(p);
    if (golden && !p.loads) return say(p, 'RELOADING');
    if (!golden && p.rings < COST.spear) return say(p, '5 RINGS NEEDED');
    const targets = p.objects.filter((o) => o.type === 'drone' && !o.gone && o.s - p.s > 2 && o.s - p.s < 75).sort((a, b) => a.s - b.s);
    if (!targets.length && !fighting) return say(p, 'NO TARGET');
    // Super Shadow pays with his two throws instead of rings.
    if (!golden) p.rings -= COST.spear;
    else if (!--p.loads) p.reload = SPEAR.reload;
    p.shot = p.real;
    const i = level(p) - 1;
    p.spear = { age: 0, targets, count: SPEAR.count[i], damage: SPEAR.damage[i], landed: 0, golden, x: p.x, y: p.y + p.alt + 1, s: p.s };
    fx('arc');
  } else if (key === 'KeyF') {
    // No kicks while Shadow is still changing into Super Shadow.
    if (!fighting || kicking || p.real - p.superAt < 1.1) return;
    if (isSlow(p)) {
      p.combo = p.real;
      p.combos++; // Each combo goes around the boss in another order.
      p.slowUntil = never; // The combo stops time by itself.
      p.comboHits = 0;
      p.attack = null;
    } else if (isSuper(p)) {
      // Super Shadow breaks the guard by himself, with two charged punches.
      if (p.real - p.rush < RUSH_TIME + 0.9) return;
      p.rush = p.real;
      p.attack = null;
    } else {
      // Normal Shadow needs a clean dodge first.
      if (p.window <= p.time) return say(p, 'DODGE FIRST');
      p.strike = p.time;
      p.kicks++; // Each kick uses the next animation.
      p.window = 0;
    }
    p.side = p.boss.x > 0 ? 1 : -1; // Kick him towards the middle of the road.
    p.startX = p.x;
    p.endX = clamp(p.boss.x, -7, 7);
    p.vy = p.y = p.lunge = 0;
    p.homing = null;
    fx('warp');
  } else if (key === 'KeyX') {
    if (isSlow(p)) return;
    if (!isSuper(p) && p.chaos < COST.control) return say(p, 'NOT ENOUGH CHAOS');
    if (isSuper(p)) p.superLeft = Math.max(0.5, p.superLeft - 3);
    else p.chaos -= COST.control;
    p.slowUntil = p.real + 3;
    fx('control');
  } else if (key === 'KeyE') {
    if (isSuper(p)) {
      // Chaos Blast: spend the rest of the Super form on one huge explosion.
      if (stageId(p) === 'escape' || p.real - p.superAt < 1.2) return;
      p.blast = p.real;
      p.blastDone = false;
      p.side = p.boss && p.boss.x > 0 ? 1 : -1;
      p.attack = p.homing = null;
      fx('warp');
    } else if (p.boss?.superUsed) say(p, 'ONCE PER FIGHT');
    else if (p.chaos >= 100 || p.free) {
      if (p.boss) p.boss.superUsed = true;
      p.superLeft = SUPER_TIME;
      p.loads = SPEAR.loads;
      p.superAt = p.real;
      p.hurt = p.real; // Brief safety while transforming.
      fx('surge');
    } else say(p, 'FILL THE CHAOS BAR');
  }
}

// Advance the game by dt seconds.
export function tick(p, keys, dt, fx) {
  if (p.result) return;
  p.real += dt;
  const combo = inCombo(p);
  const frozen = (combo && p.real - p.combo < COMBO_TIME - 0.15) || (inBlast(p) && p.real - p.blast < BLAST_HIT);
  const world = dt * (frozen ? 0.06 : inRush(p) ? 0.3 : isSlow(p) ? 0.18 : p.outro > 1.4 ? 0.35 : 1);
  p.time += world;
  p.stageAge += world;

  if (p.free && p.real >= FREE_TIME) {
    p.result = 'win';
    return fx('win');
  }

  movePlayer(p, keys, dt, world, combo, fx);
  if (p.homing) moveHoming(p, world, fx);
  else p.lunge = Math.max(0, p.lunge - world / 0.35);
  collectRings(p, fx);
  touchObjects(p, world, fx);
  moveSpear(p, world, fx);
  if (inBlast(p)) releaseBlast(p, dt, fx);
  if (p.boss) fight(p, dt, world, combo, fx);
  else if (stageId(p) === 'escape') passGates(p, fx);
  else if (p.s > p.stageStart + SEGMENT + runLength(stageId(p), p.free)) {
    // After the tunnel the road stays empty for a moment, so the player can settle.
    p.calm += world;
    if (!p.tunnel || p.calm > CALM) nextStage(p);
  }
}

function movePlayer(p, keys, dt, world, combo, fx) {
  const steer = Number(!!(keys.KeyD || keys.ArrowRight)) - Number(!!(keys.KeyA || keys.ArrowLeft));
  const ease = (rate) => 1 - Math.exp(-rate * dt);
  if (isSuper(p)) {
    if (stageId(p) !== 'escape' && !p.outro && !inBlast(p)) p.superLeft = Math.max(0, p.superLeft - world);
    if (!p.superLeft) {
      p.superEnd = p.real;
      p.chaos = 34;
    }
  } else if (!p.boss) p.chaos = Math.max(0, p.chaos - 0.7 * world);

  p.turn += (steer - p.turn) * ease(13);
  // In the air he slides a little further, like a plane.
  if (isSuper(p)) p.vx += (steer * FLIGHT.side - p.vx) * ease(9);
  else p.vx += (steer * (12.5 + level(p)) - p.vx) * ease(15);
  if (combo) p.vx = 0;
  const stride = strideRate(p, steer);
  p.carve += (p.edgeSide - p.carve) * ease(16);
  // A dash covers one lane: fast at first, then it slows down smoothly.
  const dash = p.push * ease(DASH.rate);
  p.push = Math.abs(p.push) < 0.02 || combo ? 0 : p.push - dash;
  // Inside the tunnel he can skate up the walls, and steering is faster there.
  const wanted = p.x + p.vx * dt * (p.tunnel && p.s > p.tunnel.start + 32 && p.s < p.tunnel.end - 32 ? 1.35 : 1) + dash;
  const inside = p.tunnel ? clamp(Math.min(p.s - p.tunnel.start - 8, p.tunnel.end - 8 - p.s) / 24, 0, 1) : 0;
  const limit = ROAD + (AROUND / 2 - ROAD) * inside;
  // All the way round: past the middle of the ceiling he comes down on the other side.
  if (inside === 1) p.x = sideways(wanted, 0);
  else p.x = clamp(wanted, -limit, limit);
  if (inside < 1 && wanted !== p.x && Math.abs(p.push) > 0.4) {
    // Dashing into the wall: bounce back a little and lose 3% speed.
    p.push = -Math.sign(wanted) * 1.5;
    p.vx = 0;
    p.speed *= 0.97;
    fx('bounce');
  }
  p.vy -= 30 * world;
  p.y = Math.max(0, p.y + p.vy * world);
  if (!p.y) {
    p.vy = 0;
    // Landing ends the chain. The boss then needs a rest before the next homing attack.
    if (p.chain && p.boss) p.bossReady = Math.max(p.bossReady, p.time + HOMING.bossRest);
    p.chain = 0;
  }

  // W and S: faster and slower on the road, up and down in the air.
  const up = keys.KeyW || keys.ArrowUp ? 1 : keys.KeyS || keys.ArrowDown ? -1 : 0;
  fly(p, isSuper(p) && !combo ? up : 0, dt, inside);
  // Diving makes him faster and climbing makes him slower.
  const pace = isSuper(p) ? -FLIGHT.trade * p.climb : up > 0 ? 4 : up * 6;
  const target = (isSuper(p) ? SUPER_SPEED : SPEEDS[level(p) - 1]) + pace;
  p.speed += (target - p.speed) * ease(p.real - p.hurt < 0.4 ? 1 : 3.2);
  p.best = Math.max(p.best, p.speed);
  p.s += p.speed * world;
  p.skate += dt * (world / dt) ** 0.5 * stride;
}

// Super Shadow can fly up and down. When the form ends he sinks back to the road.
function fly(p, up, dt, inTunnel) {
  const top = FLIGHT.top + (FLIGHT.tunnel - FLIGHT.top) * inTunnel;
  const wanted = isSuper(p) ? up * FLIGHT.climb : p.alt ? -9 : 0;
  p.climb += (wanted - p.climb) * (1 - Math.exp(-7 * dt));
  const next = p.alt + p.climb * dt;
  p.alt = clamp(next, 0, Math.max(top, p.alt - 8 * dt));
  if (next !== p.alt) p.climb = 0; // he reached the road or the highest point
}

function collectRings(p, fx) {
  extendRings(p);
  // The magnet: the higher the speed level, the wider the reach.
  const reach = 1.7 + 0.35 * level(p);
  for (const ring of p.rings3d) {
    if (ring.s > p.s + 0.8) break;
    if (ring.taken || ring.missed) continue;
    if (Math.hypot(sideways(p.x, ring.x), 0.8 * (p.y + p.alt + 0.9 - ring.y)) > reach) {
      ring.missed = true;
      continue;
    }
    ring.taken = p.real;
    p.pickups++;
    addRings(p, ring.value, fx);
    p.score += 100 * ring.value;
    if (addChaos(p, ring.value > 1 ? 4 : 1)) fx('charge');
    else fx('ring', ring.step);
    if (++ring.group.caught < ring.group.size) continue;
    p.patterns++;
    p.score += 1000;
    addRings(p, PATTERN_BONUS, fx);
    addChaos(p, 6);
    if (p.real > p.noticeUntil) say(p, 'PERFECT LINE   +' + PATTERN_BONUS + ' RINGS');
    fx('pattern');
  }
  while (p.rings3d.length && p.rings3d[0].s < p.s - 14) p.rings3d.shift();
}

function touchObjects(p, world, fx) {
  const height = p.y + p.alt;
  for (const o of p.objects) {
    if (o.gone || o === p.homing?.target) continue;
    const d = o.s - p.s;
    if (o.type === 'mover') o.x = LANE * Math.sin(p.time * 1.7 + o.id);
    if (o.type === 'laser') o.x = o.home + 1.4 * Math.sin(p.time * 1.6 + o.id); // The gap moves.
    if (o.hit || d > 1 || d < -2) continue;
    const near = Math.abs(sideways(o.x, p.x));
    if (o.type === 'pad') {
      if (near > 2 || height > 1) continue;
      o.hit = true;
      p.speed += 14;
      addChaos(p, 14);
      fx('charge');
      continue;
    }
    if (o.type === 'capsule') {
      if (near > 2) continue;
      o.hit = true;
      o.gone = p.real;
      heal(p, 2, fx);
      continue;
    }
    if (o.type === 'laser') {
      if (d > 0.2) continue;
      o.hit = true;
      if (near > LASER_GAP && !isGuarded(p)) hurt(p, fx);
      continue;
    }
    const touching =
      o.type === 'wall' ? height < 1.05 : o.type === 'drone' ? near < 1.25 && height < 3 : near < 2 && height < 2;
    if (!touching) continue;
    o.hit = true;
    // A spinning jump or the Super form destroys drones. Super also breaks blocks.
    if (isSuper(p) || (o.type === 'drone' && p.y > 0.35)) {
      smash(p, o, fx);
      if (o.type !== 'drone') fx('crash');
      if (o.type === 'drone' && p.y > 0.35) p.vy = 8;
    } else if (!isGuarded(p)) {
      o.gone = p.real;
      fx('crash');
      hurt(p, fx);
    }
  }
}

function moveSpear(p, world, fx) {
  if (!p.loads && (p.reload -= world) <= 0) p.loads = SPEAR.loads;
  const a = p.spear;
  if (!a) return;
  a.age += world;
  // The spears land one after another. Against drones each spear takes its own target.
  while (a.landed < a.count && a.age >= SPEAR.flight + a.landed * SPEAR.gap) {
    const target = a.targets[a.landed++];
    if (target) {
      if (!target.gone) smash(p, target, fx);
    } else if (p.boss && !a.targets.length) damage(p, a.damage, fx);
  }
  if (a.landed >= a.count) p.spear = null;
}

function fight(p, dt, world, combo, fx) {
  const b = p.boss,
    rage = b.hp <= b.max / 2;
  if (p.outro) {
    p.outro -= dt;
    if (p.outro <= 0) {
      p.outro = 0;
      heal(p, 2, fx);
      p.strike = p.combo = p.rush = never;
      p.tries = 0;
      nextStage(p);
    }
    return;
  }
  // Follow the player. Eclipse skates just ahead, Doom floats further away.
  const doom = b.id === 'doom';
  const goal = doom ? Math.sin(p.time * 0.6) * 3 : clamp(p.x + (b.count % 2 ? -3.4 : 3.4), -7.5, 7.5);
  const spot = !doom && p.attack ? rivalSpot(p.attack, p) : { gap: doom ? 21 : 4.5 + 1.3 * Math.sin(p.time * 0.8), rate: 2.6 };
  b.gap += (spot.gap - b.gap) * (1 - Math.exp(-spot.rate * world));

  if (combo) {
    const before = p.real - dt - p.combo,
      now = p.real - p.combo;
    p.x = p.endX;
    COMBO_BEATS.forEach((beat, i) => {
      if (i && before < beat - 0.4 && now >= beat - 0.4) fx('warp');
      if (before >= beat || now < beat) return;
      p.comboHits = i + 1;
      // Time stands still for the boss, so all the damage lands with the last hit.
      if (i < 2) return fx('hit', i + 1);
      fx('slam');
      damage(p, COMBO_DAMAGE, fx, 4);
      addChaos(p, 14);
    });
    b.rest = Math.max(b.rest, 1);
    return;
  }
  if (inBlast(p)) {
    b.rest = Math.max(b.rest, 1.2);
    return;
  }
  if (inRush(p)) {
    const now = p.real - p.rush;
    p.x = p.endX;
    b.x = p.endX;
    RUSH_HITS.forEach((hit, i) => {
      if (now - dt < hit && now >= hit) damage(p, RUSH_DAMAGE[i], fx, 3 + i);
    });
    b.rest = Math.max(b.rest, 0.8);
    return;
  }
  const since = p.time - p.strike;
  if (since < KICK) {
    if (since > 0.3 * KICK) p.x = p.endX;
    if (since - world < CONTACT * KICK && since >= CONTACT * KICK)
      damage(p, 11 + 2 * level(p), fx, 1);
    if (since - world < CONTACT * KICK && since >= CONTACT * KICK) addChaos(p, 8);
    return;
  }
  b.x += ((spot.x ?? goal) - b.x) * (1 - Math.exp(-(spot.x === undefined ? 2.8 : spot.rate) * world));

  if (!p.attack) {
    b.rest -= world;
    if (b.rest > 0) return;
    const pool = (rage ? b.two : b.one).filter((k) => k !== b.last);
    b.last = (!rage && b.first[b.count]) || pool[Math.floor(Math.random() * pool.length)];
    b.count++;
    p.attack = startAttack(b.last, p, rage);
    fx('attack', b.last);
    return;
  }
  const a = p.attack;
  const over = stepAttack(a, p, world, (s, touched) => {
    if (s !== a) fx(s.wave ? 'wave' : 'impact');
    if (!touched || isGuarded(p) || p.homing) return;
    a.clean = false;
    hurt(p, fx);
  });
  // A flash warns where he comes back after a teleport.
  for (const s of a.strikes)
    if (a.kind === 'teleport' && s.x !== undefined && !s.seen) {
      s.seen = true;
      fx('snap');
    }
  if (over && !p.result) endAttack(p, fx);
}
function endAttack(p, fx) {
  const a = p.attack,
    b = p.boss;
  p.attack = null;
  p.attacks++;
  b.rest = b.hp <= b.max / 2 ? 1.15 : 1.6;
  if (!a.clean) return;
  // A clean dodge opens the guard and charges Chaos.
  p.dodges++;
  p.window = p.time + 1.6;
  addRings(p, 5, fx);
  p.score += 250;
  addChaos(p, 16);
  fx('perfect');
}

function releaseBlast(p, dt, fx) {
  // The recording rises for 0.72 seconds before its boom.
  const start = BLAST_HIT - 0.72,
    now = p.real - p.blast;
  if (now - dt < start && now >= start) fx('gather');
  if (p.blastDone || now < BLAST_HIT) return;
  p.blastDone = true;
  p.superLeft = 0.01; // The form ends together with the move.
  for (const o of p.objects) if (!o.gone && !['pad', 'capsule'].includes(o.type) && o.s > p.s && o.s < p.s + 90) smash(p, o, () => {});
  fx('blast');
  if (p.boss) damage(p, BLAST_DAMAGE, fx, 4);
}

function passGates(p, fx) {
  if (p.s < gateS(p, p.gate)) return;
  if (Math.abs(p.x - gateX(p.gate)) < 2.5 && Math.abs(p.alt - gateY(p.gate)) < 2.5) {
    p.score += 1000;
    fx('gate');
  }
  if (++p.gate < GATES || p.free) return; // the free run ends by time
  p.result = 'win';
  fx('win');
}
export { gateS };
