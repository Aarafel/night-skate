// Music and sound effects. Most effects are made with the Web Audio API.
import { inCombo } from './rules.js';
// One track for running, one for each boss. Only one plays at a time.
const track = (file) => Object.assign(new Audio(file), { loop: true, volume: 0 });
const tracks = { run: track('./music.m4a'), eclipse: track('./phase1.m4a'), doom: track('./phase2.m4a') };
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
  bus,
  muted = false;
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
    for (const id of ['surge', 'snap', 'arc'])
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
export function mute() {
  muted = !muted;
  for (const m of Object.values(tracks)) m.muted = muted;
  return muted;
}
export function pause() {
  music.pause();
  context?.suspend();
}
// A short, quiet bell. Notes climb while you keep collecting. `step` is the ring number.
const NOTES = [0, 2, 4, 7, 9, 12, 14, 16];
let lastChime = 0;
function chime(t, step) {
  if (t - lastChime < 0.05) return; // Never stack many rings on top of each other.
  lastChime = t;
  const bell = context.createOscillator(),
    gain = context.createGain();
  bell.type = 'sine';
  bell.frequency.value = 660 * 2 ** (NOTES[step % NOTES.length] / 12);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.035, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.22);
  bell.connect(gain).connect(filterFX);
  bell.start();
  bell.stop(t + 0.24);
}
export function sound(id, beat = 0) {
  if (muted || !context) return;
  const t = context.currentTime;
  if (id === 'ring') return chime(t, beat);
  if (['launch', 'explosion', 'impact', 'wave', 'defeat', 'slam', 'blast'].includes(id)) {
    const duration = { launch: 0.4, impact: 0.5, wave: 0.6, defeat: 1.9, slam: 0.9, blast: 2.2 }[id] || 0.88;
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
  if (samples[id]) {
    const sample = context.createBufferSource(),
      level = context.createGain();
    sample.buffer = samples[id];
    level.gain.value = { snap: 1.55, arc: 0.48, surge: 0.6 }[id];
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
  const on = p && !muted,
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
