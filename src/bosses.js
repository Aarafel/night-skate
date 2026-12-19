// Shows both bosses and draws every attack: the warning on the road, then the hit.
import * as T from 'three';
import { eclipse } from './eclipse.js';
import { loadDoom } from './doom.js';
import { laserX, rivalSpot } from './attacks.js';
import { createChaosTrail } from './chaosTrail.js';
import { bossKnock, COMBO_BEATS, BLAST_HIT, RUSH_HITS } from './fightMoves.js';
const { smoothstep: smooth, lerp } = T.MathUtils;

const additive = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
const plain = 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

// Red warning zone: cracks, moving arrows, and a light that grows until the hit.
function dangerMaterial() {
  return new T.ShaderMaterial({
    ...additive,
    uniforms: { charge: { value: 0 }, clock: { value: 0 } },
    vertexShader: plain,
    fragmentShader: `varying vec2 v;uniform float charge,clock;
    void main(){
      float x=abs(v.x-.5)*2., y=v.y*40.;
      float crack=.7+.1*sin(y*1.7)+.05*sin(6.*y);
      float lines=exp(-60.*abs(x-crack))+1.6*exp(-70.*abs(x-.97));
      float arrows=smoothstep(.75,1.,sin((y+x*2.2)*1.9-clock*11.));
      float flash=step(.8,charge)*(.5+.5*sin(clock*60.));
      float light=.16+.3*charge+lines+.3*arrows+.35*flash;
      light*=smoothstep(0.,.12,v.y)*smoothstep(0.,.05,1.-v.y);
      gl_FragColor=vec4(vec3(1.5,.09,.045)+.3*lines,light*.8);
    }`,
  });
}
// Moving flames, used by shockwaves, the slam pillar and the meteor tails.
function flameMaterial(outer, inner) {
  return new T.ShaderMaterial({
    ...additive,
    side: T.DoubleSide,
    uniforms: { clock: { value: 0 }, power: { value: 1 }, outer: { value: new T.Color(outer) }, inner: { value: new T.Color(inner) } },
    vertexShader: plain,
    fragmentShader: `varying vec2 v;uniform float clock,power;uniform vec3 outer,inner;
    float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      float n=noise(vec2(v.x*22.,v.y*3.-clock*9.))*.65+noise(vec2(v.x*55.,v.y*7.-clock*15.))*.35;
      float flame=smoothstep(v.y*.95,v.y*.95+.35,n+.22);
      float base=exp(-v.y*9.);
      gl_FragColor=vec4(mix(outer,inner,n*n+base)*1.6,(flame*(1.-v.y*.6)+base)*power);
    }`,
  });
}

