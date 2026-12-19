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
import { onWall, roundness } from './tunnel.js';
import { powerEffects } from './power.js';
import { createBlast } from './blast.js';
import { KICK, BLAST_HIT, BLAST_TIME, attackSpot } from './fightMoves.js';
import { createFist } from './fist.js';
import { isSuper, inBlast, level, ROLL, BOOST, stageId } from './rules.js';
const { smoothstep: smooth, clamp, lerp } = T.MathUtils;
// Where the chaos trail leaves his body: bone, width in metres, heat level from which it burns.
const STREAMS = [
  { bone: 'EffectJet5_L', width: 0.3, from: 0 }, { bone: 'EffectJet5_R', width: 0.3, from: 0 },
  { bone: 'Hand_L', width: 0.24, from: 0.3 }, { bone: 'Hand_R', width: 0.24, from: 0.3 },
  { bone: 'Spine', width: 0.6, from: 0.45 }, { bone: 'Hips', width: 0.5, from: 0.5 },
  { bone: 'Needle1_B_L', width: 0.34, from: 0.55 }, { bone: 'Needle1_B_R', width: 0.34, from: 0.55 },
  { bone: 'Needle1_U_L', width: 0.3, from: 0.6 }, { bone: 'Needle1_U_R', width: 0.3, from: 0.6 },
];

