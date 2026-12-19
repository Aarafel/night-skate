// Two walls of water that Shadow throws up on a flooded road.
// They spread out behind him in a V and grow with his speed.
import * as THREE from 'three';
import { mood } from './mood.js';

const POINTS = 48;
const LENGTH = 15; // Metres behind Shadow where the wall has fallen back down.

export function createSplash(scene) {
  const uniforms = { clock: { value: 0 }, water: { value: mood.ray }, fire: { value: new THREE.Color() }, heat: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
    vertexShader: `attribute float travelled; varying float up, age, along, depth;
    void main(){
      up = uv.x;              // 0 at the road, 1 at the top edge
      age = uv.y;             // 0 at his feet, 1 at the end
      along = travelled;      // position on the road, so the pattern stays in place
      vec4 eye = modelViewMatrix * vec4(position, 1.);
      depth = -eye.z;
      gl_Position = projectionMatrix * eye;
    }`,
    fragmentShader: `varying float up, age, along, depth; uniform float clock, heat; uniform vec3 water, fire;
    float random(vec2 p){ return fract(sin(dot(p, vec2(12.7, 78.2))) * 43758.5); }
    float smoothNoise(vec2 p){
      vec2 cell = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(random(cell), random(cell + vec2(1, 0)), f.x),
                 mix(random(cell + vec2(0, 1)), random(cell + 1.), f.x), f.y);
    }
    void main(){
      // Thin streaks that rise, with a torn top edge.
      float streak = smoothNoise(vec2(along * 2.6 + up * 3., up * 2.5 - clock * 3.)) * .6
                   + smoothNoise(vec2(along * 8. + up * 6., up * 9. - clock * 5.)) * .4;
      float top = .35 + .65 * smoothNoise(vec2(along * 1.9, 3.));
      float shape = 1. - smoothstep(top * .55, top, up);
      float foam = smoothstep(.5, .95, streak + .15 * (1. - up));
      vec3 color = water * (.28 + .5 * foam) + foam * foam * .35;
      color += fire * heat * exp(-age * 4.) * (.25 + .8 * foam);   // lit by the trail
      float alpha = shape * (.1 + .6 * foam) * (1. - smoothstep(.45, 1., age));
      gl_FragColor = vec4(color, alpha * smoothstep(1.2, 4.5, depth));
    }`,
  });
  const walls = [-1, 1].map((side) => {
    const geometry = new THREE.PlaneGeometry(1, 1, 1, POINTS - 1);
    geometry.setAttribute('travelled', new THREE.BufferAttribute(new Float32Array(POINTS * 2), 1));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    scene.add(mesh);
    return { side, mesh };
  });
  const path = [];
  let wasInAir = false, landing = 0, last = 0;

  return {
    clear: () => (path.length = 0),
    // depth: how deep the water is, 0 to 1. heat: speed level, 0 to 1.
    update(p, t, depth, heat, golden) {
      const inAir = p.y > 0.05;
      if (wasInAir && !inAir) landing = 1; // Landing throws up more water.
      wasInAir = inAir;
      landing *= Math.exp(-5 * Math.max(0, t - last));
      last = t;
      const height = inAir ? 0 : depth * (0.35 + 1.15 * heat + 0.9 * landing);
      path.unshift({ x: p.x, s: p.s, height });
      while (path.length > POINTS || p.s - path.at(-1).s > LENGTH) path.pop();
      uniforms.clock.value = t;
      uniforms.heat.value = heat;
      uniforms.fire.value.set(golden ? 0xffb030 : 0xff4a24);
      for (const { side, mesh } of walls) {
        mesh.visible = depth > 0.1 && path.length > 2;
        if (!mesh.visible) continue;
        const { position, uv, travelled } = mesh.geometry.attributes;
        path.forEach((q, j) => {
          const metres = p.s - q.s, age = metres / LENGTH;
          // The wall rises fast, then falls slowly like a thrown ball.
          const rise = q.height * Math.min(1, metres / 1.6) * Math.max(0, 1 - age * age);
          const x = q.x + side * (0.5 + 0.3 * metres);
          position.setXYZ(j * 2, x, 0.03, -q.s);
          position.setXYZ(j * 2 + 1, x + side * rise * 0.8, 0.03 + rise, -q.s + 0.3);
          for (const k of [0, 1]) {
            uv.setXY(j * 2 + k, k, age);
            travelled.setX(j * 2 + k, q.s % 1000);
          }
        });
        mesh.geometry.setDrawRange(0, 6 * (path.length - 1));
        position.needsUpdate = uv.needsUpdate = travelled.needsUpdate = true;
      }
    },
  };
}
