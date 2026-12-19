// Shows Shadow or Super Shadow in the pose that matches the rules state.
import * as T from 'three';
import { loadShadow } from './shadow.js';
import { createAura } from './aura.js';
import { createWake } from './wake.js';
import { createChaosTrail } from './chaosTrail.js';
import { createGhosts } from './ghosts.js';
import { createBodyEnergy } from './energy.js';
import { createSplash } from './splash.js';
import { waterDepth } from './course.js';
import { powerEffects } from './power.js';
import { KICK, CONTACT } from './combat.js';
import { COMBO_BEATS, COMBO_TIME, isSuper, level } from './rules.js';
const { smoothstep: smooth, clamp, lerp } = T.MathUtils;
const CLIPS = ['kick', 'Roundhouse Kick', 'Mma Kick', 'Spin Flip Kick'];

// Work out which hit of an attack we are in (beat) and how far through it (u).
export function strikeState(p) {
  const time = p.real - p.combo;
  if (time < COMBO_TIME) {
    const beat = time < 0.56 ? 0 : time < 0.96 ? 1 : time < 1.42 ? 2 : 3;
    // Hold the contact pose for a moment, then catch up. This sells the impact.
    const raw = time - COMBO_BEATS[beat],
      hold = beat === 3 ? 0.067 : 0.046;
    const offset = raw <= 0 ? raw : Math.max(0, raw - hold) * 1.28;
    const u = clamp(CONTACT + offset / (beat === 3 ? 0.83 : 0.4), 0.001, 0.999);
    return { combo: true, beat, time, u };
  }
  const age = p.time - p.strike;
  return age < KICK ? { combo: false, beat: 0, time: age, u: clamp(age / KICK, 0, 1) } : null;
}

// Where the chaos trail leaves his body: bone, width in metres, heat level from which it burns.
const STREAMS = [
  { bone: 'EffectJet5_L', width: 0.3, from: 0 }, { bone: 'EffectJet5_R', width: 0.3, from: 0 },
  { bone: 'Hand_L', width: 0.24, from: 0.3 }, { bone: 'Hand_R', width: 0.24, from: 0.3 },
  { bone: 'Spine', width: 0.6, from: 0.45 }, { bone: 'Hips', width: 0.5, from: 0.5 },
  { bone: 'Needle1_B_L', width: 0.34, from: 0.55 }, { bone: 'Needle1_B_R', width: 0.34, from: 0.55 },
  { bone: 'Needle1_U_L', width: 0.3, from: 0.6 }, { bone: 'Needle1_U_R', width: 0.3, from: 0.6 },
];

