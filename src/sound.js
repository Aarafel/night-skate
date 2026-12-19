export const music = new Audio('./music.m4a');
music.volume = 0.28;
music.loop = true;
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
    for (const id of ['surge', 'ring', 'snap', 'arc'])
      fetch('./' + id + '.mp3')
        .then((r) => r.arrayBuffer())
        .then((b) => context.decodeAudioData(b))
        .then((b) => (samples[id] = b))
        .catch(console.warn);
  }
  context.resume();
  if (restart) music.currentTime = 18;
  music.play().catch(console.warn);
}
export function mute() {
  muted = !muted;
  music.muted = muted;
  return muted;
}
export function pause() {
  music.pause();
  context?.suspend();
}
export function sound(id, beat = 0) {
  if (muted || !context) return;
  const t = context.currentTime;
  if (id === 'launch' || id === 'explosion') {
    const duration = id === 'launch' ? 0.48 : 0.88;
    const src = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      gain = context.createGain();
    src.buffer = noise;
    filter.frequency.value = duration < 0.5 ? 2600 : 840;
    filter.frequency.exponentialRampToValueAtTime(95, t + duration);
    gain.gain.value = duration < 0.5 ? 0.48 : 2.6;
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
    level.gain.value = { ring: 0.115, snap: 1.55, arc: 0.48, surge: 0.6 }[id];
    sample.connect(level).connect(filterFX);
    sample.start();
    return;
  }
  const osc = context.createOscillator(),
    vol = context.createGain();
  const freq =
    {
      rush: 180,
      split: 660,
      barrage: 470,
      wave: 95,
      charge: 350,
      release: 875,
      perfect: 1045,
      control: 1250,
      gate: 840,
      win: 420,
      open: 640,
      alert: 304,
      hurt: 145,
      jump: 260,
      hit: [103, 215, 157, 268, 81][beat],
    }[id] || 330;
  osc.type = beat === 4 ? 'sine' : id === 'hurt' ? 'sawtooth' : 'triangle';
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(
    freq * (['win', 'open', 'gate', 'jump', 'perfect', 'charge'].includes(id) ? 2 : 0.36),
    t + 0.24,
  );
  vol.gain.setValueAtTime(id === 'hit' ? (beat === 4 ? 0.95 : 0.63) : 0.16, t);
  vol.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  osc.connect(vol).connect(filterFX);
  osc.start();
  osc.stop(t + 0.4);
}

let hum, humGain, filterFX, air, noise, engine, level, pan, echo;
export function ambience(p) {
  const t = p?.time || 0,
    active = p && !muted;
  const set = (param, v) => param.setTargetAtTime(v, context.currentTime, 0.065);
  set(humGain.gain, active && t >= p.superAt && t < 55 ? 0.048 + 0.014 * Math.sin(t * 9) : 0);
  set(air.gain, active ? p.speed * 0.002 : 0);
  set(level.gain, active && t > 2 && t < 18 ? 0.048 : 0);
  set(engine.frequency, 127 + 19 * Math.sin(t * 3) + 35 * Math.sin(t));
  set(pan.pan, t > 14 ? 0.75 : Math.sin(t * 1.4));
  set(echo.gain, active && p.s > 161 && p.s < 361 ? 0.22 : 0);
  const slow = p && (p.real < p.slowUntil || p.real - p.combo < 2.3);
  set(filterFX.frequency, slow ? 950 : 20000);
  music.volume =
    p && t > 39.5 && t < 40.48
      ? 0.05
      : p && p.real - p.combo > 1.76 && p.real - p.combo < 1.95
        ? 0
        : slow
          ? 0.075
          : 0.28 - 0.16 * Math.max(0, 1 - Math.abs(t - 18) / 1.2);
}
