// Plays the whole game without graphics. Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, tick, command, retry, rank, stageId, level, isSuper, homingTarget, practice, MAX_HP, STAGES, SPEEDS } from './src/rules.js';
import { LANES, laneOf } from './src/course.js';
import { startAttack } from './src/attacks.js';
import { robot } from './src/robot.js';
import { skate, nextStyle, styleName } from './src/skating.js';

const quiet = () => {};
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
  for (let i = 0; i < 60 * 27; i++) tick(p, {}, 1 / 60, quiet);
  assert.equal(isSuper(p), false);
});
test('standing still loses', () => {
  const p = fresh();
  for (let i = 0; i < 60 * 200 && !p.result; i++) tick(p, {}, 1 / 60, quiet);
  assert.equal(p.result, 'down');
});
test('ring patterns are random, reachable and end on the road', () => {
  const names = new Set();
  for (let run = 0; run < 30; run++) {
    const p = fresh();
    p.chaos = 70;
    tick(p, {}, 1 / 60, quiet);
    names.add(p.rings3d.map((r) => r.x.toFixed(1) + '/' + r.y.toFixed(1)).join(' '));
    for (const r of p.rings3d) assert.ok(Math.abs(r.x) <= 8.5 && r.y > 0.5 && r.y < 3.2);
  }
  assert.ok(names.size >= 3, names.size + ' different roads');
});
test('a dash moves one lane, two dashes move two, and the wall bounces', () => {
  const p = fresh();
  p.objects = [];
  const dash = (key) => (command(p, key, quiet), command(p, key, quiet));
  dash('KeyA');
  steps(p, 60);
  assert.ok(Math.abs(p.x + 5.6) < 0.1, 'one lane left, got ' + p.x);
  dash('KeyD');
  dash('KeyD');
  steps(p, 60);
  assert.ok(Math.abs(p.x - 5.6) < 0.1, 'two lanes right, got ' + p.x);
  dash('KeyD');
  steps(p, 60);
  assert.ok(p.x < 8.5 && p.x > 6, 'bounced off the wall, got ' + p.x);
  assert.equal(p.hits, 0);
});
test('Super works once per boss fight and unlocks the punch rush', () => {
  const p = fresh();
  practice(p, 1);
  steps(p, 360);
  p.chaos = 100;
  command(p, 'KeyE', quiet);
  assert.ok(isSuper(p));
  steps(p, 150);
  const before = p.boss.hp;
  command(p, 'KeyF', quiet);
  steps(p, 410);
  assert.equal(before - p.boss.hp, 70, 'two charged punches');
  p.superLeft = 0;
  p.chaos = 100;
  command(p, 'KeyE', quiet);
  assert.equal(isSuper(p), false);
});
test('a homing attack knocks Eclipse out of his spin', () => {
  const p = fresh();
  practice(p, 1);
  steps(p, 400);
  p.attack = startAttack('spin', p, false);
  steps(p, 120);
  command(p, 'Space', quiet);
  steps(p, 14);
  const before = p.boss.hp;
  command(p, 'Space', quiet);
  steps(p, 40);
  assert.equal(p.attack, null);
  assert.equal(before - p.boss.hp, 12);
  assert.equal(p.hits, 0);
});
test('laser gates hurt beside the gap, and the capsule heals', () => {
  for (const [offset, hits] of [[0, 0], [6, 1]]) {
    const p = fresh();
    p.objects = [{ type: 'laser', x: 0, home: 0, s: p.s + 2, id: 0, gone: 0 }];
    p.x = offset;
    steps(p, 120);
    assert.equal(p.hits, hits);
  }
  const p = fresh();
  p.hp = 2;
  p.objects = [{ type: 'capsule', x: 0, home: 0, s: p.s + 2, id: 0, gone: 0 }];
  steps(p, 120);
  assert.equal(p.hp, 4);
});
test('neighbouring ring segments use different lanes', () => {
  for (let i = 0; i < 300; i++) {
    assert.notEqual(laneOf(i), laneOf(i + 1));
    assert.ok(LANES.includes(laneOf(i)));
  }
});

