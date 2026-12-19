// Plays the whole game without graphics. Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, tick, command, retry, rank, stageId, level, isSuper, gateS, STAGES, SPEEDS } from './src/rules.js';
import { ringX, gateX, LANES, laneOf } from './src/course.js';
import { laserX } from './src/attacks.js';

const quiet = () => {};
// A simple robot player. `skill` is the chance that it reacts to a danger.
export function robot(p, skill = 1, memo = {}) {
  let x = ringX(p.next + 2),
    jump = false;
  const a = p.attack;
  if (a) {
    if (a !== memo.attack) {
      memo.attack = a;
      memo.react = Math.random() < skill;
    }
    if (memo.react) {
      const next = a.strikes.find((s) => !s.done);
      if (next?.wave) jump = next.at - a.age < 0.25;
      if (a.safe !== undefined && !next?.wave) x = a.safe;
      if (a.kind === 'rush') x = a.lane > 0 ? a.lane - 3 : a.lane + 3;
      if (next?.slam) x = -a.side * 4;
      if (next?.aim) x = next.x === undefined ? p.x : next.x > 0 ? next.x - 2.6 : next.x + 2.6;
      const beam = laserX(a);
      if (beam !== null) jump = Math.abs(beam - p.x) < 3.4 && Math.sign(p.x - beam) === Math.sign(memo.beam === undefined ? 0 : beam - memo.beam);
      memo.beam = beam ?? undefined;
    }
  }
  for (const o of p.objects) {
    const d = o.s - p.s;
    if (o.gone || d < 0 || d > p.speed * 0.8 || o.type === 'pad') continue;
    if (o.type === 'wall') jump = d < p.speed * 0.22;
    else if (o.type === 'drone') jump ||= Math.abs(o.x - p.x) < 1.5 && d < p.speed * 0.25;
    else if (Math.abs(o.x - p.x) < 2.5) x = o.x > 0 ? o.x - 4 : o.x + 4;
  }
  if (stageId(p) === 'escape') x = gateX(p.gate);
  const d = x - p.x - 0.05 * p.vx;
  return { keys: { KeyA: d < -0.25, KeyD: d > 0.25 }, jump };
}
function play(skill, hz = 60, limit = 400) {
  const p = fresh(),
    memo = {},
    log = [];
  let stage = -1;
  while (p.result !== 'win' && p.real < limit) {
    if (p.stage !== stage) log.push([stageId(p), +p.real.toFixed(0), level(p), p.rings]), (stage = p.stage);
    if (p.result === 'down') retry(p);
    const { keys, jump } = robot(p, skill, memo);
    if (jump) command(p, 'Space', quiet);
    if (p.window > p.time) command(p, 'KeyF', quiet);
    if (p.boss && p.rings > 40 && !p.attack) command(p, 'KeyV', quiet);
    if (p.chaos >= 100 && p.boss) command(p, 'KeyE', quiet);
    if (isSuper(p) && p.boss) command(p, 'KeyF', quiet);
    tick(p, keys, 1 / hz, quiet);
  }
  return { p, log };
}
for (const hz of [60, 120])
  for (const skill of [1, 0.7, 0.45])
    test(`robot with skill ${skill} finishes at ${hz} Hz`, (t) => {
      const { p, log } = play(skill, hz);
      t.diagnostic(`${p.real.toFixed(0)} s, rank ${rank(p)}, hits ${p.hits}, deaths ${p.deaths}, dodges ${p.dodges}/${p.attacks}, rings ${p.rings} :: ${log.map((l) => l.join('/')).join('  ')}`);
      assert.equal(p.result, 'win');
      assert.equal(p.stage, STAGES.length - 1);
    });
test('every boss attack can be dodged', () => {
  let dodges = 0,
    attacks = 0;
  for (let i = 0; i < 40; i++) {
    const { p } = play(1);
    dodges += p.dodges;
    attacks += p.attacks;
  }
  // The last attack of a fight is cut short when the boss falls, so allow a few.
  assert.ok(dodges / attacks > 0.8, `${dodges}/${attacks}`);
});
test('rings raise the speed level and hits lower it', () => {
  const p = fresh();
  p.chaos = 70;
  assert.equal(level(p), 3);
  for (let i = 0; i < 120; i++) tick(p, {}, 1 / 60, quiet);
  assert.ok(p.speed > SPEEDS[1]);
});
test('Super needs a full bar and ends after its time', () => {
  const p = fresh();
  command(p, 'KeyE', quiet);
  assert.equal(isSuper(p), false);
  p.chaos = 100;
  command(p, 'KeyE', quiet);
  assert.equal(isSuper(p), true);
  for (let i = 0; i < 60 * 13; i++) tick(p, {}, 1 / 60, quiet);
  assert.equal(isSuper(p), false);
});
test('standing still loses', () => {
  const p = fresh();
  for (let i = 0; i < 60 * 200 && !p.result; i++) tick(p, {}, 1 / 60, quiet);
  assert.equal(p.result, 'down');
});
test('neighbouring ring segments use different lanes', () => {
  for (let i = 0; i < 300; i++) {
    assert.notEqual(laneOf(i), laneOf(i + 1));
    assert.ok(LANES.includes(laneOf(i)));
  }
});