// Dark rock with glowing cracks.
function lavaMaterial() {
  return new T.ShaderMaterial({
    vertexShader: 'varying vec3 at,n;void main(){at=position;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 at,n;
    float hash(vec3 p){return fract(sin(dot(p,vec3(41.3,289.1,73.7)))*4375.5);}
    void main(){
      // Distance to the nearest of some random points gives the crack pattern.
      vec3 p=at*2.6,cell=floor(p);float a=9.,b=9.;
      for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){
        vec3 c=cell+vec3(x,y,z);float d=length(c+vec3(hash(c),hash(c+7.),hash(c+13.))-p);
        if(d<a){b=a;a=d;}else if(d<b)b=d;}
      float crack=1.-smoothstep(.02,.2,b-a);
      float light=.35+.65*max(0.,dot(normalize(n),normalize(vec3(.3,.8,.5))));
      gl_FragColor=vec4(vec3(.13,.05,.05)*light+crack*vec3(1.9,.55,.1),1.);
    }`,
  });
}

// Where Eclipse's purple trail leaves his body.
const RIVAL_STREAMS = [
  { bone: 'Toe_L', width: 0.32, from: 0 }, { bone: 'Toe_R', width: 0.32, from: 0 },
  { bone: 'Hand_L', width: 0.24, from: 0 }, { bone: 'Hand_R', width: 0.24, from: 0 },
  { bone: 'Spine', width: 0.5, from: 0 }, { bone: 'Tail5', width: 0.3, from: 0 },
];

export async function createBosses(scene, effects) {
  const rival = await eclipse(scene),
    doom = await loadDoom(scene);
  const rivalTrail = createChaosTrail(scene, RIVAL_STREAMS, 1);
  const add = (geometry, material) => {
    const m = new T.Mesh(geometry, material);
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const basic = (color, opacity = 1) =>
    new T.MeshBasicMaterial({ color, fog: false, ...(opacity < 1 ? { ...additive, opacity } : {}) });
  const flat = -Math.PI / 2;
  const zones = [0, 1].map(() => add(new T.PlaneGeometry(1, 46).rotateX(flat), dangerMaterial()));
  const wave = add(new T.PlaneGeometry(20, 1.5), flameMaterial(0xb011ff, 0xffa0ff));
  const waveFloor = add(new T.PlaneGeometry(20, 5).rotateX(flat), basic(0xd040ff, 0.25));
  const pillar = add(new T.CylinderGeometry(3.4, 3.9, 15, 36, 1, true), flameMaterial(0xff1c06, 0xffc060));
  // The laser is one unit long along Z, then stretched from Doom's eye to the road.
  const beam = (r, material) =>
    add(new T.CylinderGeometry(r * 0.7, r, 1, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), material);
  const beamCore = beam(0.2, basic(0xfff1dc)),
    beamGlow = beam(0.6, basic(0xff2408, 0.5)),
    beamSpot = add(new T.CircleGeometry(1.5, 32).rotateX(flat), basic(0xff5a20, 0.75));
  // Rocks (Doom) and spears (Eclipse) share one pool of eight.
  const shots = Array.from({ length: 8 }, () => ({
    rock: add(
      new T.IcosahedronGeometry(1, 2),
      lavaMaterial(),
    ),
    tail: add(new T.ConeGeometry(0.85, 7, 14, 1, true).translate(0, 3.9, 0), flameMaterial(0xff2a04, 0xffd070)),
    spear: add(new T.ConeGeometry(0.2, 3.4, 8).rotateX(Math.PI / 2), basic(0xf2a5ff)),
    mark: add(new T.RingGeometry(1.15, 1.5, 40).rotateX(flat), basic(0xff4a1c, 0.95)),
    fill: add(new T.CircleGeometry(1.5, 40).rotateX(flat), basic(0xff2a10, 0.35)),
  }));
  // The ball he becomes in his spin attack.
  const ball = add(new T.SphereGeometry(1.05, 28, 18), flameMaterial(0x8a1cff, 0xffb0ff));
  // Two walls of fire for the burning trail, and the burning road between them.
  const fires = [-1, 1].map(() => add(new T.PlaneGeometry(15, 1.5).rotateY(Math.PI / 2), flameMaterial(0x9010ff, 0xff9cff)));
  const burning = add(new T.PlaneGeometry(1, 15).rotateX(flat), flameMaterial(0x7a10e0, 0xe060ff));
  const everything = [zones, wave, ball, fires, burning, waveFloor, pillar, beamCore, beamGlow, beamSpot, shots.map(Object.values)].flat(3);
  const aim = new T.Vector3(),
    eye = new T.Vector3(),
    target = new T.Vector3(), // the boss's chest now
    chest = new T.Vector3(0, 1.35, 0), // from his feet to his chest
    before = new T.Vector3(), // the chest before the current hit threw him
    result = { chest: target, before };

  function drawZone(i, x, width, charge, t, z) {
    const m = zones[i];
    m.visible = true;
    m.scale.x = width;
    m.position.set(x, 0.09, z - 14);
    m.material.uniforms.charge.value = charge;
    m.material.uniforms.clock.value = t;
  }
  // The wave leaves the boss 0.75 s before it reaches the player.
  function drawWave(strike, a, z, gap, t) {
    const u = (a.age - strike.at + 0.75) / 0.75;
    if (u < 0 || u > 1.3) return;
    const at = z - lerp(gap, 0, u);
    wave.visible = waveFloor.visible = true;
    wave.position.set(0, 0.75, at);
    wave.scale.y = 0.4 + 0.6 * smooth(u, 0, 1);
    wave.material.uniforms.clock.value = t;
    waveFloor.position.set(0, 0.1, at + 1.6);
  }
  function drawLaser(a, t, z) {
    const x = laserX(a),
      warning = x === null && a.age < a.start;
    if (x === null && !warning) return;
    doom.head.getWorldPosition(eye);
    eye.z += 1.2;
    aim.set(x ?? a.from * 10.2, 0.05, z - 0.4);
    for (const m of [beamCore, beamGlow]) {
      m.visible = m === beamCore || !warning;
      m.position.copy(eye);
      m.lookAt(aim);
      const thick = warning ? 0.25 : 1 + 0.15 * Math.sin(t * 70);
      m.scale.set(thick, thick, eye.distanceTo(aim));
    }
    beamSpot.visible = !warning;
    beamSpot.position.set(aim.x, 0.12, aim.z);
    beamSpot.scale.setScalar(0.8 + 0.25 * Math.sin(t * 50));
  }
  function drawSlam(a, t, z) {
    const hit = a.strikes[0].at,
      after = a.age - hit;
    if (after < 0.1) drawZone(0, a.side * 4.8, 9.8, a.age / hit, t, z);
    pillar.visible = after > -0.12 && after < 0.6;
    if (!pillar.visible) return;
    pillar.position.set(a.side * 4.9, 7, z - 3.5);
    pillar.scale.setScalar(0.5 + 0.5 * smooth(after, -0.12, 0.05));
    pillar.material.uniforms.clock.value = t;
    pillar.material.uniforms.power.value = 1 - smooth(after, 0.1, 0.6);
  }
  // Aimed shots hit the road ahead, then the player reaches that spot.
  function drawShot(s, i, a, p, t, z) {
    if (s.x === undefined || a.age > s.at + 0.1) return;
    const shot = shots[i % shots.length],
      left = s.at - a.age, // Seconds until the player arrives.
      ground = z - left * p.speed,
      fall = smooth(1 - left / s.aim, 0, 0.6);
    shot.mark.visible = shot.fill.visible = true;
    shot.mark.position.set(s.x, 0.13, ground);
    shot.fill.position.set(s.x, 0.12, ground);
    shot.fill.scale.setScalar(Math.max(0.05, fall));
    if (a.kind === 'meteors') {
      shot.rock.visible = shot.tail.visible = true;
      shot.rock.position.set(s.x + (1 - fall) * 5, 0.5 + 24 * (1 - fall), ground - (1 - fall) * 8);
      shot.rock.rotation.set(t * 5, t * 3 + i, 0);
      shot.tail.position.copy(shot.rock.position);
      shot.tail.scale.setScalar(fall < 1 ? 1 : 0.55);
      shot.tail.material.uniforms.clock.value = t + i;
    } else {
      const u = 1 - left / s.aim;
      shot.spear.visible = true;
      shot.spear.position.set(lerp(p.boss.x, s.x, u), lerp(2, 0.8, u), z - p.boss.gap * (1 - u));
      shot.spear.lookAt(aim.set(s.x, 0.8, z + 2));
    }
  }
  // The trail starts behind Eclipse and reaches the player when the strike lands.
  function drawFire(p, a, t, z) {
    const s = a.strikes.findLast((q) => q.x !== undefined);
    if (!s) return;
    const u = smooth(1 - (s.at - a.age) / s.aim, 0, 1),
      after = smooth(a.age - s.at, 0.1, 0.35);
    if (after >= 1) return;
    const length = 15 * u,
      back = z - p.boss.gap;
    fires.forEach((m, i) => {
      m.visible = true;
      m.scale.set(1, 0.7 + 0.5 * u, Math.max(0.01, u));
      m.position.set(s.x + (i ? 1.35 : -1.35), 0.8, back + length / 2);
    });
    burning.visible = true;
    burning.scale.set(2.7, 1, Math.max(0.01, u));
    burning.position.set(s.x, 0.11, back + length / 2);
    for (const m of [...fires, burning]) {
      m.material.uniforms.clock.value = t;
      m.material.uniforms.power.value = (m === burning ? 0.5 : 1) * (1 - after);
    }
  }
  function drawAttack(p, a, t) {
    const z = -p.s,
      first = a.strikes[0];
    if (a.safe !== undefined && a.age < first.at + 0.12) {
      const charge = a.age / first.at;
      // Cover everything except the safe lane.
      if (a.safe === 0) {
        drawZone(0, -6.3, 6.8, charge, t, z);
        drawZone(1, 6.3, 6.8, charge, t, z);
      } else drawZone(0, -Math.sign(a.safe) * 3.45, 12.5, charge, t, z);
    }
    if (a.kind === 'burn') drawFire(p, a, t, z);
    if (a.kind === 'slam') drawSlam(a, t, z);
    if (a.kind === 'laser') drawLaser(a, t, z);
    for (const s of a.strikes) if (s.wave) drawWave(s, a, z, p.boss.gap, t);
    if (a.kind === 'barrage' || a.kind === 'meteors') a.strikes.forEach((s, i) => drawShot(s, i, a, p, t, z));
  }

  // The moment just before the current hit landed.
  function beforeHit(hit) {
    const times = hit.kind === 'combo' ? COMBO_BEATS : hit.kind === 'rush' ? RUSH_HITS : [0.31];
    return times[hit.beat] - 0.001;
  }
  // 1 while the boss flies away from a Chaos Blast, then back to 0.
  function blownAway(p) {
    const since = p.real - p.blast - BLAST_HIT;
    return since > 0.08 && since < 2.2 ? smooth(since, 0.08, 0.5) * (1 - smooth(since, 1.2, 2.2)) : 0;
  }
  // How fast Eclipse moves sideways, from -1 to 1. He leans into it.
  let lastX = 0, lastT = 0, sideways = 0;
  function sideSpeed(p, x) {
    if (p.real > lastT) {
      const now = T.MathUtils.clamp((x - lastX) / (p.real - lastT) / 12, -1, 1);
      sideways += (now - sideways) * 0.15;
    }
    lastX = x;
    lastT = p.real;
    return sideways;
  }
  // Shoulder bump: lean away first, then throw the shoulder in.
  function lean(a) {
    const s = a.strikes.find((q) => !q.done) || a.strikes.at(-1),
      left = s.at - a.age;
    return s.side * (0.35 * smooth(1 - left, 0.3, 0.8) - 1 * smooth(0.16 - left, 0, 0.14) * (1 - smooth(-left, 0.05, 0.3)));
  }
  function poseEclipse(p, a, t, hit, falling) {
    const b = p.boss,
      z = -p.s;
    const intro = smooth(p.stageAge, 0, 2);
    const first = a?.strikes[0],
      jumpWave = a?.strikes.find((s) => s.wave);
    const wind = a ? smooth(a.age, 0, first.at) : 0;
    const move = a && !hit ? rivalSpot(a, p) : {};
    const leap = jumpWave ? Math.sin(Math.PI * smooth(a.age, jumpWave.at - 1.25, jumpWave.at - 0.65)) : 0;
    const blown = blownAway(p);
    const knock = hit ? bossKnock(hit, p.side) : { x: 0, y: 0, z: 0, pitch: 0, roll: 0, limp: 0, turn: 0 };
    const gap = hit ? 1.8 : b.gap;
    const x = hit ? p.endX : b.x;
    rival.root.position.set(
      x + knock.x,
      knock.y + 2 * leap + 5 * (1 - intro) * Math.abs(Math.sin(intro * 6)) + falling * 5 + 3 * blown,
      z - gap + knock.z - falling * 26 - 9 * blown,
    );
    // He faces forward like Shadow. Before an attack he glances over his shoulder.
    const look = a && !hit ? smooth(a.age, 0, 0.25) * Math.sign(b.x - p.x || 1) : 0;
    rival.root.rotation.set(
      knock.pitch - falling * 9 - 1.5 * blown,
      hit ? knock.turn : blown ? 0 : move.kick ? (a.strikes.findLast((s) => s.x !== undefined).side > 0 ? -1.4 : 1.4) : Math.PI - 0.12 * sideSpeed(p, x),
      knock.roll + falling * 5,
    );
    rival.pose(t, p.speed, wind, hit || blown ? 1 : 0, hit ? smooth(p.real - p.hitReal, 0.02, 0.4) : 0, {
      limp: Math.max(knock.limp, blown),
      look,
      kick: move.kick,
      throwing: a?.kind === 'barrage' || a?.safe !== undefined,
      tilt: a?.kind === 'bump' && !hit ? lean(a) : 0,
      phase: p.skate + 0.21,
      body: { grounded: true, speed: p.speed },
      steer: sideSpeed(p, x),
    });
    rival.flash(Math.exp(-(p.real - p.hitReal) * 16) * (hit?.kind === 'rush' ? 0.25 : 0.7));
    target.set(rival.root.position.x, rival.root.position.y + 1.35, rival.root.position.z);
    before.copy(target);
    const rolling = a?.kind === 'spin' && !hit && a.age > 0.45;
    rival.root.visible = !rolling && !move.hidden;
    ball.visible = rolling;
    if (rolling) {
      ball.position.set(target.x, 1.05, target.z);
      ball.rotation.set(-t * 26, 0, 0);
      ball.material.uniforms.clock.value = t;
    }
    rival.root.updateMatrixWorld(true);
    rivalTrail.update(rival, t, hit || blown || falling || move.hidden ? 0 : rolling ? 1 : 0.6, false);
    if (!hit) return;
    const old = bossKnock(hit, p.side, beforeHit(hit));
    // Measure where his chest really is until the hit lands, so the fist or foot meets his body.
    if (hit.since < 0) chest.lerp(rival.chest.getWorldPosition(eye).sub(rival.root.position), hit.beat ? 0.35 : 1);
    before.set(x + old.x, old.y, z - gap + old.z).add(chest);
  }
  function poseDoom(p, a, t, hit, falling) {
    const b = p.boss,
      knock = hit ? bossKnock(hit, p.side) : null,
      recoil = (knock ? knock.limp : 0) + 2 * blownAway(p),
      intro = smooth(p.stageAge, 0.2, 2.4);
    // He rises out of the flood, floats, and sinks back when he is beaten.
    const y = lerp(-10, 5, intro) + 0.45 * Math.sin(t * 1.5) - falling * 14;
    doom.root.position.set(b.x + (p.outro ? Math.sin(t * 60) * 0.25 : 0), y, -p.s - b.gap - 1.5 * recoil);
    doom.root.rotation.set(falling * 0.5, Math.atan2(p.x - b.x, b.gap) * 0.6, 0.05 * Math.sin(t));
    doom.pose(t, a, Math.exp(-(p.real - p.hitReal) * 6), b.hp <= b.max / 2);
    if (knock) doom.root.position.x += knock.x;
    target.copy(doom.root.position);
    target.y += 2.4;
    target.z += 2.4;
    before.copy(target);
  }

  return {
    // Returns the point where a kick should land.
    update(p, t, hit) {
      for (const m of everything) m.visible = false;
      const b = p.boss,
        a = p.attack;
      rival.root.visible = b?.id === 'eclipse';
      doom.root.visible = b?.id === 'doom';
      doom.moveEye();
      if (b?.id !== 'eclipse') rivalTrail.clear(), rivalTrail.hide();
      if (!b) {
        target.set(p.x, 1, -p.s - 5);
        before.copy(target);
        return result;
      }
      const falling = p.outro ? smooth(2.6 - p.outro, 0.5, 2.6) : 0;
      if (b.id === 'eclipse') poseEclipse(p, a, t, hit, falling);
      else poseDoom(p, a, t, hit, falling);
      if (p.outro && Math.random() < 0.22) {
        // A beaten boss bursts apart step by step.
        const x = target.x + (Math.random() - 0.5) * 5,
          y = target.y + Math.random() * 4;
        effects.burst(x, y, target.z + 1, b.id === 'doom' ? 0xff5420 : 0xc24dff, 24, 10, 0.14, p.speed * 0.6);
      }
      if (a && !hit) drawAttack(p, a, t);
      return result;
    },
  };
}
