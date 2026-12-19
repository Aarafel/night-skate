// Ring patterns. Every run gets new random patterns. Each road segment (80 m)
// holds one pattern that fits its obstacle, so rings never lead into danger.
import { LANE, LANES, SEGMENT, GATE_GAP, clamp, laneOf, gateX, gateY, gateS, GATES } from './course.js';

export const PATTERN_BONUS = 5; // Extra rings for catching a whole pattern.
const smooth = (u) => u * u * (3 - 2 * u);

// Each pattern returns a list of [distance in the segment, x, height].
// `x` is the safe lane of this segment and `next` the safe lane of the next one.
const PATTERNS = {
  line: (x, next) => {
    const list = [];
    for (let d = 8; d < 76; d += 8) list.push([d, x + (next - x) * smooth(clamp((d - 46) / 28, 0, 1)), 1]);
    return list;
  },
  zigzag: (x, next) => [...Array(9)].map((_, i) => [8 + i * 7, (i < 6 ? x : next) + (i % 2 ? 1.5 : -1.5), 1]),
  // Follows the curve of a jump over the wall at 30 m.
  arc: (x) => [...Array(7)].map((_, i) => [18 + i * 4, x, 1 + 1.9 * (1 - ((i - 3) / 3) ** 2)]),
  // Needs two quick dashes: three rings left, three rings right.
  dash: (x, next) => [...Array(8)].map((_, i) => [10 + i * 4.5 + (i > 3 ? 14 : 0), i > 3 ? next : x, 1]),
  spiral: (x) => [...Array(12)].map((_, i) => [10 + i * 4, x + 1.5 * Math.sin(i * 0.9), 1.9 + 1.1 * Math.cos(i * 0.9)]),
  // Wide curves over the whole road.
  wave: (x, next, side) => [...Array(11)].map((_, i) => [6 + i * 7, side * LANE * Math.sin(i * 0.62), 1]),
  // Up the round wall of the tunnel and back down.
  corkscrew: (x, next, side) => [...Array(13)].map((_, i) => {
    const u = i / 12, top = side * 12.6;
    return [4 + i * 5.8, u < 0.6 ? x + (top - x) * smooth(u / 0.6) : top + (next - top) * smooth((u - 0.6) / 0.4), 1];
  }),
  // High rings after the drones: reach them by bouncing off the last one.
  sky: (x, next) => [[6, x, 1], [12, x, 1], [18, x, 1], ...[0, 1, 2, 3].map((i) => [54 + i * 5, LANES[2] + (next - LANES[2]) * (i / 3), 2.6 - 0.2 * i])],
};
// Which patterns fit which obstacle.
const FITS = {
  '': ['wave', 'zigzag', 'dash', 'spiral', 'line'],
  wall: ['arc'],
  drone: ['line', 'zigzag', 'spiral'],
  drones: ['sky', 'line'],
  block: ['line', 'spiral', 'zigzag'],
  mover: ['line', 'zigzag'],
  pad: ['line', 'dash'],
  laser: ['line'],
  capsule: ['corkscrew'],
  tunnel: ['corkscrew'],
};

// Add patterns until the list reaches 180 m ahead of the player.
export function extendRings(p) {
  if (p.sky) return extendSky(p);
  while (p.ringSegment * SEGMENT < p.s + 180) {
    const segment = p.ringSegment++,
      start = segment * SEGMENT;
    const here = p.objects.filter((o) => o.s >= start && o.s < start + SEGMENT);
    const kind = here.length > 1 && here[0].type === 'drone' ? 'drones' : here[0]?.type || (p.tunnel && start >= p.tunnel.start && start < p.tunnel.end - 60 ? 'tunnel' : '');
    const choices = FITS[kind].filter((name) => name !== p.lastPattern || FITS[kind].length === 1);
    const name = choices[Math.floor(Math.random() * choices.length)];
    p.lastPattern = name;
    const spots = PATTERNS[name](laneOf(segment), laneOf(segment + 1), kind === 'capsule' ? Math.sign(here[0].x) : Math.random() < 0.5 ? -1 : 1);
    const group = { size: spots.length, caught: 0 };
    spots.forEach(([d, x, y], i) => p.rings3d.push({ s: start + d, x, y, group, step: i, value: i === spots.length - 1 ? 5 : 1, taken: 0 }));
  }
}
// The last stage: a trail of rings through the air that leads from gate to gate.
// `ringSegment` counts single rings here, one every 10 metres.
function extendSky(p) {
  const each = 10, perGate = GATE_GAP / each, from = gateS(p, 0);
  while (from + p.ringSegment * each < p.s + 180) {
    const n = p.ringSegment++, step = n % perGate, gate = Math.floor(n / perGate);
    if (!step) p.skyGroup = { size: perGate - 1, caught: 0 };
    if (!step || (!p.free && gate >= GATES - 1)) continue; // the gate itself is here
    const u = smooth(step / perGate), turn = Math.sin((step / perGate) * Math.PI * 2);
    const x = gateX(gate) + (gateX(gate + 1) - gateX(gate)) * u + 1.2 * turn;
    const y = gateY(gate) + (gateY(gate + 1) - gateY(gate)) * u + 0.8 * Math.abs(turn);
    p.rings3d.push({ s: from + n * each, x, y: 1.1 + y, group: p.skyGroup, step, value: step === perGate - 1 ? 5 : 1, taken: 0 });
  }
}
// Start new patterns when a stage with other obstacles begins.
export function resetRings(p, from) {
  p.rings3d = p.rings3d.filter((r) => r.s < from);
  p.ringSegment = p.sky ? 0 : Math.ceil(from / SEGMENT);
}
