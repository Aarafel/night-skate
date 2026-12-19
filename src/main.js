import { powerEffects } from './power.js';
import { pursuit } from './pursuit.js';
import { ringValue } from './race.js';
import { ambience } from './sound.js';
import * as T from 'three';
import { loadShadow } from './shadow.js';
import { eclipse } from './eclipse.js';
import { createAura } from './aura.js';
import { createWake } from './wake.js';
import { createTrails } from './trails.js';
import { setupLighting } from './lighting.js';
import { createBloom } from './bloom.js';
import { bridge } from './bridge.js';
import { KICK, CONTACT } from './combat.js';
import { CONFIG } from './config.js';
import { randomSource } from './textures.js';
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(48, 16 / 9, 0.045, 226);
const renderer = new T.WebGLRenderer({
  preserveDrawingBuffer: false,
  powerPreference: 'high-performance',
});
renderer.setSize(1536, 864);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const lighting = setupLighting(scene),
  reflect = bridge(scene),
  present = createBloom(renderer);
const hero = await loadShadow(),
  gold = await loadShadow(hero.restAngles),
  enemy = await eclipse(scene);
scene.add(hero.root, gold.root);
const wake = createWake(scene),
  trails = createTrails(scene),
  aura = createAura(scene),
  rand = randomSource(653);
const red = new T.PointLight(0xff2b09, 5, 6),
  cool = new T.PointLight(0x91deff, 10, 9);
scene.add(red, cool);
const rimLight = new T.PointLight(0x99deff, 14, 6);
scene.add(rimLight);
const bolt = new T.Group();
scene.add(bolt);
for (let j = 0; j < 6; j++) {
  const pts = Array.from(
    { length: 29 },
    (_, i) =>
      new T.Vector3(i / 28, Math.sin(i * 0.45 + j) * 0.15 + rand() * 0.25 - 0.125, rand() * 0.2 - 0.1),
  );
  const m = new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, j === 0 ? 0.025 : 0.009, 5, false),
    new T.MeshBasicMaterial({ color: j % 2 ? 0xff3207 : 0xffddac }),
  );
  bolt.add(m);
}
const shards = new T.InstancedMesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 140);
scene.add(shards);
shards.frustumCulled = false;
const sparks = Array.from({ length: 140 }, (_, i) => {
  shards.setColorAt(i, new T.Color(i % 4 ? 0xff7a13 : 0xfff8da));
  return new T.Vector3(rand() * 2 - 1, rand() * 1.7 - 0.46, rand() * 2 - 1);
});
const tmp = new T.Object3D();
import { fresh, command, tick, isSuper } from './race.js';
import { ringZ, ringPath, gates, clamp } from './course.js';
import { screen, ctx, hud } from './hud.js';
import { music, start, pause, mute, sound } from './sound.js';
const smooth = T.MathUtils.smoothstep,
  pi = Math.PI;
function add(geo, mat) {
  const m = new T.Mesh(geo, mat);
  scene.add(m);
  return m;
}
const goldMat = new T.MeshStandardMaterial({
  color: 0xffbc25,
  emissive: 0x945403,
  metalness: 0.48,
  roughness: 0.24,
});
const hoop = new T.TorusGeometry(0.53, 0.084, 12, 48);
const rings = Array.from({ length: 16 }, () => add(hoop, goldMat));
const gate = add(new T.TorusGeometry(2.61, 0.13, 14, 100), goldMat);
const gateLight = add(
  new T.TorusGeometry(2.36, 0.032, 12, 96),
  new T.MeshBasicMaterial({ fog: false, color: 0xffedac }),
);
const danger = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  uniforms: { charge: { value: 0 }, clock: { value: 0 } },
  vertexShader:
    'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 v;uniform float charge,clock;
