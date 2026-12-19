// Three ways to skate. The T key switches between them, also in the middle of a run.
// Every style file has the same three functions, so the game does not care which one is active.
import * as alpha from './skatingAlpha.js';
import * as omega from './skatingOmega.js';
import * as neon from './skatingNeon.js';

const STYLES = [
  { name: 'NEON 1.0', ...neon }, // feet first, with inverse kinematics
  { name: 'OMEGA 1.1', ...omega }, // quick push, long glide, S-shaped path
  { name: 'ALPHA', ...alpha }, // the first version of the game
];
let active = 0;
export const styleName = () => STYLES[active].name;
export function nextStyle(p) {
  active = (active + 1) % STYLES.length;
  p.edgeSide = p.hurryTo = 0; // forget the running steering push
  return styleName();
}
export const skate = (body) => STYLES[active].skate(body); // the pose of this moment
export const strideRate = (p, steer) => STYLES[active].strideRate(p, steer); // how fast he strides
export const lastPush = (p) => STYLES[active].lastPush(p); // for the sparks
