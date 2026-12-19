import { ringPath } from './src/course.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, tick, command, isSuper, grade } from './src/race.js';
import { gates } from './src/course.js';
const quiet = () => {};
test('no attacks outside a duel, no kick without an opening', () => {
  const p = fresh();
  p.rings = 60;
  command(p, 'KeyF', quiet);
  p.active = true;
  command(p, 'KeyF', quiet);
  assert.equal(p.rings, 60);
  p.window = 1;
  command(p, 'KeyF', quiet);
  assert.equal(p.rings, 40);
  command(p, 'KeyF', quiet);
  assert.equal(p.rings, 40);
});
test('idle player loses, restart clears damage', () => {
  const p = fresh();
  for (let i = 0; i < 3601; i++) tick(p, {}, 1 / 60, quiet);
  assert.equal(p.hp, 0);
  assert.equal(p.result, 'Out of health');
  assert.equal(fresh().hp, 5);
});
for (const pattern of [0, 1, 2])
  for (const hz of [30, 60, 120])
    test('complete course at ' + hz + ' Hz, pattern ' + pattern, () => {
      const p = fresh();
      p.pattern = pattern;
      let count = 0;
      function fx(kind) {
        if (kind === 'surge') count++;
      }
      for (let i = 0; i <= 62 * hz && !p.result; i++) {
        const w = p.warn,
          t = p.time;
        let x = t < 20 ? ringPath(p.next + 1) : t >= 55 ? gates[p.gate].x : 0;
        if (p.lock) x = p.lock.x + (p.lock.x > 0 ? -3 : 3);
        if (t >= 12.4 && t < 14) x = p.droneX;
        if ((t > 10.59 && t < 10.8) || (t > 13.58 && t < 13.8 && p.tap < 0)) command(p, 'Space', fx);
        if (['wave', 'rush'].includes(w?.kind) && w.at - t < 0.43) command(p, 'Space', fx);
        if (t > 13.7 && t < 13.78 && !p.spinHit) command(p, 'Space', fx);
        if (w?.kind === 'lane' || w?.kind === 'barrage') x = w.lane + (w.lane > 0 ? -3 : 3);
        if (w?.kind === 'split') x = w.safe;
        if (p.window > t && p.window - t < 1.08) command(p, t > 45 && !p.used ? 'KeyV' : 'KeyF', fx);
        const d = x - p.x - 0.06 * p.vx;
        tick(p, { KeyA: d < -0.25, KeyD: d > 0.25 }, 1 / hz, fx);
        if (t > 41 && t < 54) assert.ok(isSuper(p));
      }
      assert.equal(p.hp, 5);
      assert.equal(p.spinHit, true);
      assert.equal(count, 1);
      assert.equal(p.broken, 2);
      assert.equal(p.used, true);
      assert.equal(p.exit, 4);
      assert.equal(p.result, 'Stage clear');
    });

test('combat windows respect approach and recovery', () => {
  const p = fresh();
  for (let i = 0; i < 3000; i++) {
    tick(p, {}, 1 / 60, quiet);
    if (p.time < 20 || (p.time >= 35 && p.time < 40)) {
      assert.equal(p.active, false);
      assert.ok(!p.warn);
    }
  }
});
test('water fades continuously at both ends', async () => {
  const { waterDepth } = await import('./src/course.js');
  assert.equal(waterDepth(700), 0);
  assert.equal(waterDepth(1000), 1);
  assert.equal(waterDepth(1510), 0);
  for (let s = 700; s <= 1510; s++) assert.ok(Math.abs(waterDepth(s + 1) - waterDepth(s)) < 0.012);
});

test('standing in both strikes and missing the jump costs three health', () => {
  const p = fresh(),
    events = [];
  for (let i = 0; i < 19 * 60; i++) tick(p, {}, 1 / 60, (id) => events.push(id));
  assert.equal(p.hp, 2);
  assert.equal(p.spinHit, false);
  assert.equal(events.filter((id) => id === 'launch').length, 2);
  assert.equal(events.filter((id) => id === 'explosion').length, 1);
  assert.ok(p.rings >= 0);
});
test('Super covers more ground and cycles the same skating clock faster', () => {
  const normal = fresh(),
    gold = fresh();
  for (const p of [normal, gold]) Object.assign(p, { time: 40, broken: 1, s: 1100, speed: 28 });
  gold.rings = 50;
  for (let i = 0; i < 60; i++) for (const p of [normal, gold]) tick(p, {}, 1 / 60, quiet);
  assert.ok(gold.s > normal.s && gold.skate > normal.skate);
});

