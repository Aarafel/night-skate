// The course: what the road looks like ahead of the player.
// The bridge is straight. Distance `s` grows as Shadow skates towards -Z.
import { randomSource } from './random.js';

export const ROAD = 8.5; // Furthest the player can steer from the centre line.
export const LANE = 5.6; // Width of one lane in metres.
export const LANES = [-LANE, 0, LANE];
export const SEGMENT = 80; // One segment holds one ring pattern and one obstacle.
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// How flooded the road is (0 dry, 1 deep). The stage mood changes it.
export const flood = { level: 0 };
export const waterDepth = () => flood.level;
export const onWater = () => flood.level > 0.12;

// Pick one lane for each road segment. Neighbouring segments always differ.
const random = randomSource(Math.floor(Math.random() * 1e9)); // A new road every time the page loads.
const laneOrder = [1];
for (let i = 1; i < 400; i++) laneOrder.push((laneOrder[i - 1] + 1 + Math.floor(random() * 2)) % 3);
export const laneOf = (segment) => LANES[laneOrder[((segment % 400) + 400) % 400]];

// Obstacles for each running stage, one entry per segment.
// laser: go through the gap. capsule: health, high on the tunnel wall.
// wall: jump. block: change lane. mover: a block that slides. drone: shoot, jump or dodge.
const RUNS = {
  run: ['', 'pad', 'block', 'wall', 'drone', 'blocks', 'drones', 'wall', 'mover', 'pad', 'drones', 'blocks', 'wall', 'drones'],
  flood: ['pad', 'mover', 'drones', 'wall', 'blocks', 'mover', 'pad', 'laser', '', 'drones', 'laser', 'capsule', 'mover', 'laser', 'blocks'],
};
// The second half of the flood stage is a round tunnel (see tunnel.js).
const TUNNEL_FROM = 7;
export const RADIUS = 7; // of the tunnel
export const AROUND = 2 * Math.PI * RADIUS; // Once around the wall: 44 metres.
// Sideways distance from b to a. In the tunnel the short way can lead over the ceiling.
export const sideways = (a, b) => a - b - AROUND * Math.round((a - b) / AROUND);
export function tunnelOf(stage, start) {
  return stage === 'flood' ? { start: start + TUNNEL_FROM * SEGMENT - 14, end: start + runLength(stage) } : null;
}
// `free` is the free run: the bridge is twice as long and there are no drones.
export function layout(stage, start, free = false) {
  const first = Math.ceil(start / SEGMENT);
  const list = [];
  for (let i = 0; i < runLength(stage, free) / SEGMENT; i++) {
    const kind = RUNS[stage][i % RUNS[stage].length];
    const segment = first + i,
      s = segment * SEGMENT + 30,
      safe = laneOf(segment),
      others = LANES.filter((x) => x !== safe);
    const add = (type, x, ds = 0) =>
      list.push({ type, x, home: x, s: s + ds, gone: 0, hit: false, id: list.length });
    if (kind === 'wall') add('wall', 0);
    if (kind === 'pad') add('pad', safe, -5);
    if (kind === 'block') add('block', others[i % 2]);
    if (kind === 'blocks') others.forEach((x) => add('block', x));
    // Inside the tunnel there are also crates high on the walls and on the ceiling.
    if (stage === 'flood' && i > TUNNEL_FROM && kind === 'blocks') [-14, 14, 22].forEach((x) => add('block', x));
    if (stage === 'flood' && i > TUNNEL_FROM && kind === 'drones') [-15, 15, 22].forEach((x, j) => add('drone', x, j * 9));
    if (kind === 'laser') add('laser', safe);
    if (kind === 'capsule') add('capsule', i % 2 ? 12.6 : -12.6, 20);
    if (kind === 'mover') add('mover', others[0]);
    if (kind === 'drone') add('drone', safe);
    if (kind === 'drones') LANES.forEach((x, j) => add('drone', x, j * 9));
  }
  return free ? list.filter((o) => o.type !== 'drone') : list;
}
export const runLength = (stage, free = false) => (RUNS[stage]?.length || 0) * SEGMENT * (free && stage === 'run' ? 2 : 1);

// The last stage: golden gates on the way to the sunrise.
export const GATE_GAP = 150;
export const gateX = (i) => [0, -4, 3.6, -3, 4, 0][i % 6];
export const gateY = (i) => [0, 1.4, 3.2, 0.6, 3.6, 1.6][i % 6]; // how high he has to fly
export const GATES = 6;
export const gateS = (p, i) => p.stageStart + SEGMENT + i * GATE_GAP;
