// The Chaos energy behind Shadow.
// It remembers where his body was and draws soft ribbons through those points.
// Flat and upright ribbons cross each other, so together they look like a volume.
import * as THREE from 'three';

const POINTS = 56;
const RIBBONS = [
  { y: 0.15, width: 0.95, alpha: 0.42 },
  { y: 0.45, width: 0.85, alpha: 0.42 },
  { y: 0.8, width: 0.7, alpha: 0.34 },
  { y: 1.15, width: 0.5, alpha: 0.26 },
  { y: 0.75, width: 0.75, alpha: 0.3, upright: -0.22 },
  { y: 0.75, width: 0.75, alpha: 0.3, upright: 0.22 },
];

const vertexShader = `
varying float across, metres, depth;
void main(){
  across = uv.x * 2. - 1.;        // -1 and 1 are the two edges of the ribbon
  metres = uv.y;                  // distance behind Shadow
  vec4 eye = modelViewMatrix * vec4(position, 1.);
  depth = -eye.z;
  gl_Position = projectionMatrix * eye;
}`;

const fragmentShader = `
varying float across, metres, depth;
uniform float clock, heat, golden, seed, alpha, span;

float random(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.5); }
float smoothNoise(vec2 p){
  vec2 cell = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(random(cell), random(cell + vec2(1, 0)), f.x),
             mix(random(cell + vec2(0, 1)), random(cell + 1.), f.x), f.y);
}
// A zigzag between random points. It jumps to a new shape many times a second.
float zigzag(float s, float id){
  float frame = floor(clock * 20.) + id * 17.;
  return mix(random(vec2(floor(s), frame)), random(vec2(floor(s) + 1., frame)), fract(s)) - .5;
}
float lightning(float id, float spread){
  float path = zigzag(metres * 1.7 + id * 5., id) * spread * (.5 + .16 * metres);
  return exp(-abs(across - path) * 30.);
}

void main(){
  float age = metres / span;                    // 0 at his body, 1 at the end
  float side = abs(across);
  float hot = smoothstep(.35, 1., heat);        // only fast speed is white-hot

  // Flames: noise that streams backwards and breaks up towards the end.
  vec2 flow = vec2(across * 2.2 + seed, metres * .7 - clock * 11.);
  float noise = smoothNoise(flow) * .6 + smoothNoise(flow * 2.3) * .4;
  float body = (1. - smoothstep(.15, 1., side + .4 * (noise - .5)))
             * smoothstep(age * .75, age * .75 + .5, noise + .3);

  // Colour by distance: white, then pink, orange and dark red.
  float step = clamp(metres / 7. + (noise - .5) * .5, 0., 1.);
  vec3 fast = mix(vec3(1.7, 1.2, 1.1), vec3(1.6, .42, .46), smoothstep(.02, .24, step));
  fast = mix(fast, vec3(1.35, .34, .07), smoothstep(.24, .55, step));
  fast = mix(fast, vec3(.6, .05, .06), smoothstep(.55, 1., step));
  vec3 calm = mix(vec3(.75, .02, .01), vec3(1.5, .42, .08), noise * noise * 1.4);
  vec3 color = mix(calm, fast, hot);
  color = mix(color, vec3(.36, .3, 1.5), hot * .8 * smoothstep(.3, .85, side)); // violet edges
  vec3 gold = mix(vec3(1.7, 1.5, 1.), vec3(1.3, .6, .08), smoothstep(.05, .5, step));
  color = mix(color, gold, golden);

  float bolts = lightning(seed, 1.5) + .7 * lightning(seed + 1., 2.);
  vec3 boltColor = mix(vec3(1.9, .85, .6), vec3(1.3, 1.6, 1.9), golden);
  vec3 light = color * body + boltColor * bolts * (.35 + .65 * hot);

  float fade = smoothstep(0., .9, metres) * (1. - smoothstep(.4, 1., age));
  fade *= smoothstep(.8, 3.6, depth);           // do not fill the camera
  gl_FragColor = vec4(light, alpha * heat * fade);
}`;

export function createPlume(scene) {
  const shared = { clock: { value: 0 }, heat: { value: 0 }, golden: { value: 0 }, span: { value: 1 } };
  const ribbons = RIBBONS.map((ribbon, i) => {
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { ...shared, seed: { value: i * 3.7 }, alpha: { value: ribbon.alpha } },
      vertexShader, fragmentShader,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, POINTS - 1), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    scene.add(mesh);
    return { ...ribbon, mesh };
  });
  const path = [];

  return {
    clear: () => (path.length = 0),
    // heat: 0 calm to 1 full speed.
    update(p, t, heat, golden) {
      const span = 2.5 + 11 * heat; // Length of the trail in metres.
      path.unshift({ x: p.x, y: p.y, s: p.s });
      while (path.length > POINTS || p.s - path.at(-1).s > span) path.pop();
      shared.clock.value = t;
      shared.heat.value = heat;
      shared.golden.value = golden ? 1 : 0;
      shared.span.value = span;
      for (const { mesh, y, width, upright } of ribbons) {
        mesh.visible = heat > 0.02 && path.length > 2;
        if (!mesh.visible) continue;
        const { position, uv } = mesh.geometry.attributes;
        path.forEach((q, j) => {
          const metres = p.s - q.s,
            half = width * (0.4 + (0.8 * metres) / span);
          for (const k of [0, 1]) {
            const offset = k ? half : -half;
            const px = upright === undefined ? q.x + offset : q.x + upright;
            const py = upright === undefined ? q.y + y : q.y + Math.max(0.03, y + offset);
            position.setXYZ(j * 2 + k, px, py, -q.s + 0.25);
            uv.setXY(j * 2 + k, k, metres);
          }
        });
        mesh.geometry.setDrawRange(0, 6 * (path.length - 1));
        position.needsUpdate = uv.needsUpdate = true;
      }
    },
  };
}
