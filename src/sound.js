// Music and sound effects. Most effects are made with the Web Audio API.
import { inCombo } from './rules.js';
// Only one plays at a time. The Eclipse song comes back for the last stage and the credits.
const track = (file) => Object.assign(new Audio(file), { loop: true, volume: 0 });
const tracks = { run: track('./music.m4a'), eclipse: track('./phase1.m4a'), doom: track('./phase2.m4a') };
tracks.escape = tracks.eclipse;
let music = tracks.run;
export function playTrack(stage) {
  const next = tracks[stage] || tracks.run;
  if (next === music) return;
  music.pause();
  music = next;
  music.currentTime = 0;
  if (context) music.play().catch(console.warn);
}
let context,
  bus;
const samples = {};
export function start(restart) {
  if (!context) {
    context = new AudioContext();
    bus = context.createDynamicsCompressor();
    bus.connect(context.destination);
    filterFX = context.createBiquadFilter();
    filterFX.frequency.value = 20000;
    filterFX.connect(bus);
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wind = context.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    const filter = context.createBiquadFilter();
    filter.frequency.value = 620;
    air = context.createGain();
    air.gain.value = 0;
    wind.connect(filter).connect(air).connect(filterFX);
    wind.start();
    hum = context.createOscillator();
    hum.frequency.value = 87;
    hum.type = 'triangle';
    humGain = context.createGain();
    humGain.gain.value = 0;
    hum.connect(humGain).connect(filterFX);
    hum.start();
    engine = context.createOscillator();
    engine.type = 'triangle';
    level = context.createGain();
    level.gain.value = 0;
    pan = context.createStereoPanner();
    engine.connect(level).connect(pan).connect(filterFX);
    engine.start();
    const delay = context.createDelay();
    delay.delayTime.value = 0.17;
    echo = context.createGain();
    echo.gain.value = 0;
    bus.connect(delay).connect(echo).connect(context.destination);
    for (const id of ['surge', 'snap', 'arc', 'ring', 'teleport', 'warp', 'blast'])
      fetch('./' + id + '.mp3')
        .then((r) => r.arrayBuffer())
        .then((b) => context.decodeAudioData(b))
        .then((b) => (samples[id] = b))
        .catch(console.warn);
  }
  context.resume();
  if (restart) {
    music.pause();
    music = tracks.run;
    music.currentTime = 18;
  }
  music.play().catch(console.warn);
}
// M turns off the music only. Sound effects keep playing.
let muted = false;
export function mute() {
  muted = !muted;
  for (const m of Object.values(tracks)) m.muted = muted;
  return muted;
}
export function pause() {
  music.pause();
  context?.suspend();
}
let lastRing = 0;
// The crack of a kick or punch: a very short burst of noise over a low drum.
function thump(t, beat) {
  const heavy = beat === 4, quick = beat === 5;
  const crack = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
  crack.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = heavy ? 900 : 1700;
  gain.gain.setValueAtTime(heavy ? 1.5 : quick ? 0.45 : 0.9, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.22 : 0.09));
  crack.connect(filter).connect(gain).connect(bus);
  crack.start(t, Math.random());
  crack.stop(t + 0.25);
  const drum = context.createOscillator(), body = context.createGain();
  drum.frequency.setValueAtTime(heavy ? 150 : 190, t);
  drum.frequency.exponentialRampToValueAtTime(38, t + 0.16);
  body.gain.setValueAtTime(heavy ? 1.1 : quick ? 0.4 : 0.8, t);
  body.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.5 : 0.2));
  drum.connect(body).connect(bus);
  drum.start(t);
  drum.stop(t + 0.5);
}
// Bent metal: a thump, a burst of noise and a few high tones that do not fit together.
function crash(t) {
  thump(t, 4);
  for (const freq of [430, 677, 1190, 1735]) {
    const tone = context.createOscillator(), gain = context.createGain();
    tone.type = 'square';
    tone.frequency.setValueAtTime(freq * (0.95 + 0.1 * Math.random()), t);
    gain.gain.setValueAtTime(0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.2 + 120 / freq);
    tone.connect(gain).connect(bus);
    tone.start(t);
    tone.stop(t + 0.6);
  }
}
export function sound(id, beat = 0) {
  if (!context) return;
  const t = context.currentTime;
  if (id === 'ring') {
    if (t - lastRing < 0.06) return; // Never stack many rings on top of each other.
    lastRing = t;
  }
  if (id === 'hit' && beat) thump(t, beat);
  if (id === 'crash') return crash(t);
  if (id === 'blast') return thump(t, 4); // The recording is already running, see 'gather'.
  if (['launch', 'explosion', 'impact', 'wave', 'defeat', 'slam'].includes(id)) {
    const duration = { launch: 0.4, impact: 0.5, wave: 0.6, defeat: 1.9, slam: 0.9 }[id] || 0.88;
    const src = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      gain = context.createGain();
    src.buffer = noise;
    filter.frequency.value = id === 'launch' ? 2600 : 840;
    filter.frequency.exponentialRampToValueAtTime(95, t + duration);
    gain.gain.value = { launch: 0.4, impact: 0.8, wave: 0.6 }[id] || 2.2;
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter).connect(gain).connect(filterFX);
    src.start();
    src.stop(t + duration);
    return;
  }
  id = { control: 'teleport', gather: 'blast' }[id] || id;
  if (samples[id]) {
    const sample = context.createBufferSource(),
      level = context.createGain();
    sample.buffer = samples[id];
    level.gain.value = { snap: 1.55, arc: 0.48, surge: 0.6, ring: 0.045, teleport: 0.9, warp: 0.9, blast: 1 }[id];
    sample.connect(level).connect(filterFX);
    sample.start();
    return;
  }
  const osc = context.createOscillator(),
    vol = context.createGain();
  const freq =
    {
      attack: 240,
      rage: 70,
      charge: 350,
      release: 875,
      perfect: 1045,
      control: 1250,
      gate: 840,
      win: 420,
      open: 640,
      hurt: 145,
      jump: 260,
      heal: 590,
      bounce: 190,
      pattern: 784,
      hit: [103, 130, 157, 190, 70, 150][beat],
    }[id] || 330;
  osc.type = beat === 4 ? 'sine' : id === 'hurt' ? 'sawtooth' : 'triangle';
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(
    freq * (['win', 'open', 'gate', 'jump', 'perfect', 'charge', 'heal', 'pattern'].includes(id) ? 2 : 0.36),
    t + 0.24,
  );
  vol.gain.setValueAtTime(id === 'hit' ? (beat === 4 ? 0.95 : 0.63) : 0.16, t);
  vol.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  osc.connect(vol).connect(filterFX);
  osc.start();
  osc.stop(t + 0.4);
}

let hum, humGain, filterFX, air, noise, engine, level, pan, echo;
// Background layers that follow the game every frame. Pass null to silence them.
export function ambience(p) {
  if (!context) return;
  const on = !!p,
    slow = p && (p.real < p.slowUntil || inCombo(p)),
    drone = p && p.objects.find((o) => o.type === 'drone' && !o.gone && o.s > p.s && o.s - p.s < 45);
  const set = (param, v) => param.setTargetAtTime(v, context.currentTime, 0.065);
  set(humGain.gain, on && p.superLeft > 0 ? 0.045 : 0);
  set(air.gain, on ? p.speed * 0.0022 : 0);
  set(level.gain, on && drone ? 0.04 : 0);
  set(pan.pan, drone ? Math.max(-1, Math.min(1, (drone.x - p.x) / 6)) : 0);
  // Chaos Control muffles everything, as if under water.
  set(filterFX.frequency, slow ? 950 : 20000);
  const goal = !p ? 0.12 : slow ? 0.08 : p.outro ? 0.1 : 0.3;
  music.volume += (goal - music.volume) * 0.06;
}
