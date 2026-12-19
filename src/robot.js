// A simple robot player. The tests use it, and `?auto` shows it in the browser.
import { gateX, gateY, sideways } from './course.js';
import { stageId, homingTarget, HOMING } from './rules.js';
import { laserX } from './attacks.js';

// `skill` is the chance that it reacts to a danger.
export function robot(p, skill = 1, memo = {}) {
  let x = (p.rings3d.find((r) => r.s > p.s + p.speed * 0.22) || p).x,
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
      if (a.kind === 'spin') jump = next && next.at - a.age < 0.7;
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
    else if (o.type === 'laser') x = o.x;
    else if (o.type === 'capsule') continue;
    else if (o.type === 'drone') jump ||= Math.abs(sideways(o.x, p.x)) < 1.5 && d < p.speed * 0.25;
    else if (Math.abs(sideways(o.x, p.x)) < 2.5) x = o.x > 0 ? o.x - 4.4 : o.x + 4.4;
  }
  if (stageId(p) === 'escape') x = gateX(p.gate);
  const d = (p.tunnel ? sideways(x, p.x) : x - p.x) - 0.05 * p.vx;
  // In the air Space is the homing attack. On the ground, jump at a boss that is resting.
  if (p.y > 0) jump = p.vy < 5 && !!homingTarget(p);
  else if (p.boss && !a && p.boss.rest > 0.9 && p.stageAge > 3 && p.time >= p.bossReady && p.chain < HOMING.bossHits) jump = true;
  const climb = stageId(p) === 'escape' ? gateY(p.gate) - p.alt : 0;
  return { keys: { KeyA: d < -0.25, KeyD: d > 0.25, KeyW: climb > 0.4, KeyS: climb < -0.4 }, jump };
}