void main(){
float x=abs(v.x-.5)*2., y=v.y*80.;
float crack=.72+.09*sin(y+clock)+.035*sin(5.*y)+.02*sin(17.*y);
float lines=exp(-85.*abs(x-crack))+exp(-120.*abs(x-.97));
float sweep=pow(max(0.,cos(y*.38-clock*10.)),8.);
float light=.14+.18*charge+.1*sin(clock*14.)+lines+.25*sweep+pow(charge,12.)*.38;
gl_FragColor=vec4(1.3,.025+.24*lines,.04,light);
}`,
});
const bands = Array.from({ length: 2 }, () =>
  add(new T.PlaneGeometry(2.86, 16).rotateX(-Math.PI / 2), danger),
);
const pulse = add(new T.BoxGeometry(16, 0.51, 0.26), new T.MeshBasicMaterial({ color: 0xff4086 }));
const shots = bands.map(() =>
  add(new T.IcosahedronGeometry(0.35, 2), new T.MeshBasicMaterial({ color: 0xff5622 })),
);
const spear = add(new T.ConeGeometry(0.16, 2.15, 7), new T.MeshBasicMaterial({ color: 0xffed88 }));
spear.geometry.rotateX(pi / 2);
const guide = Array.from({ length: 12 }, () =>
  add(new T.BoxGeometry(0.23, 0.038, 1.95), new T.MeshBasicMaterial({ color: 0xffcd4b })),
);
const aim = new T.Vector3();
let state = fresh(),
  mode = 'menu',
  keys = {},
  muted = false,
  high = false,
  showRate = false,
  yaw = 0,
  pitch = 0,
  drag = false,
  menuTime = 0;
const power = powerEffects(scene);
const chaseScene = pursuit(scene);
// One translucent copy holds the takeoff pose during a dash.
const echo = await loadShadow();
const ghost = new T.MeshBasicMaterial({
  color: 0xef4540,
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
});
echo.root.traverse((m) => {
  if (m.isMesh) {
    m.material = ghost;
    m.castShadow = false;
  }
});
scene.add(echo.root);
const special = goldMat.clone();
special.emissive.setHex(0xff9c13);
let finishTime = 0,
  view = 0,
  lead = 0,
  velocity = 0;
const shock = add(
  new T.TorusGeometry(1, 0.026, 8, 80),
  new T.MeshBasicMaterial({
    color: 0xffd271,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  }),
);
shock.rotation.x = Math.PI / 2;
const volley = Array.from({ length: 4 }, () => add(shots[0].geometry, shots[0].material));
function draw(dt) {
  const menu = mode === 'menu',
    q = state,
    t = menu ? menuTime : q.time,
    s = q.s,
    superForm = isSuper(q);
  const gather = !menu && t < 40 && q.rings >= 50 ? smooth(t, 39.5, 40) : 0;
  const transform = gather || (superForm ? 1 - smooth(t - q.superAt, 0, 0.78) : 0);
  const comboTime = q.real - q.combo,
    combo = comboTime < 2.3;
  const beat = comboTime < 0.56 ? 0 : comboTime < 0.96 ? 1 : comboTime < 1.42 ? 2 : 3;
  // Center each trimmed clip on its measured contact pose.
  // Hold the contact pose then catch up before the next stroke.
  const raw = comboTime - [0.35, 0.75, 1.15, 1.95][beat];
  const hold = beat === 3 ? 0.067 : 0.046;
  const offset = raw <= 0 ? raw : Math.max(0, raw - hold) * 1.28;
  const progress = CONTACT + offset / (beat === 3 ? 0.83 : 0.4);
  const elapsed = t - q.strike,
    u = combo ? clamp(progress, 0, 1) : clamp(elapsed / KICK, 0, 1),
    kick = combo ? (1 - u) * KICK : Math.max(0, KICK - elapsed);
  const recoil = kick ? smooth(u, CONTACT, 1) : 0,
    age = q.real - q.hitReal,
    flash = Math.exp(-Math.abs(t - q.superAt) * 10);
  const vanish = combo ? u < 0.15 && comboTime > 0.09 && offset > -0.26 : kick && u > 0.065 && u < 0.31;
  const actor = superForm ? gold : hero,
    x = q.x,
    y = q.y + (kick ? 0.52 * Math.sin(pi * smooth(u, 0.15, 0.94)) : 0);
  hero.root.visible = !superForm && !vanish;
  gold.root.visible = superForm && !vanish;
  const p = {
    x,
    y,
    s,
    discharge: q.real - q.blast,
    clip: combo ? ['kick', 'Roundhouse Kick', 'Mma Kick', 'Spin Flip Kick'][beat] : 'kick',
    speed: q.speed,
    moving: !menu,
    grounded: y < 0.01 && !kick,
    superTime: superForm ? 55 - t : 0,
    boost: q.speed > 32,
    angle: 0,
    yaw: pi,
    kick,
    charge: 0,
    land: 0,
    brake: 0,
    hurtUntil: q.hurt + 1.65,
  };
  const ballAge = t - q.ball;
  const homing = ballAge < 0.72;
  const reach = homing ? smooth(ballAge, 0.11, 0.21) * (1 - smooth(ballAge, 0.36, 0.49)) : 0;
  actor.root.position.set(T.MathUtils.lerp(x, q.droneX, reach), y, -s - 7 * reach);
  if (homing)
    hero.root.visible = !((ballAge > 0.1 && ballAge < 0.19) || (ballAge > 0.36 && ballAge < 0.46));
  actor.root.rotation.y = menu ? -0.31 + 0.14 * Math.sin(t) : pi - 0.22 * q.turn;
  actor.pose(
    t + finishTime,
    !menu && finishTime < 2.5,
    (homing || q.y > 0.01) && !kick,
    p.boost,
    false,
    q.skate,
    q.turn,
    0,
    kick,
    p,
  );
  if (combo) {
    actor.root.rotation.y = pi + (beat % 2 ? -0.45 : 0.45);
    actor.root.position.x += beat % 2 ? 0.49 : -0.49;
    actor.root.position.y += beat === 3 ? 0.45 * Math.sin(pi * u) : 0;
  }
  const blastAge = q.real - q.blast - 0.21;
  power(
    actor,
    q.real,
    gather,
    blastAge < 0 ? 99 : blastAge,
    comboTime < 1.95 ? 99 : comboTime - 1.95,
    superForm && !vanish,
  );
  shock.visible = blastAge >= 0 && blastAge < 0.66;
  if (shock.visible) {
    shock.position.set(x, 0.52, -s);
    shock.scale.setScalar(0.1 + blastAge * 21);
    shock.material.opacity = 1 - blastAge / 0.66;
  }
  const dashAge = t - q.dash;
  echo.root.visible = dashAge < 0.32 && !menu && !kick && !homing;
  if (echo.root.visible) {
    ghost.opacity = 0.27 * (1 - dashAge / 0.32);
    ghost.color.setHex(superForm ? 0xffbe31 : 0xef4540);
    echo.root.position.set(q.dashX, y, -s + dashAge * 4);
    echo.root.rotation.y = pi;
    echo.pose(t, true, false, false, false, q.skate - dashAge, q.dashSide, 0, 0, p);
  }
  actor.root.updateMatrixWorld(true);
  const w = q.warn,
    wind = w ? smooth(t, w.at - 1.5, w.at) : 0;
  const slide = w?.kind === 'rush' ? smooth(wind, 0.6, 1) : 0;
  const slam = w?.kind === 'wave' ? Math.sin(pi * smooth(wind, 0.04, 0.68)) : 0;
  const stagger = Math.sin(pi * smooth(age, 0.045, 0.34));
  const flank =
    q.active && q.guard && !combo && !kick && !w
      ? smooth(t % 20, 0, 0.8) * (1 - smooth(t % 20, 0.8, 1.6))
      : 0;
  const gap = combo
    ? 1.15 + (beat === 3 ? 8 : 1) * recoil
    : kick
      ? 1.32 + recoil * 7
      : q.gap * (1 - slide) + 0.8 * slide - 2.1 * flank;
  const ex = combo
    ? q.endX
    : kick
      ? q.endX + q.side * recoil * 0.85
      : T.MathUtils.lerp(q.enemy, w?.lane ?? 0, slide);
  // Race in from the vanishing point. After the first shield, stay ahead until the rematch.
  const entry = 1 - smooth(t, 13, 17.8);
  const chase = t < 40 && (t >= 35 || (q.active && !q.guard));
  const getaway = t >= 40 && !q.guard ? smooth(age, 0, 2.6) : 0;
  enemy.root.visible = !menu && t >= 12 && t < 55 && getaway < 1;
  const retreat = chase ? smooth(q.guard ? t - 35 : age, 0, 1.6) * (1 - smooth(t, 36, 40)) : 0;
  const rivalGap = t < 20 ? 5 + 165 * entry * entry : gap + retreat * 18 + getaway * 165;
  enemy.root.position.set(
    t < 20 ? 3 + entry * 3 : ex,
    Math.sin(recoil * pi) * 0.52 + slam * 1.27 + stagger * 0.23,
    -s - rivalGap,
  );
  const leap = Math.sin(pi * smooth(t, 17.55, 18.45));
  if (t < 20) {
    enemy.root.position.y += 1.58 * leap;
    enemy.root.position.z -= 1.2 * leap;
  }
  chaseScene(q, menu, finishTime);
  enemy.root.rotation.set(
    -0.65 * Math.sin(recoil * pi),
    pi + 0.6 * recoil,
    0.09 * Math.sin(t * 5) + stagger * (beat % 2 ? 0.38 : -0.38) + getaway * 6,
  );
  if (enemy.root.visible)
    enemy.pose(t, q.speed, Math.max(wind, leap), recoil, smooth(age, 0.04, 0.36), {
      look: Math.sin(t * 2) * 0.18 + flank,
      phase: q.skate + 0.21,
      body: { grounded: true, speed: q.speed },
      steer: 0,
      kind: w?.kind === 'wave' ? 1 : w?.kind === 'rush' ? 2 : 0,
    });
  // Align the closest boot to the upper torso only at impact. Keep the root collider on course.
  if (kick && enemy.root.visible && Math.abs(u - CONTACT) < 0.2) {
    const target = enemy.chest
      .getWorldPosition(new T.Vector3())
      .lerp(enemy.neck.getWorldPosition(new T.Vector3()), 0.57);
    const feet = actor.toes.map((b) => b.getWorldPosition(new T.Vector3()));
    const boot =
      feet[0].distanceToSquared(target) < feet[1].distanceToSquared(target) ? feet[0] : feet[1];
    const correction = target.sub(boot).clampLength(0, 1.35);
    correction.y = Math.max(-actor.root.position.y, correction.y);
    actor.root.position.addScaledVector(correction, 1 - smooth(Math.abs(u - CONTACT), 0.01, 0.2));
    actor.root.updateMatrixWorld(true);
  }
  rimLight.position.set(ex + 1.5, 3.1, -s - gap);
  rimLight.intensity = enemy.root.visible ? 22 : 0;
  rings.forEach((m, i) => {
    const j = q.next + i,
      d = ringZ(j) - s;
    m.visible = !menu && !combo && (!kick || d > 10) && q.phase < 3 && d < 110;
    if (m.visible) {
      m.position.set(ringPath(j), 1.04 + 0.08 * Math.sin(j + t * 4), -s - d);
      m.rotation.y = 0.55 * Math.sin(t * 3 + j);
      m.material = ringValue(j) === 5 ? special : goldMat;
      m.scale.setScalar((ringValue(j) === 5 ? 1.34 : 1) * smooth(d, 0.55, 3) * (1 - smooth(d, 90, 110)));
    }
  });
  const next = gates[q.gate];

  // Mark the approach to the next gate on the wet road.
  guide.forEach((m, i) => {
    const d = i * 5 + 5 - (s % 5);
    m.visible = q.phase === 3 && !!next && d < (next.at - t) * 47;
    if (m.visible) m.position.set(next.x, 0.085, -s - d);
  });
  gate.visible = gateLight.visible = q.phase === 3 && !!next;
  if (gate.visible) {
    gate.position.set(next.x, 2.05, -s - (next.at - t) * 47);
    gateLight.position.copy(gate.position);
  }
  bands.forEach((m, i) => {
    m.visible = !!w && w.kind !== 'wave' && (!i || w.kind === 'split');
    shots[i].visible = m.visible && w.kind !== 'rush';
    if (m.visible) {
      const split = w.kind === 'split';
      const lane = split ? (w.safe === 0 ? (i ? 4.6 : -4.6) : i ? 0 : -w.safe) : w.lane;
      m.scale.x = split ? 4.6 / 2.86 : 1;
      m.position.set(lane, 0.078, -s - 6);
      danger.uniforms.clock.value = t;
      danger.uniforms.charge.value = wind;
      shots[i].position.set(
        T.MathUtils.lerp(ex, lane, wind),
        1 + Math.sin(pi * wind),
        -s - gap * (1 - wind),
      );
    }
  });
  volley.forEach((m, i) => {
    m.visible = w?.kind === 'barrage';
    if (m.visible)
      m.position.set(
        T.MathUtils.lerp(ex, w.lane + (i % 2 ? 1 : -1) * 0.82, wind),
        0.51 + 0.28 * i,
        -s - gap * (1 - wind) - i * 0.68,
      );
  });
  pulse.visible = w?.kind === 'wave';
  pulse.position.set(0, 0.39, -s - 9 * (1 - smooth(wind, 0.61, 1)));
  pulse.scale.x = smooth(wind, 0.52, 0.79);
  const flight = (t - q.shot) / 0.34;
  spear.visible = flight >= 0 && flight < 1;
  if (spear.visible) {
    aim.copy(enemy.root.position);
    aim.y += 1.24;
    spear.position.set(x + 0.7, y + 1, -s).lerp(aim, flight);
    spear.lookAt(aim);
  }
  if (!menu && !vanish && !homing) {
    wake.update(actor, p, t);
    trails.update(actor, p, t);
  } else {
    wake.clear();
    trails.clear();
  }
  aura(actor.root, t, vanish ? 0 : p.superTime, 0);
  const ballFlash = homing && !hero.root.visible;
  bolt.visible = !!vanish || ballFlash;
  if (ballFlash) {
    bolt.position.set(x, 1.45, -s);
    bolt.rotation.y = Math.atan2(7, q.droneX - x);
    bolt.scale.x = Math.hypot(7, q.droneX - x);
  }
  if (vanish) {
    bolt.position.set(q.startX, 1, -s);
    bolt.rotation.y = Math.atan2(1.4, q.endX - q.startX);
    bolt.scale.x = Math.hypot(1.4, q.endX - q.startX);
  }
  const burstAge = Math.min(age, superForm ? t - q.superAt : 99);
  shards.visible = burstAge >= 0 && burstAge < 0.57;
  if (shards.visible) {
    const f = burstAge / 0.57;
    sparks.forEach((v, i) => {
      tmp.position.set(x, 1.2, -s - 1.1).addScaledVector(v, 6 * f);
      tmp.position.y -= f * f * 3;
      tmp.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP, aim.copy(v).normalize());
      tmp.scale.set(0.014, 0.18, 0.014).multiplyScalar((1 - f) * (1 + (i % 3) * 0.23));
      tmp.updateMatrix();
      shards.setMatrixAt(i, tmp.matrix);
    });
    shards.instanceMatrix.needsUpdate = true;
  }
  const hit = Math.exp(-Math.abs(age) * 14),
    hurt = Math.exp(-Math.abs(t - q.hurt) * 7);
  const cut = combo
    ? smooth(comboTime, 0, 0.21) * (1 - smooth(comboTime, 2, 2.3))
    : smooth(u, 0.05, 0.4) * (1 - smooth(u, 0.56, 1));
  const cam = CONFIG.chase,
    ease = 1 - Math.exp(-dt * cam.follow);
  view += (Number(high) - view) * ease;
  lead += (q.turn * 0.46 - lead) * ease;
  velocity += (q.speed - velocity) * ease;
  const pull = T.MathUtils.lerp(cam.distance + 0.035 * (velocity - 28), cam.tacticalDistance, view);
  const angle = yaw + (1 - smooth(t, 0, 1.26)) * pi;
  camera.position.set(
    x + pull * Math.sin(angle),
    T.MathUtils.lerp(cam.height, cam.tacticalHeight, view) + pitch + q.y * 0.43,
    -s + pull * Math.cos(angle),
  );
  if ((kick || combo) && !high)
    camera.position.lerp(aim.set(x + q.side * (combo ? 4 : 4.8), 1.72, -s + (combo ? 1.5 : 2.44)), cut);
  const dive = homing ? smooth(ballAge, 0, 0.25) * (1 - smooth(ballAge, 0.35, 0.69)) : 0;
  camera.position.z -= 3.6 * dive;
  camera.position.x += (q.droneX - x) * dive * 0.55;
  if (combo && !high) {
    const orbit = 1.44 - 0.48 * smooth(comboTime, 0.34, 1.48) + 0.36 * smooth(comboTime, 1.5, 1.9);
    const radius = 3.75 + 3.1 * smooth(comboTime, 1.96, 2.29);
    camera.position.lerp(
      aim.set(
        x + q.side * radius * Math.sin(orbit),
        2.05 - 1.28 * Math.sin(pi * smooth(comboTime, 0.56, 1.72)) + 1.3 * smooth(comboTime, 1.9, 2.26),
        -s - 0.6 + radius * Math.cos(orbit),
      ),
      cut,
    );
  }
  if (!high && !kick && transform > 0) {
    camera.position.lerp(aim.set(x + (x > 0 ? -3.6 : 3.6), 1.6, -s + 2.2), transform);
  }
  camera.position.x = clamp(camera.position.x, -7.6, 7.6);
  camera.lookAt(
    x + lead + (q.droneX - x) * dive * 0.62,
    cam.aim + 0.28 * cut + q.y * 0.48,
    -s - 1.9 - 2.85 * view - 4 * dive,
  );
  if (combo && !high) camera.lookAt(x, 1.45, -s - 0.75);
  if (!high && transform > 0 && !kick) camera.lookAt(x, cam.aim, -s - 1.9 + 1.7 * transform);
  camera.rotateZ(
    -0.075 * q.dashSide * Math.sin(pi * smooth(t - q.dash, 0, 0.34)) -
      0.04 * q.turn +
      0.032 * hit * Math.sin(t * 95),
  );
  camera.fov = cam.fov + view * 3 + (velocity - 28) * 0.12 + flash * 5;
  if (menu) {
    camera.position.set(1.1, 1.35, 4.4);
    camera.lookAt(-1.23, 1.24, 0);
    camera.fov = 36;
  }
  if (finishTime > 0) {
    const a = pi * smooth(finishTime, 0, 2.65);
    camera.position.set(x + 5 * Math.sin(a), 2.65 - 0.98 * Math.sin(a * 0.85), -s + 5 * Math.cos(a));
    camera.lookAt(x, 1.32, -s);
    camera.fov = 52 - 10 * smooth(finishTime, 0, 2.9);
  }
  camera.updateProjectionMatrix();
  lighting(camera, -s, t, actor.root.position, p);
  red.position.set(x + 1.76, 1.9, -s + 1);
  red.color.setHex(superForm ? 0xffae26 : 0xff3012);
  red.intensity = 3.6 + hit * 62 + flash * 55 + (vanish ? 18 : 0);
  cool.position.set(x - 2.1, 3.1, -s - 1.9);
  reflect(renderer, camera, t, actor.root, +superForm);
  present(
    scene,
    camera,
    t,
    p.boost ? 0.7 : 0.05,
    q.real < q.slowUntil || combo ? 0.25 : 0,
    hit * 0.48 + hurt,
  );
  ctx.drawImage(renderer.domElement, 0, 0, 1920, 1080);
  if (q.real < q.slowUntil || combo) {
    const edge = ctx.createRadialGradient(960, 540, 310, 960, 540, 1080);
    edge.addColorStop(0, '#173fff00');
    edge.addColorStop(1, '#278aff8a');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 1920, 1080);
  }
  if (blastAge >= 0 && blastAge < 0.22) {
    ctx.fillStyle = 'rgba(255,218,115,' + 0.57 * (1 - blastAge / 0.22) + ')';
    ctx.fillRect(0, 0, 1920, 1080);
  }

  if (flash > 0.01) {
    ctx.fillStyle = 'rgba(255,240,191,' + flash * 0.93 + ')';
    ctx.fillRect(0, 0, 1920, 1080);
  }
  hud(q, mode, muted, showRate ? rate : 0);
}
function play(reset = false) {
  if (mode === 'race' && !reset) return;
  const resume = mode === 'paused' && !reset;
  if (!resume) {
    finishTime = 0;
    state = fresh();
    trails.clear();
    wake.clear();
    yaw = pitch = 0;
    high = false;
    view = lead = velocity = 0;
  }
  mode = 'race';
  start(!resume);
  last = performance.now();
}
function stop() {
  if (mode !== 'race') return;
  mode = 'paused';
  pause();
  keys = {};
  drag = false;
  draw(0);
}
window.onkeydown = (e) => {
  const k = e.code;
  keys[k] = true;
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'F3'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  if (k === 'Enter') play();
  else if (k === 'KeyR') play(true);
  else if (k === 'Escape') mode === 'paused' ? play() : stop();
  else if (k === 'KeyM') muted = mute();
  else if (k === 'F3') showRate = !showRate;
  else if (mode === 'race') {
    if (k === 'KeyC') {
      high = !high;
      yaw = pitch = 0;
    }
    command(state, k, sound);
  }
};
window.onkeyup = (e) => (keys[e.code] = false);
window.onblur = stop;
screen.onpointerdown = (e) => {
  if (mode !== 'race') {
    play();
    return;
  }
  drag = true;
  screen.setPointerCapture(e.pointerId);
};
screen.onpointermove = (e) => {
  if (drag) {
    yaw -= e.movementX * 0.005;
    pitch = clamp(pitch + e.movementY * 0.009, -1, 3);
  }
};
screen.onlostpointercapture = () => (drag = false);
let last = performance.now(),
  rate = 60,
  interval = 0,
  frames = 0,
  scale = 0.85;
function frame(now) {
  const delta = Math.max(0, (now - last) / 1000);
  last = now;
  if (mode === 'menu' || mode === 'race' || mode === 'finish') {
    const dt = Math.min(0.25, delta);
    if (mode === 'finish') {
      finishTime += dt;
      state.speed = 47 * (1 - smooth(finishTime, 0, 2.6));
      state.s += dt * state.speed;
      state.skate += (dt * state.speed) / 30;
      state.turn *= Math.exp(-12 * dt);
      if (finishTime >= 3) {
        mode = 'result';
        music.pause();
      }
    } else if (mode === 'menu') menuTime += dt;
    else {
      // Keep moving objects and impact checks stable across refresh rates.
      const count = Math.ceil(dt * 120);
      for (let i = 0; i < count; i++) tick(state, keys, dt / count, sound);
      if (!drag) {
        yaw *= Math.exp(-dt * 5);
        pitch *= Math.exp(-dt * 5);
      }
      ambience(state);
      if (state.result) {
        mode = state.result === 'Stage clear' ? 'finish' : 'result';
        if (mode === 'result') music.pause();
        ambience(null);
        keys = {};
      }
    }
    draw(dt);
    interval += delta;
    frames++;
    if (interval > 1.25) {
      rate = Math.round(frames / interval);
      interval = frames = 0;
      const next = clamp(scale + (rate < 45 ? -0.11 : rate > 57 ? 0.05 : 0), 0.57, 1);
      if (next !== scale) {
        scale = next;
        renderer.setSize(Math.round(1920 * scale), Math.round(1080 * scale), false);
      }
    }
  }
  requestAnimationFrame(frame);
}
document.querySelector('#load').remove();
requestAnimationFrame(frame);