test('Chaos Ball requires the prompt and returns to the launch lane', () => {
  const p = fresh();
  command(p, 'Space', quiet);
  command(p, 'Space', quiet);
  assert.ok(p.ball < 0);
  Object.assign(p, { time: 12.8, x: -2, droneX: 2, y: 0, vy: 0 });
  command(p, 'Space', quiet);
  tick(p, {}, 0.12, quiet);
  command(p, 'Space', quiet);
  for (let i = 0; i < 50; i++) tick(p, {}, 1 / 60, quiet);
  assert.equal(p.spinHit, true);
  assert.equal(p.x, -2);
  assert.equal(p.y, 0);
});
test('Control and Blast leave a final opening for a counter', () => {
  const p = fresh();
  Object.assign(p, {
    time: 41,
    real: 41,
    phase: 2,
    active: true,
    guard: 75,
    superAt: 40,
    rings: 70,
    broken: 1,
  });
  const events = [];
  const fx = (id) => events.push(id);
  command(p, 'KeyX', fx);
  command(p, 'KeyF', fx);
  for (let i = 0; i < 180; i++) tick(p, {}, 1 / 60, fx);
  assert.ok(Math.abs(p.time - 41.45) < 0.01);
  assert.equal(p.guard, 35);
  assert.equal(p.comboHits, 4);
  assert.equal(events.filter((id) => id === 'hit').length, 4);
  assert.equal(p.rings, 50);
  assert.equal(events.filter((id) => id === 'explosion').length, 1);
  events.length = 0;
  command(p, 'KeyB', fx);
  command(p, 'KeyB', fx);
  assert.equal(p.guard, 10);
  assert.equal(p.broken, 1);
  for (let i = 0; i < 16; i++) tick(p, {}, 1 / 60, fx);
  assert.equal(events.filter((id) => id === 'explosion').length, 1);
});

test('single space remains a jump and double steering has a cooldown', () => {
  const p = fresh();
  p.time = 12.6;
  command(p, 'Space', quiet);
  command(p, 'KeyD', quiet);
  tick(p, {}, 0.1, quiet);
  command(p, 'KeyD', quiet);
  const dash = p.dash;
  tick(p, {}, 0.1, quiet);
  command(p, 'KeyD', quiet);
  assert.equal(p.dash, dash);
  assert.ok(p.x > 1 && p.y > 0 && p.ball < 0);
});
test('a failed first duel ends before the transformation', () => {
  const p = fresh();
  p.time = 34.99;
  tick(p, {}, 0.02, quiet);
  assert.equal(p.result, 'Eclipse escaped');
});
test('blast cancels the barrage and cannot retrigger', () => {
  const p = fresh();
  Object.assign(p, {
    time: 45,
    real: 45,
    active: true,
    superAt: 40,
    broken: 1,
    serial: 1,
    warn: { kind: 'barrage', at: 46.03, lane: 0 },
  });
  command(p, 'KeyB', quiet);
  command(p, 'KeyB', quiet);
  assert.equal(p.guard, 25);
  assert.equal(p.warn, null);
  assert.equal(p.serial, 2);
});

test('victory grades use pickups and evades as well as health', () => {
  const p = Object.assign(fresh(), { hp: 1, exit: 3, broken: 2 });
  assert.equal(grade(p), 'C');
  Object.assign(p, { pickups: 100, dodges: 4, hp: 5, exit: 4, comboHits: 4 });
  assert.equal(grade(p), 'S');
});
test('three gates win and two gates lose', () => {
  for (const hits of [2, 3]) {
    const p = Object.assign(fresh(), { broken: 2, time: 55, phase: 3 });
    for (let i = 0; i < 310; i++) {
      if (p.result) break;
      p.x = p.gate < hits ? gates[p.gate].x : 6.7;
      tick(p, {}, 1 / 60, quiet);
    }
    assert.equal(p.result, hits === 3 ? 'Stage clear' : 'Missed the gates');
  }
});