function steps(p, n) {
  for (let i = 0; i < n; i++) tick(p, {}, 1 / 120, quiet);
}
test('double Space smashes a drone, and does nothing without a target', () => {
  const p = fresh();
  p.objects = [];
  command(p, 'Space', quiet);
  steps(p, 12);
  command(p, 'Space', quiet);
  assert.equal(p.homing, null);
  const drone = { type: 'drone', x: 4.6, s: p.s + 20, gone: 0, hit: false, id: 0 };
  p.objects = [drone];
  assert.equal(homingTarget(p), drone);
  command(p, 'Space', quiet);
  steps(p, 30);
  assert.ok(drone.gone);
  assert.ok(p.vy > 0 && p.hits === 0, 'bounces off unhurt');
});
test('homing hits a boss at most three times per jump', () => {
  const p = fresh();
  practice(p, 1);
  steps(p, 310);
  const before = p.boss.hp;
  command(p, 'Space', quiet);
  for (let i = 0; i < 240; i++) command(p, 'Space', quiet), steps(p, 1);
  assert.equal(before - p.boss.hp, 9);
});
test('100 collected rings heal one point, but never above the maximum', () => {
  const p = fresh();
  p.objects = [];
  p.hp = 3;
  p.healRings = 99;
  const { keys } = robot(p);
  for (let i = 0; i < 400 && p.hp === 3; i++) tick(p, robot(p).keys || keys, 1 / 120, quiet);
  assert.equal(p.hp, 4);
  p.hp = MAX_HP;
  p.healRings = 99;
  for (let i = 0; i < 400; i++) tick(p, robot(p).keys, 1 / 120, quiet);
  assert.equal(p.hp, MAX_HP);
  assert.equal(p.healRings, 100);
});
test('in the tunnel he can skate over the ceiling and back to the floor', () => {
  const p = fresh();
  practice(p, 2);
  p.objects = [];
  p.s = p.tunnel.start + 60;
  let top = 0;
  for (let i = 0; i < 120 * 4 && !(top > 20 && Math.abs(p.x) < 2); i++) {
    p.s = Math.min(p.s, p.tunnel.end - 60);
    tick(p, { KeyD: true }, 1 / 120, quiet);
    top = Math.max(top, Math.abs(p.x));
    assert.ok(Math.abs(p.x) < 22.1);
  }
  assert.ok(top > 20 && Math.abs(p.x) < 2, 'full circle, highest ' + top.toFixed(1));
});
test('Super Shadow throws two volleys of five spears, then they reload', () => {
  const p = fresh();
  practice(p, 1);
  steps(p, 400);
  p.chaos = 100;
  command(p, 'KeyE', quiet);
  const before = p.boss.hp;
  for (let i = 0; i < 4; i++) {
    command(p, 'KeyV', quiet);
    steps(p, 72);
  }
  assert.equal(before - p.boss.hp, 40, 'ten spears of four damage');
  steps(p, 240);
  command(p, 'KeyV', quiet);
  assert.ok(p.spear, 'reloaded');
});
test('the road stays calm for three seconds after the tunnel', () => {
  const p = fresh();
  practice(p, 2);
  p.objects = [];
  p.s = p.tunnel.end + 1;
  steps(p, 120 * 2);
  assert.equal(stageId(p), 'flood');
  steps(p, 120 * 1.5);
  assert.equal(stageId(p), 'doom');
});

test('the free run lasts two minutes, has no enemies and cannot be lost', () => {
  for (const careful of [true, false]) {
    const p = fresh(true), seen = new Set();
    while (!p.result && p.real < 130) {
      seen.add(stageId(p));
      assert.equal(p.boss, null);
      assert.ok(!p.objects.some((o) => o.type === 'drone'));
      const { keys, jump } = careful ? robot(p) : { keys: {} };
      if (jump) command(p, 'Space', quiet);
      tick(p, keys, 1 / 60, quiet);
    }
    assert.equal(p.result, 'win');
    assert.ok(Math.abs(p.real - 120) < 0.1);
    assert.deepEqual([...seen], ['run', 'flood', 'escape']);
  }
});
test('Super Shadow flies up and down, boosts, and lands when the form ends', () => {
  const p = fresh(true);
  p.objects = [];
  steps(p, 60);
  command(p, 'KeyE', quiet);
  for (let i = 0; i < 120; i++) tick(p, { KeyW: true }, 1 / 120, quiet);
  assert.ok(p.alt > 4 && p.alt <= 5.5, 'height ' + p.alt);
  const before = p.speed;
  command(p, 'Space', quiet);
  assert.ok(p.speed > before + 30 && p.y === 0, 'a boost, not a jump');
  for (let i = 0; i < 120; i++) tick(p, { KeyS: true }, 1 / 120, quiet);
  assert.equal(p.alt, 0);
  for (let i = 0; i < 120; i++) tick(p, { KeyW: true }, 1 / 120, quiet);
  p.superLeft = 0.001;
  steps(p, 240);
  assert.equal(isSuper(p), false);
  assert.equal(p.alt, 0);
});
test('all three skating styles move smoothly', () => {
  const names = new Set();
  for (let n = 0; n < 3; n++) {
    names.add(styleName());
    const spot = () => ({ x: 0, y: 0, z: 0 }), pivot = { position: spot(), rotation: spot() };
    const angles = [], keep = (...a) => angles.push(...a), finger = () => [keep, keep, keep];
    const limbs = [1, -1].map((side) => ({ side, leg: [0.3, 0.45], thigh: keep, knee: keep, ankle: keep, arm: keep, elbow: keep, wrist: keep, fingers: [finger()] }));
    let last = null;
    for (let t = 0; t < 4; t += 1 / 120) {
      angles.length = 0;
      pivot.position.y = 5; // the model code leaves its own height here: every style has to reset it
      skate({ t, skateTime: t, skating: true, air: false, glide: 0, pace: 0.6, turn: 0, steer: 0, state: { speed: 40, carve: 0 }, land: 0, progress: 0, strike: 0, kick: 0, running: true, blend: 0.2, pivot, spine: keep, head: keep, limbs });
      assert.equal(pivot.position.y, 0);
      assert.ok(angles.every(Number.isFinite));
      if (last) angles.forEach((a, i) => assert.ok(Math.abs(a - last[i]) < 0.35, styleName() + ' jumps'));
      last = [...angles];
    }
    nextStyle(fresh());
  }
  assert.equal(names.size, 3);
});
