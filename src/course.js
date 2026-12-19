// The showcase bridge is level. Distance increases along world -Z.
export const SECTION = 384,
  center = () => 0,
  height = () => 0,
  floorAt = () => 0,
  inLoop = () => false;
export const waterDepth = (s) => {
  const a = Math.max(0, Math.min(1, (s - 710) / 145, (1510 - s) / 160));
  return a * a * (3 - 2 * a);
};
export const onWater = (s) => waterDepth(s) > 0.12;
export const ringPath = (i) => (i < 7 ? 0 : Math.sin((i - 7) * 0.29) * 2.75);
export const ringZ = (i) => 17 + i * 10;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const gates = [
  { at: 56.35, x: -2.8 },
  { at: 57.6, x: 3 },
  { at: 58.82, x: -2.6 },
  { at: 60, x: 0 },
];
