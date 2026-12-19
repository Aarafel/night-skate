// Shows Shadow or Super Shadow in the pose that matches the rules state.
import * as T from 'three';
import { loadShadow } from './shadow.js';
import { createAura } from './aura.js';
import { createWake } from './wake.js';
import { createTrails } from './trails.js';
import { createPlume } from './plume.js';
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

export async function createPlayer(scene) {
  const hero = await loadShadow(),
    gold = await loadShadow(hero.restAngles),
    echo = await loadShadow();
  const ghost = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  echo.root.traverse((m) => {
    if (!m.isMesh) return;
    m.material = ghost;
    m.castShadow = false;
  });
  scene.add(hero.root, gold.root, echo.root);
  const aura = createAura(scene),
    wake = createWake(scene),
    trails = createTrails(scene),
    plume = createPlume(scene),
    splash = createSplash(scene),
    energy = createBodyEnergy(scene),
    power = powerEffects(scene),
    bolt = makeBolt(scene);
  const spot = new T.Vector3();
  let heat = 0;
  const clearTrails = () => [wake, trails, plume, splash].forEach((trail) => trail.clear());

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
      const returning = p.lunge && !p.homing;
      if (vanished || !moving || hit || returning) clearTrails();
      else {
        wake.update(actor, state, t);
        trails.update(actor, state, t);
        plume.update(p.lunge ? { x: spot.x, y: spot.y, s: -spot.z } : p, t, Math.max(0, heat - 0.1), golden);
        splash.update(p, t, waterDepth(), Math.min(1, heat), golden);
      }
      energy(actor, t, vanished || !moving ? 0 : heat, golden);
      actor.glowEyes(golden ? 0.4 : heat);
      aura(actor.root, t, vanished ? 0 : state.superTime, 0);
      const blast = p.real - p.blast;
      const finisher = hit?.combo && hit.time > 1.95 ? hit.time - 1.95 : 99;
      power(actor, p.real, 0, blast >= 0 && blast < 1 ? blast : 99, finisher, golden && !vanished);

      // Dash: a glowing copy stays behind for a moment.
      const dash = p.real - p.dash;
      echo.root.visible = dash < 0.34 && !hit && moving;
      if (echo.root.visible) {
        ghost.opacity = 0.35 * (1 - dash / 0.34);
        ghost.color.setHex(golden ? 0xffbe31 : 0xef4540);
        echo.root.position.set(p.dashX, p.y, -p.s + dash * 5);
        echo.root.rotation.y = Math.PI;
        echo.pose(t, true, false, false, false, p.skate - dash, p.dashSide, 0, 0, state);
      }
      // A lightning line joins the two ends of a teleport.
      bolt.visible = !!hit && hit.time > 0.04 && hit.time < 0.24;
      if (bolt.visible) {
        bolt.position.set(p.startX, 1, -p.s);
        bolt.lookAt(target);
        bolt.scale.z = bolt.position.distanceTo(target);
      }
      return { actor, hit, heat, golden };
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
