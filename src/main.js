// Starts the game, reads the keyboard and mouse, and runs the frame loop:
// input -> rules (tick) -> 3D scene -> bloom -> HUD.
import * as T from 'three';
import { fresh, tick, command, retry, practice, stageId, isSlow, inCombo, isSuper, level, say, homingTarget, inBlast } from './rules.js';
import { updateMood } from './mood.js';
import { setupLighting } from './lighting.js';
import { createBloom } from './bloom.js';
import { bridge } from './bridge.js';
import { createTunnel, onWall } from './tunnel.js';
import { createEffects } from './effects.js';
import { createProps } from './props.js';
import { createPlayer } from './player.js';
import { strikeState, BLAST_HIT } from './fightMoves.js';
import { createBosses } from './bosses.js';
import { createCamera } from './camera.js';
import { lastPush, nextStyle } from './skating.js';
import { onWater } from './course.js';
import { CREDITS_TIME } from './credits.js';
import { createSpears } from './spears.js';
import { screen, ctx, hud } from './hud.js';
import { start, pause, mute, sound, ambience, playTrack } from './sound.js';
import { robot } from './robot.js';
import { nextPart } from './phong.js';

// Address options: ?stage=3 starts at a stage (0 to 4), ?auto lets the robot play, ?fps shows the frame rate,
// ?size=0 to 3 fixes the picture size (0 is the sharpest).
const options = new URLSearchParams(location.search);
const scene = new T.Scene();
const renderer = new T.WebGLRenderer({ powerPreference: 'high-performance' });
renderer.setSize(1920, 1080, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;

const lighting = setupLighting(scene),
  reflect = bridge(scene),
  present = createBloom(renderer),
  effects = createEffects(scene),
  props = createProps(scene),
  tunnel = createTunnel(scene),
  view = createCamera();
const player = await createPlayer(scene),
  bosses = await createBosses(scene, effects);
const spears = createSpears(scene);
// Marks the target that a second Space would hit.
const marker = new T.Mesh(
  new T.RingGeometry(0.78, 0.92, 4),
  new T.MeshBasicMaterial({ color: 0x8dff6a, fog: false, transparent: true, depthTest: false, side: T.DoubleSide }),
);
marker.renderOrder = 5;
scene.add(marker);

let free = options.has('free'); // the mode chosen in the menu
let state = fresh(free),
  mode = 'menu', // menu, play, paused, finish, result
  keys = {}, // keys held down right now
  clock = 0, // animation time
  finish = 0, // seconds since the finish line
  freeze = 0, // short pause on a heavy hit
  muted = false,
  showFps = options.has('fps');
const target = new T.Vector3(), // the boss's chest
  contact = new T.Vector3(); // where the running hit lands

// The rules call this when something happens. It plays the sound and the effect.
function event(id, beat) {
  sound(id, beat);
  // `floor` is the height of the ground under him. It is only above 0 on the tunnel wall.
  const { x, y: floor } = onWall(state, state.x, 0),
    { speed } = state,
    z = -state.s;
  if (id === 'hit') {
    // beat 0: spear, 1 to 3: kicks, 4: the last and heaviest hit, 5: a quick punch.
    const heavy = beat === 4, punch = beat === 5;
    effects.burst(contact.x, contact.y, contact.z + 0.6, isSuper(state) ? 0xffc23a : 0xff4a22, [16, 40, 40, 34, 70, 12][beat], [9, 12, 12, 11, 17, 8][beat], 0.1, speed);
    if (!beat) effects.flash(contact.x + Math.random() - 0.5, contact.y + Math.random() - 0.5, contact.z + 0.8, 1.3);
    if (beat === 1 || beat === 2) effects.ring(contact.x, contact.y, contact.z, isSuper(state) ? 0x7a5a26 : 0x6a3020, 2, false);
    if (beat) {
      effects.flash(contact.x, contact.y, contact.z + 0.9, heavy ? 3 : punch ? 0.8 : 1.8);
      effects.slash(contact.x, contact.y, contact.z + 0.5, heavy ? 2.6 : punch ? 0.9 : 1.7, isSuper(state) ? 0xffcf5a : 0xff5a3a, view.camera);
    }
    freeze = heavy ? 0.13 : punch ? 0.018 : beat ? 0.075 : 0; // Stopping for a few frames makes the hit feel heavy.
    view.shake(heavy ? 1.1 : punch ? 0.3 : beat ? 0.7 : 0.28);
  } else if (id === 'arc') {
    // The throw leaves a curved stroke of light in front of him.
    effects.slash(x + 0.3, floor + 1.2, z - 0.7, 1.5, isSuper(state) ? 0xffc23a : 0xb4ff5a, view.camera);
  } else if (id === 'slam') {
    // The boss hits the road: a ring of dust and stones.
    if (state.boss?.id === 'eclipse') {
      effects.ring(target.x, 0.15, target.z, 0xffb070, 9);
      effects.burst(target.x, 0.3, target.z, 0x9a8f88, 60, 9, 0.16, speed);
      effects.crack(target.x, target.z - 2.2);
    }
  } else if (id === 'blast') {
    effects.burst(target.x, target.y + 0.5, target.z + 1, 0xd8ff7a, 120, 26, 0.18, speed);
    view.shake(1.6);
    freeze = 0.08;
  } else if (id === 'hurt') {
    view.shake(1.5);
    freeze = 0.07;
    effects.burst(x, floor + 1, z, 0xffc531, 26, 6, 0.1, speed);
    effects.flash(x, floor + 1.1, z - 0.7, 1.8);
  } else if (id === 'impact') {
    view.shake(0.45);
    const safe = state.attack?.safe;
    effects.burst(safe === undefined ? x * 0.3 : -Math.sign(safe || 1) * 4, 0.4, z - 3, 0xff4a1c, 40, 10, 0.13, speed * 0.7);
  } else if (id === 'perfect') effects.ring(x, floor + 0.12, z, 0x7df3ff, 5);
  else if (id === 'charge') {
    effects.ring(x, floor + 0.12, z, 0xff6a2c, 6);
    view.shake(0.2);
  } else if (id === 'boost') {
    // He breaks the sound barrier: a ring around him, a flash and gold sparks.
    const up = floor + state.alt + 1.1;
    effects.ring(x, up, z - 1, 0xffd870, 9, false);
    effects.flash(x, up, z - 0.5, 2.4);
    effects.burst(x, up, z, 0xffc23a, 46, 11, 0.09, speed * 0.6);
    view.shake(0.5);
  } else if (id === 'bounce') {
    effects.burst(x + Math.sign(x) * 0.8, floor + 0.8, z, 0x8fe8ff, 24, 7, 0.07, speed);
    view.shake(0.25);
  } else if (id === 'pattern') {
    effects.ring(x, floor + 0.2, z, 0xffd050, 6);
    effects.burst(x, floor + 1.2, z, 0xffd050, 26, 6, 0.07, speed);
  } else if (id === 'heal') {
    effects.ring(x, floor + 0.2, z, 0x59f08a, 5);
    effects.burst(x, floor + 1, z, 0x59f08a, 30, 5, 0.08, speed);
  } else if (id === 'surge') {
    effects.ring(x, floor + 0.2, z, 0xffd050, 16);
    effects.burst(x, floor + 1.2, z, 0xffd050, 90, 13, 0.12, speed);
    view.shake(0.8);
  } else if (id === 'explosion') {
    view.shake(0.35);
  } else if (id === 'rage') {
    effects.ring(target.x, target.y, target.z, 0xff3010, 14, false);
    view.shake(0.8);
  } else if (id === 'defeat') {
    freeze = 0.2;
    view.shake(1.2);
  } else if (id === 'gate') {
    effects.ring(x, floor + 2, z, 0xffe080, 7, false);
    effects.burst(x, floor + 2, z, 0xffd050, 40, 9, 0.1, speed);
  }
}

function simulate(dt) {
  if (freeze > 0) {
    freeze -= dt;
    return;
  }
  if (options.has('auto')) autoPlay();
  const before = state.stage;
  // Small fixed-size steps keep jumps and hits the same at any frame rate.
  const steps = Math.ceil(dt * 120);
  for (let i = 0; i < steps; i++) tick(state, keys, dt / steps, event);
  for (const o of state.objects)
    if (o.gone && !o.shown) {
      o.shown = true;
      const at = onWall(state, o.x, 1.4, o.s);
      if (o.type === 'capsule') continue;
      effects.burst(at.x, at.y, -o.s, o.type === 'drone' ? 0xff8a30 : 0xff5a30, 34, 9, 0.14, state.speed * 0.8);
      effects.flash(at.x, at.y, -o.s, 2.2);
      effects.debris(at.x, at.y, -o.s, o.type === 'drone' ? 7 : 16, o.type === 'drone' ? 0x59657a : o.type === 'wall' ? 0xd07a22 : 0x8a4a22, state.speed);
    }
  if (state.stage !== before) playTrack(stageId(state));
  if (state.result) {
    mode = state.result === 'win' && !state.free ? 'finish' : 'result';
    state.total = state.real; // The clock stops here.
    finish = 0;
    keys = {};
  }
}
const memo = {};
function autoPlay() {
  const p = state,
    move = robot(p, Number(options.get('auto')) || 1, memo);
  keys = move.keys;
  if (move.jump) command(p, 'Space', event);
  const ready = p.boss && p.stageAge > 3;
  if (ready && !p.attack && p.chaos > 60 && !isSlow(p) && p.boss.count % 4 === 3) command(p, 'KeyX', event);
  if (ready && (p.window > p.time || isSuper(p) || isSlow(p))) command(p, 'KeyF', event);
  if (ready && ((p.chaos >= 100 && !p.boss.superUsed) || (isSuper(p) && p.superLeft < 4))) command(p, 'KeyE', event);
  const drone = p.objects.some((o) => o.type === 'drone' && !o.gone && o.s - p.s > 5 && o.s - p.s < 70);
  if (p.rings > 40 && p.real - p.shot > 0.8 && !p.attack && (p.boss ? ready : drone)) command(p, 'KeyV', event);
}

// Sparks fly from the foot at every push, or water if the road is flooded.
let seenPush = '';
function pushSparks(p) {
  const push = lastPush(p);
  if (push.id === seenPush) return;
  seenPush = push.id;
  if (p.y > 0.05 || isSuper(p) || p.result || inCombo(p) || p.s < 1) return;
  const spot = onWall(p, p.x + push.side * (push.hard ? 1 : 0.5), 0);
  const count = (push.hard ? 12 : 5) + 5 * level(p);
  effects.burst(spot.x, spot.y + 0.12, -p.s + 0.4, onWater() ? 0xbfeaff : 0xff5a2a, count, push.hard ? 4.5 : 2.6, 0.055, p.speed * 0.8, false);
}

function draw(dt) {
  const p = state,
    inMenu = mode === 'menu';
  const hit = p.boss && !inMenu ? strikeState(p) : null;
  updateMood(inMenu ? 'run' : stageId(p), dt);
  const boss = bosses.update(p, clock, hit);
  target.copy(boss.chest);
  contact.copy(hit ? boss.before : boss.chest);
  const moving = !inMenu;
  const info = player.update(p, clock, dt, boss, moving, hit);
  if (inMenu) info.actor.root.rotation.y = -0.31 + 0.12 * Math.sin(clock * 0.8);
  props(p, clock);
  spears(p, clock, target);
  drawMarker(p);
  if (mode === 'play') pushSparks(p);
  effects.update(dt, 0);
  view.update(p, clock, dt, hit, boss, mode, finish, info.head);
  lighting(view.camera, p, clock, info.heat, info.golden);
  const inside = tunnel(p, clock, info.body, info.heat, info.golden);
  reflect(renderer, view.camera, clock, info.body, Number(info.golden), p.s, info.heat, inside);
  const slow = !inMenu && (isSlow(p) || inCombo(p));
  // The world goes dark while he gathers the Chaos Blast.
  const gather = (p.real - p.blast) / BLAST_HIT;
  const dark = gather > 0 && gather < 1 ? Math.min(1, gather * 3) : 0;
  present(scene, view.camera, clock, inMenu ? 0 : hit?.dash > 0.02 && hit.since < 0.25 ? 1 : 0.25 * level(p), slow ? 0.22 : 0, Math.exp(-(p.real - p.hitReal) * 14) * 0.4, dark);
  ctx.drawImage(renderer.domElement, 0, 0, 1920, 1080);
  hud(p, mode, { muted, finish, fps: showFps ? fps : 0 });
}
function drawMarker(p) {
  const aim = mode === 'play' ? homingTarget(p) : null;
  marker.visible = !!aim;
  if (!aim) return;
  if (aim === p.boss) marker.position.copy(target);
  else {
    const at = onWall(p, aim.x, 1.55, aim.s);
    marker.position.set(at.x, at.y, -aim.s);
  }
  marker.quaternion.copy(view.camera.quaternion);
  marker.rotateZ(clock * 3);
  // Grow with distance, so it stays easy to see.
  marker.scale.setScalar(0.8 + marker.position.distanceTo(view.camera.position) * 0.05);
}

function begin() {
  state = fresh(free);
  const stage = Number(options.get('stage')) || 0;
  if (stage) practice(state, stage);
  view.reset();
}
function play() {
  if (mode === 'finish' && finish > 1) mode = 'result'; // Enter skips the credits.
  else if (mode !== 'play' && mode !== 'finish') go();
}
// Back to the main menu, to choose the other mode.
function toMenu() {
  mode = 'menu';
  state = fresh(free);
  finish = 0;
  keys = {};
  player.clear();
  effects.clear();
  view.reset();
  ambience(null);
  pause();
}
function go() {
  const resume = mode === 'paused';
  start(mode === 'menu');
  if (mode === 'menu' || state.result === 'win') begin();
  else if (mode === 'result') retry(state);
  if (!resume) {
    player.clear();
    effects.clear();
    finish = 0;
  }
  playTrack(stageId(state));
  mode = 'play';
}
function stop() {
  if (mode !== 'play') return;
  mode = 'paused';
  keys = {};
  ambience(null);
  pause();
}

window.onkeydown = (e) => {
  const k = e.code;
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'F3'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys[k] = true;
  if (mode === 'menu' && (k === 'Enter' || k === 'KeyF')) free = k === 'KeyF';
  if (k === 'Enter' || (mode === 'menu' && k === 'KeyF')) play();
  else if (k === 'KeyQ' && (mode === 'paused' || mode === 'result')) toMenu();
  else if (k === 'KeyT') say(state, 'SKATING   ' + nextStyle(state));
  else if (k === 'Escape') mode === 'paused' ? play() : stop();
  else if (k === 'KeyM') muted = mute();
  else if (k === 'F3') showFps = !showFps;
  else if (k === 'KeyC') say(state, 'CAMERA   ' + view.next());
  else if (k === 'KeyL') say(state, nextPart());
  else if (k === 'KeyR' && mode !== 'menu' && mode !== 'finish') {
    mode = 'menu';
    play();
  } else if (mode === 'play') command(state, k, event);
};
window.onkeyup = (e) => (keys[e.code] = false);
window.onblur = () => !options.has('auto') && stop();

// Mouse: a short click throws a spear, dragging turns the camera.
let press = null;
screen.onpointerdown = (e) => {
  if (mode !== 'play') {
    // The second button of the menu starts the free run.
    if (mode === 'menu') free = (e.offsetX / screen.clientWidth) * 1920 > 600 && (e.offsetX / screen.clientWidth) * 1920 < 1090 && (e.offsetY / screen.clientHeight) * 1080 > 860;
    return play();
  }
  press = { moved: 0 };
  screen.setPointerCapture(e.pointerId);
};
screen.onpointermove = (e) => {
  if (!press) return;
  press.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
  if (press.moved < 8) return;
  view.orbit.held = true;
  view.orbit.yaw -= e.movementX * 0.005;
  view.orbit.pitch = Math.min(3.5, Math.max(-1.6, view.orbit.pitch + e.movementY * 0.009));
};
screen.onlostpointercapture = () => {
  if (press && press.moved < 8 && mode === 'play') command(state, 'KeyV', event);
  press = null;
  view.orbit.held = false;
};

// After the finish line he keeps flying into the sunrise while the credits roll.
function flyOn(dt) {
  const p = state,
    ease = (rate) => 1 - Math.exp(-rate * dt);
  finish += dt;
  p.real += dt;
  p.speed += (50 - p.speed) * ease(1);
  p.s += p.speed * dt;
  p.skate += dt;
  p.y = Math.max(0, p.y - 6 * dt);
  p.climb = 0;
  p.alt *= 1 - ease(1.5);
  // Wide, slow curves from side to side.
  const away = 2.4 * Math.sin(finish * 0.6) - p.x;
  p.turn += (Math.max(-0.7, Math.min(0.7, away * 0.6)) - p.turn) * ease(3);
  p.x += away * ease(1.1);
  // A barrel roll every eight seconds.
  if (finish > 5 && p.real - p.dash > 8) {
    p.dash = p.real;
    p.dashSide = -p.dashSide || 1;
  }
  if (mode === 'finish' && finish > CREDITS_TIME) mode = 'result';
}

let last = performance.now(),
  fps = 60,
  frames = 0,
  elapsed = 0,
  slowChecks = 0;
// Picture sizes. Slow computers step down. Changing size causes a small stutter,
// so it only happens after 2.5 slow seconds in a row and never goes back up.
const SIZES = [1, 0.85, 0.7, 0.55];
let size = 0;
function setSize(index) {
  size = Math.min(SIZES.length - 1, index);
  renderer.setSize(Math.round(1920 * SIZES[size]), Math.round(1080 * SIZES[size]), false);
}
if (options.has('size')) setSize(Number(options.get('size')));
function measure(seconds) {
  frames++;
  elapsed += seconds;
  if (elapsed < 1.25) return;
  fps = Math.round(frames / elapsed);
  frames = elapsed = 0;
  slowChecks = fps < 48 && mode === 'play' ? slowChecks + 1 : 0;
  if (slowChecks < 2 || size === SIZES.length - 1 || options.has('size')) return;
  slowChecks = 0;
  setSize(size + 1);
}
function frame(now) {
  requestAnimationFrame(frame); // Ask for the next frame first, so one error cannot stop the game.
  const seconds = Math.max(0, (now - last) / 1000),
    dt = Math.min(0.05, seconds);
  last = now;
  if (mode !== 'paused') {
    const slow = mode === 'play' && (isSlow(state) || inCombo(state));
    clock += dt * (slow ? 0.4 : 1);
    if (mode === 'play') simulate(dt);
    else if (state.result === 'win') flyOn(dt);
    ambience(mode === 'play' || mode === 'finish' ? state : null);
  }
  draw(mode === 'paused' ? 0 : dt);
  measure(seconds);
}
if (options.has('debug')) window.game = { read: () => ({ state, mode, clock, fps, size }), view, scene, renderer };
// Draw everything once, hidden things too. The graphics card then prepares all its
// programs now, instead of stopping for a moment when an effect first appears.
function warmUp() {
  const hidden = [];
  scene.traverse((o) => o.visible || hidden.push(o));
  for (const o of hidden) o.visible = true;
  view.camera.position.set(0, 3, 8);
  view.camera.lookAt(0, 1, 0);
  present(scene, view.camera, 0, 0, 0, 0, 0);
  for (const o of hidden) o.visible = false;
}
warmUp();
document.querySelector('#load').remove();
requestAnimationFrame(frame);