const MIDDLE = 1.3; // height of his body's centre while flying: he leans and rolls around this point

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
    blast = createBlast(scene),
    fist = createFist(scene),
    bolt = makeBolt(scene);
  const spot = new T.Vector3(),
    body = new T.Vector3(),
    head = new T.Vector3(),
    tilt = new T.Quaternion(),
    limb = new T.Vector3(),
    sideways = new T.Vector3(1, 0, 0),
    forward = new T.Vector3(0, 0, 1);
  let heat = 0,
    flying = 0,
    bank = 0, // how far he leans into a turn while flying
    swing = 0; // how fast that changes
  const clearTrails = () => [wake, trail, splash].forEach((effect) => effect.clear());

  return {
    clear() {
      clearTrails();
      heat = 0;
    },
    // `target` is the point a kick flies to. Returns what the camera needs to know.
    update(p, t, dt, boss, moving, hit) {
      const golden = isSuper(p),
        actor = golden ? gold : hero,
        doom = p.boss?.id === 'doom',
        target = boss.chest,
        blasting = inBlast(p);

      // Teleport: invisible for an instant between the road and the boss.
      const flight = hit ? smooth(hit.time, 0.06, 0.16) * (1 - smooth(hit.time, hit.end - 0.14, hit.end - 0.02)) : 0;
      const jumping = hit?.kind === 'combo' && hit.beat > 0 && hit.since < -0.29;
      // Chaos Blast: he teleports right in front of the boss and back.
      const charging = blasting ? p.real - p.blast : 9;
      const near = blasting && p.boss ? smooth(charging, 0.06, 0.14) * (1 - smooth(charging, BLAST_TIME - 0.22, BLAST_TIME - 0.1)) : 0;
      const hidden = near > 0 && near < 1;
      const vanished = hidden || (hit && ((hit.time > 0.05 && hit.time < 0.15) || jumping || (hit.time > hit.end - 0.13 && hit.time < hit.end - 0.03)));
      hero.root.visible = !golden && !vanished;
      gold.root.visible = golden && !vanished;

      spot.set(p.x, p.y + p.alt, -p.s);
      let turn = 0,
        pitch = 0;
      if (hit) {
        // Stand next to the place where the boss was before this hit threw him.
        const at = attackSpot(hit, p.side, doom);
        turn = at.turn * flight;
        pitch = (at.pitch || 0) * flight * smooth(hit.since, -0.3, -0.05) * (1 - smooth(hit.since, 0.1, 0.45));
        spot.x = lerp(spot.x, boss.before.x + at.x, flight);
        spot.y = lerp(spot.y, Math.max(0, boss.before.y + at.y - 1.15), flight);
        spot.z = lerp(spot.z, boss.before.z + at.z, flight);
      }
      if (near) {
        spot.x = lerp(spot.x, p.boss.x + p.side * 0.5, near);
        spot.z = lerp(spot.z, boss.before.z + (doom ? 3 : 2.5), near);
        spot.y = lerp(spot.y, doom ? 3.4 : 0.4, near);
      }
      // Homing attack on a boss: fly from the road to the boss and back.
      if (p.lunge && !hit) {
        spot.x = lerp(spot.x, target.x, p.lunge);
        spot.y = lerp(spot.y, Math.max(p.y + p.alt, target.y - 0.6), p.lunge);
        spot.z = lerp(spot.z, target.z + 1.1, p.lunge);
      }
      actor.root.position.copy(spot);
      // Kicks: the hips wind up away from the boss and whip back, so he faces him on contact.
      const whip = hit && hit.kind !== 'rush' ? p.side * 0.6 * smooth(hit.since, -0.4, -0.14) * (1 - smooth(hit.since, -0.1, 0)) : 0;
      // Super Shadow flies. He rises while he gathers the Chaos Blast.
      const rising = blasting ? smooth(charging, 0.1, 1.3) * (1 - smooth(charging, BLAST_TIME - 0.5, BLAST_TIME - 0.1)) : 0;
      flying += ((golden && !hit && !blasting && p.y < 0.4 ? 1 : 0) - flying) * (1 - Math.exp(-9 * dt));
      actor.root.position.y += (near ? 1 : 2.1) * rising + flying * (0.16 + 0.14 * Math.sin(t * 2.6));
      // A spring pulls the lean towards the steering. It swings past and comes back, so he feels heavy.
      const step = Math.min(dt, 0.03);
      swing += ((p.turn - bank) * 95 - swing * 11) * step;
      bank += swing * step;
      actor.root.position.x += 0.22 * flying * Math.sin(t * 1.3); // a slow figure eight, he never hangs still
      const nose = -0.055 * p.climb + 0.07 * Math.sin(t * 1.7); // up when climbing, down when diving
      const tip = (1.05 * bank + 0.06 * Math.sin(t * 1.3)) * flying;
      actor.root.rotation.set(0, Math.PI - (0.2 + 0.25 * flying) * p.turn + turn + whip, tip);
      // Lean around the middle of his body and not around his feet, so he stays inside his aura.
      actor.root.position.x += MIDDLE * Math.sin(tip);
      actor.root.position.y += MIDDLE * (1 - Math.cos(tip));
      if (flying > 0.01) pitch += nose * flying;
      // Barrel roll after a dash, and a faster one at each boost: a full turn around the middle of his body.
      const boosting = p.real - p.boost < BOOST.time;
      const rolling = boosting ? (p.real - p.boost) / BOOST.time : (p.real - p.dash) / ROLL;
      const side = boosting ? Math.sign(p.turn) || 1 : p.dashSide;
      if (golden && rolling < 1 && !hit && !blasting) {
        const angle = side * Math.PI * 2 * smooth(rolling, 0, 1);
        actor.root.quaternion.multiply(tilt.setFromAxisAngle(forward, angle));
        actor.root.position.x += MIDDLE * Math.sin(angle);
        actor.root.position.y += MIDDLE * (1 - Math.cos(angle));
      }
      // After a crash he tumbles forward and catches himself.
      const trip = p.real - p.hurt;
      if (trip < 0.8 && !golden && !hit && moving) pitch = 0.75 * Math.sin(Math.PI * Math.min(1, trip / 0.45)) * (1 - trip / 0.8);
      if (pitch) actor.root.quaternion.multiply(tilt.setFromAxisAngle(sideways, pitch)); // also the dive of the last kick

      // The older animation modules read this description of the player.
      const state = {
        x: p.x, y: p.y + p.alt, s: p.s, speed: p.speed, carve: p.carve, moving, angle: 0, yaw: Math.PI,
        grounded: p.y + p.alt < 0.01 && !hit,
        boost: level(p) > 2,
        throwing: (p.real - p.shot) / 0.42,
        // Arms and knees pulled in, then suddenly thrown open.
        blast: blasting && { u: 0.3 + 0.4 * smooth(charging, BLAST_HIT - 0.03, BLAST_HIT + 0.07), hold: smooth(charging, 0.06, 0.2) * (1 - smooth(charging, BLAST_TIME - 0.4, BLAST_TIME - 0.1)) },
        clip: hit?.clip,
        hold: hit?.hold ? 1 : 0,
        flying: golden ? flying : 0,
        kick: hit ? (1 - hit.u) * KICK : 0,
        superTime: golden ? Math.min(p.superLeft, Math.max(1, 12 - (p.real - p.superAt))) : 0,
        hurtUntil: t + 1.65 - (p.real - p.hurt),
        charge: 0, land: 0, brake: 0,
      };
      actor.pose(t, moving && !blasting, (p.y > 0.01 || (!golden && p.alt > 0.3)) && !hit && !blasting, state.boost, false, p.skate, p.turn, 0, state.kick, state);
      // Put the kicking foot exactly on the boss at the moment of contact.
      if (hit?.limb) {
        actor.root.updateMatrixWorld(true);
        const touch = smooth(hit.since, -0.16, -0.01) * (1 - smooth(hit.since, 0.12, 0.4));
        actor.bone(hit.limb).getWorldPosition(limb).sub(boss.before);
        limb.y -= 0.15;
        const away = spot.copy(actor.root.position).sub(boss.before).setY(0).normalize().multiplyScalar(doom ? 0.1 : 0.32);
        actor.root.position.addScaledVector(limb.sub(away), -touch);
        spot.copy(actor.root.position);
      }
      // In the tunnel: move him onto the round wall and tilt him with it.
      const wall = onWall(p, spot.x, spot.y);
      if (wall.roll) {
        actor.root.position.set(wall.x, wall.y, spot.z);
        actor.root.quaternion.premultiply(tilt.setFromAxisAngle(forward, wall.roll));
      }
      actor.root.updateMatrixWorld(true);

      // Trails grow with the chaos level.
      const goal = !moving || hit ? 0 : [0.12, 0.55, 1, 1.15][level(p) - 1];
      heat += (goal - heat) * (1 - Math.exp(-6 * dt));
      state.heat = heat;
      const gone = vanished || !moving;
      actor.bone('Spine').getWorldPosition(body).y = 0;
      const onBody = { ...p, x: body.x, y: p.y + p.alt }; // His body swings to the side while he skates.
      if (gone) clearTrails();
      else {
        wake.update(actor, { ...state, x: body.x }, t);
        trail.update(actor, t, hit || p.lunge || blasting ? Math.max(0.8, heat) : heat, golden);
        if (hit || roundness(p, p.s) > 0.1) splash.clear();
        else splash.update(onBody, t, waterDepth(), Math.min(1, heat), golden);
      }
      energy(actor, t, gone ? 0 : heat, golden);
      actor.setHeat(gone ? 0 : heat, golden, blasting && charging < BLAST_HIT ? smooth(charging, 0.3, 0.9) : hit?.charge || 0,
        stageId(p) === 'flood' && !golden ? smooth(p.stageAge, 0.5, 0.9) * (1 - smooth(p.stageAge, 2.2, 2.8)) : 0);
      aura(actor.root, t, vanished ? 0 : state.superTime, 0);
      power(actor, golden && !vanished);
      actor.bone('Spine').getWorldPosition(spot);
      blast(spot, p.real - p.blast, t);
      fist(actor.bone('Hand_R').getWorldPosition(limb), vanished ? 0 : hit?.charge || 0, t);
      actor.bone('Head').getWorldPosition(head);

      ghosts(p, actor, dt, golden, moving && !hit);
      // A lightning line joins the two ends of a teleport.
      bolt.visible = !!hit && hit.time > 0.03 && hit.time < 0.2;
      if (bolt.visible) {
        bolt.position.set(p.startX, 1, -p.s);
        bolt.lookAt(target);
        bolt.scale.z = bolt.position.distanceTo(target);
      }
      return { actor, hit, heat, golden, body, head };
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
