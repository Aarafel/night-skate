import { cadence } from './skating.js';
import { ringPath, ringZ, clamp, gates } from './course.js';
import { KICK, CONTACT } from './combat.js';
export const duration = 60,
  cost = 20,
  transform = 50;
export const ringValue = (i) => (i % 4 === 3 ? 5 : 1);
// Points reward staying clean, collecting on the racing line and using counters.
export function grade(p) {
  const n =
    p.hp * 6 +
    Math.min(25, p.pickups / 4) +
    Math.min(20, p.dodges * 5) +
    p.broken * 5 +
    p.exit * 2.5 +
    (p.comboHits === 4 ? 5 : 0);
  return n >= 88 ? 'S' : n >= 73 ? 'A' : n >= 56 ? 'B' : 'C';
}
export function fresh() {
  return {
    time: 0,
    real: 0,
    slowUntil: 0,
    controlUsed: false,
    blast: -10,
    combo: -10,
    comboHits: 0,
    hitReal: -10,
    x: 0,
    y: 0,
    s: 0,
    vy: 0,
    vx: 0,
    speed: 0,
    hp: 5,
    rings: 0,
    score: 0,
    pickups: 0,
    dodges: 0,
    lock: null,
    spinHit: false,
    ball: -10,
    tap: -10,
    dash: -10,
    dashSide: 0,
    lastSteer: -10,
    button: '',
    spinCooldown: 0,
    pattern: Math.floor(Math.random() * 3),
    droneX: 0,
    phase: 0,
    skate: 0,
    next: 0,
    enemy: 2,
    gap: 7,
    guard: 50,
    broken: 0,
    active: false,
    window: 0,
    turn: 0,
    impact: -10,
    hurt: -10,
    strike: -10,
    superAt: Infinity,
    shot: -10,
    used: false,
    notice: '',
    until: 0,
    exit: 0,
    result: '',
    gate: 0,
    serial: 0,
  };
}
function hint(p, msg) {
  p.notice = msg;
  p.until = p.time + 0.82;
}
export const isSuper = (p) => p.time >= p.superAt && p.time < 55;
export function command(p, key, fx) {
  if (p.result) return;
  const t = p.time;
  if (p.real - p.combo < 2.3) return;
  if (p.active && p.guard && isSuper(p) && t - p.strike > KICK && t - p.shot > 0.45) {
    if (key === 'KeyX' && !p.controlUsed && t < 54.5) {
      p.controlUsed = true;
      p.slowUntil = p.real + 3;
      fx('control');
      return;
    }
    if (key === 'KeyB' && p.blast < 0) {
      p.blast = p.real;
      fx('charge');
      p.gap = 12;
      if (p.warn) {
        p.serial++;
        p.warn = null;
      }
      impact(p, fx, 25);
      return;
    }
    if (key === 'KeyF' && p.real < p.slowUntil && t < 54.64) {
      if (p.rings < 20) return hint(p, '20 RINGS NEEDED');
      p.rings -= 20;
      p.combo = p.real;
      p.comboHits = 0;
      p.startX = p.x;
      p.endX = p.enemy;
      p.side = p.enemy > 0 ? -1 : 1;
      p.y = p.vy = p.vx = 0;
      p.window = 0;
      if (p.warn) {
        p.serial++;
        p.warn = null;
      }
      fx('snap');
      return;
    }
  }
  if (key === 'KeyA' || key === 'KeyD') {
    if (key === p.button && t - p.lastSteer < 0.29 && t - p.dash > 0.8) {
      p.dash = t;
      p.dashX = p.x;
      p.dashSide = key === 'KeyD' ? 1 : -1;
      fx('launch');
    }
    p.lastSteer = t;
    p.button = key;
    return;
  }
  if (key === 'Space' && t >= 12.4 && t < 14 && p.ball < 0) {
    if (t - p.tap <= 0.38) {
      p.ball = t;
      p.ballX = p.x;
      p.ballY = p.y;
      fx('snap');
      return;
    }
    p.tap = t;
  }
  if (t - p.ball < 0.72) return;
  if (key === 'Space' && p.y === 0 && t - p.strike > KICK) {
    p.vy = 10.8;
    fx('jump');
    return;
  }
  if (!['KeyF', 'KeyV'].includes(key)) return;
  if (!p.active || !p.guard || t - p.strike < KICK || t - p.shot < 0.45) return;
  if (key === 'KeyV') {
    if (!isSuper(p) || p.used) return;
    p.shot = t;
    p.used = true;
    fx('arc');
    return;
  }
  if (p.rings < cost) return hint(p, '20 RINGS NEEDED');
  if (p.window <= t) return hint(p, 'EVADE FIRST');
  p.rings -= cost;
  p.strike = t;
  p.window = 0;
  p.startX = p.x;
  p.endX = p.enemy;
  p.startGap = p.gap;
  p.side = p.endX > 0 ? -1 : 1;
  p.y = p.vy = 0;
  fx('snap');
}
function impact(p, fx, damage = 25) {
  p.guard = Math.max(0, p.guard - damage);
  p.impact = p.time;
  p.hitReal = p.real;
  if (damage !== 5) p.window = 0;
  p.score += damage === 5 ? 100 : 1000;
  fx('hit', p.real - p.combo < 2.3 ? p.comboHits : 0);
  if (!p.guard) p.broken++;
}
function hurt(p, fx) {
  if (p.time - p.hurt < 1) return;
  p.hurt = p.time;
  p.hp--;
  p.rings = Math.max(0, p.rings - 10);
  fx('hurt');
  if (p.hp <= 0) p.result = 'Out of health';
}
// Three readable attacks per duel. Commit the aim when the warning begins.
const attacks = [
  ['split', 'wave', 'rush'],
  ['wave', 'barrage', 'rush'],
];
export function tick(p, keys, dt, fx) {
  if (p.result) return;
  // Player input and combo timing use real seconds. Enemy warnings use world time.
  const before = p.real;
  p.real += dt;
  const comboAge = p.real - p.combo;
  const inCombo = comboAge < 2.3;
  const playerDt = dt;
  if (p.real < p.slowUntil || inCombo) dt *= 0.15;
  if (before < p.blast + 0.21 && p.real >= p.blast + 0.21) fx('explosion');
  if (before < p.slowUntil && p.real >= p.slowUntil) fx('release');
  if (p.time >= 39.5 && p.time < 40 && p.rings >= 50) dt *= 0.62;
  const prev = p.time,
    t = (p.time = Math.min(duration, prev + dt));
  const phase = (p.phase = t < 20 ? 0 : t < 40 ? 1 : t < 55 ? 2 : 3);
  if (t >= 40 && t < 55 && p.superAt === Infinity && p.rings >= transform) {
    p.rings -= transform;
    p.superAt = t;
    fx('surge');
  }
  const golden = isSuper(p);
  if ((t >= 35 && p.broken < 1) || (t >= 55 && p.broken < 2)) {
    p.result = 'Eclipse escaped';
    return;
  }
  const steer = Number(!!(keys.KeyD || keys.ArrowRight)) - Number(!!(keys.KeyA || keys.ArrowLeft));
  p.turn += (steer - p.turn) * (1 - Math.exp(-16 * dt));
  p.vx += (steer * 12 - p.vx) * (1 - Math.exp(-17 * dt));
  p.x = clamp(p.x + (p.vx + (t - p.dash < 0.17 ? p.dashSide * 18 : 0)) * playerDt, -6.8, 6.8);
  p.vy -= 29 * dt;
  p.y = Math.max(0, p.y + p.vy * dt);
  if (!p.y) p.vy = 0;
  const homing = t - p.ball;
  if (homing < 0.72) {
    p.x = p.ballX;
    p.vx = p.vy = 0;
    p.y = homing < 0.28 ? p.ballY + ((1.05 - p.ballY) * homing) / 0.28 : (1.05 * (0.72 - homing)) / 0.44;
  }
  const throttle =
    keys.KeyW || keys.ArrowUp || keys.ShiftLeft ? 7 : keys.KeyS || keys.ArrowDown ? -6 : 0;
  const target = phase === 3 ? 47 : ((golden ? 35 : 28) + throttle) * Math.min(1, 0.35 + t * 0.65);
  p.speed += (target - p.speed) * (1 - Math.exp(-9 * dt));
  p.s += p.speed * dt;
  p.skate += playerDt * cadence(p) * (golden ? 1.08 : 1);
  // Lock the target before launch. Steering after the warning beats the missile.
  if (t < 19) {
    for (const at of [6, 8.6]) {
      if (prev < at - 1.55 && t >= at - 1.55) {
        p.lock = { at, x: p.x };
        fx('alert');
      }
      if (prev < at - 0.65 && t >= at - 0.65) fx('launch');
      if (prev < at && t >= at) {
        if (Math.abs(p.x - p.lock.x) < 1.55 && p.y < 1) hurt(p, fx);
        else {
          p.rings += 5;
          fx('open');
        }
        p.lock = null;
      }
    }
    if (prev < 11 && t >= 11) {
      if (p.y < 0.84) hurt(p, fx);
      else p.rings += 5;
    }
    if (prev < 12.4 && t >= 12.4) p.droneX = p.x;
    if (prev - p.ball < 0.28 && homing >= 0.28) {
      p.spinHit = true;
      p.rings += 10;
      p.score += 500;
      fx('explosion');
    }
    if (prev < 17.55 && t >= 17.55) fx('snap');
    if (prev < 18 && t >= 18) fx('explosion');
  }

  while (ringZ(p.next) <= p.s + 0.8) {
    if (t < 55 && Math.abs(p.x - ringPath(p.next)) < 1.78 && p.y < 2.1) {
      p.pickups++;
      p.rings += ringValue(p.next);
      p.score += 100;
      fx('ring');
    }
    p.next++;
  }
  if ((phase === 1 && t < 35) || phase === 2) {
    if (!p.active || (prev < 40 && t >= 40)) {
      p.active = true;
      p.guard = phase === 2 ? 75 : 50;
      p.window = 0;
      p.serial = 0;
      p.warn = null;
      p.enemy = 3;
      p.gap = phase === 1 ? 5 : 8;
    }
    const age = t - phase * 20;
    if (inCombo) {
      p.x = p.endX;
      p.vx = p.y = p.vy = 0;
      p.enemy = p.endX;
      for (const beat of [0.35, 0.75, 1.15, 1.95]) {
        if (before - p.combo < beat - 0.16 && comboAge >= beat - 0.16 && beat > 0.35) fx('snap');
        if (before - p.combo < beat && comboAge >= beat) {
          p.comboHits++;
          if (p.guard) impact(p, fx, 10);
          if (beat === 1.95) {
            p.gap = 10;
            fx('explosion');
          }
        }
      }
      return;
    }
    const elapsed = t - p.strike;
    if (elapsed < KICK) {
      if (elapsed >= 0.3 * KICK) {
        p.x = p.endX;
        p.vx = 0;
      }
      if (prev - p.strike < CONTACT * KICK && elapsed >= CONTACT * KICK) impact(p, fx, golden ? 30 : 25);
    } else {
      p.enemy +=
        (clamp(p.x + (p.serial % 2 ? -2.7 : 2.7), -5.8, 5.8) - p.enemy) * (1 - Math.exp(-3 * dt));
      p.gap += (4 + 0.9 * Math.cos(age * 2) - p.gap) * (1 - Math.exp(-3 * dt));
    }
    if (prev - p.shot < 0.34 && t - p.shot >= 0.34 && p.guard) impact(p, fx, 20);
    if (!p.guard) {
      p.warn = null;
      return;
    }
    const fire = 2.55 + 3.48 * p.serial;
    if (
      p.y > 1 &&
      Math.abs(p.x - p.enemy) < 1.2 &&
      p.warn?.kind === 'rush' &&
      p.warn.at - t < 0.16 &&
      p.spinCooldown < t
    ) {
      impact(p, fx, 5);
      p.spinCooldown = t + 0.8;
      if (!p.guard) {
        p.warn = null;
        return;
      }
    }
    if (p.serial < 4 && !p.warn && age >= fire - 1.5) {
      p.warn = {
        kind: attacks[phase - 1][
          p.serial === 0 ? 0 : phase === 2 && p.serial === 1 ? 1 : (p.serial + p.pattern) % 3
        ],
        safe: Math.abs(p.x) > 2.4 ? 0 : (p.serial + p.pattern) % 2 ? 4.6 : -4.6,
        lane: p.x,
        at: phase * 20 + fire,
        side: p.x > 0 ? -1 : 1,
      };
      fx(p.warn.kind);
    }
    if (p.warn && age >= fire) {
      const w = p.warn,
        d = p.x - w.lane;
      const avoided =
        w.kind === 'wave'
          ? p.y > 0.66
          : w.kind === 'split'
            ? Math.abs(p.x - w.safe) < 2.3
            : w.kind === 'barrage'
              ? Math.abs(d) > 1.65 || p.y > 0.85
              : Math.abs(d) > 1.55 || (w.kind === 'rush' && p.y > 0.8);
      if (avoided || elapsed < KICK || t - p.dash < 0.22) {
        p.window = t + 1.46;
        p.score += 200;
        if (avoided) {
          p.rings += 5;
          p.dodges++;
          fx('perfect');
        }
        fx('open');
      } else hurt(p, fx);
      p.warn = null;
      p.serial++;
    }
  } else {
    p.active = false;
    p.warn = null;
    p.window = 0;
  }
  if (phase === 3 && p.gate < gates.length && t >= gates[p.gate].at - 1e-7) {
    const target = gates[p.gate++];
    if (Math.abs(p.x - target.x) < 2.35) {
      p.exit++;
      p.score += 500;
      fx('gate');
    } else hurt(p, fx);
    if (p.gate === 4 && !p.result) {
      p.result = p.exit >= 3 ? 'Stage clear' : 'Missed the gates';
      fx(p.exit >= 3 ? 'win' : 'hurt');
    }
  }
}