export async function createPlayer(scene) {
  const hero = await loadShadow(),
    gold = await loadShadow(hero.restAngles);
  scene.add(hero.root, gold.root);
  const ghosts = createGhosts(scene, [hero, gold]);
  const aura = createAura(scene),
    wake = createWake(scene),
    trail = createChaosTrail(scene, STREAMS),
    splash = createSplash(scene),
    energy = createBodyEnergy(scene),
    power = powerEffects(scene),
    bolt = makeBolt(scene);
  const spot = new T.Vector3(),
    body = new T.Vector3();
  let heat = 0;
  const clearTrails = () => [wake, trail, splash].forEach((effect) => effect.clear());

  return {
    clear() {
      clearTrails();
      heat = 0;
    },
    // `target` is the point a kick flies to. Returns what the camera needs to know.
    update(p, t, dt, target, moving, hit) {
      const golden = isSuper(p),
        actor = golden ? gold : hero,
        doom = p.boss?.id === 'doom';

      // Teleport: invisible for an instant between the road and the boss.
      const end = hit?.combo ? COMBO_TIME : KICK;
      const flight = hit ? smooth(hit.time, 0.06, 0.2) * (1 - smooth(hit.time, end - 0.16, end - 0.02)) : 0;
      const vanished =
        hit &&
        ((hit.time > 0.06 && hit.time < 0.19) ||
          (hit.combo && hit.beat && hit.u < 0.12) ||
          (doom && hit.time > end - 0.15));
      hero.root.visible = !golden && !vanished;
      gold.root.visible = golden && !vanished;

      spot.set(p.x, p.y, -p.s);
      if (hit) {
        const away = hit.combo ? (hit.beat % 2 ? 0.75 : -0.75) : p.side * 0.5;
        spot.x = lerp(spot.x, target.x + away, flight);
        spot.y = lerp(spot.y, doom ? target.y - 1.1 : 0.45 * Math.sin(Math.PI * hit.u), flight);
        spot.z = lerp(spot.z, target.z + 1.15, flight);
      }
      // Homing attack on a boss: fly from the road to the boss and back.
      if (p.lunge && !hit) {
        spot.x = lerp(spot.x, target.x, p.lunge);
        spot.y = lerp(spot.y, Math.max(p.y, target.y - 0.6), p.lunge);
        spot.z = lerp(spot.z, target.z + 1.1, p.lunge);
      }
      actor.root.position.copy(spot);
      // Carving: the whole body turns into each stride, like a speed skater.
      const stride = Math.sin((p.skate * Math.PI * 2) / 1.55);
      const carve = p.y === 0 && moving && !hit ? 0.2 * stride : 0;
      const swing = hit?.combo ? (hit.beat % 2 ? -0.45 : 0.45) : 0;
      actor.root.rotation.set(0, Math.PI - 0.34 * p.turn + carve + swing, 0);

      // The older animation modules read this description of the player.
      const state = {
        x: p.x, y: p.y, s: p.s, speed: p.speed, moving, angle: 0, yaw: Math.PI,
        grounded: p.y < 0.01 && !hit,
        boost: level(p) > 2,
        discharge: p.real - p.blast,
        clip: hit ? CLIPS[hit.beat] : 'kick',
        kick: hit ? (1 - hit.u) * KICK : 0,
        superTime: golden ? Math.min(p.superLeft, Math.max(1, 12 - (p.real - p.superAt))) : 0,
        hurtUntil: t + 1.65 - (p.real - p.hurt),
        charge: 0, land: 0, brake: 0,
      };
      actor.pose(t, moving, p.y > 0.01 && !hit, state.boost, false, p.skate, p.turn, 0, state.kick, state);
      actor.root.updateMatrixWorld(true);

      // Trails grow with the chaos level.
      const goal = !moving || hit ? 0 : [0.12, 0.55, 1, 1.15][level(p) - 1];
      heat += (goal - heat) * (1 - Math.exp(-6 * dt));
      state.heat = heat;
      const gone = vanished || !moving;
      actor.bone('Spine').getWorldPosition(body).y = 0;
      const onBody = { ...p, x: body.x }; // His body swings to the side while he skates.
      if (gone) clearTrails();
      else {
        wake.update(actor, { ...state, x: body.x, heat: 0 }, t);
        trail.update(actor, t, hit || p.lunge ? Math.max(0.8, heat) : heat, golden);
        if (hit) splash.clear();
        else splash.update(onBody, t, waterDepth(), Math.min(1, heat), golden);
      }
      energy(actor, t, gone ? 0 : heat, golden);
      actor.setHeat(gone ? 0 : heat, golden);
      aura(actor.root, t, vanished ? 0 : state.superTime, 0);
      const blast = p.real - p.blast;
      const finisher = hit?.combo && hit.time > 1.95 ? hit.time - 1.95 : 99;
      power(actor, p.real, 0, blast >= 0 && blast < 1 ? blast : 99, finisher, golden && !vanished);

      ghosts(p, actor, dt, golden, moving && !hit);
      // A lightning line joins the two ends of a teleport.
      bolt.visible = !!hit && hit.time > 0.04 && hit.time < 0.24;
      if (bolt.visible) {
        bolt.position.set(p.startX, 1, -p.s);
        bolt.lookAt(target);
        bolt.scale.z = bolt.position.distanceTo(target);
      }
      return { actor, hit, heat, golden, body };
    },
  };
}

function makeBolt(scene) {
  const group = new T.Group();
  for (let j = 0; j < 5; j++) {
    const points = Array.from(
      { length: 24 },
      (_, i) => new T.Vector3(Math.sin(i * 2.3 + j) * 0.2, Math.cos(i * 3.1 + j * 2) * 0.2, i / 23),
    );
    const tube = new T.TubeGeometry(new T.CatmullRomCurve3(points), 60, j ? 0.012 : 0.04, 5, false);
    group.add(new T.Mesh(tube, new T.MeshBasicMaterial({ color: j % 2 ? 0xff3207 : 0xffddac, fog: false })));
  }
  scene.add(group);
  return group;
}
