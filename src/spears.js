// Chaos Spear: jagged bolts of light that fly in a fan and then close in on the target.
import * as T from 'three';
import { onWall } from './tunnel.js';
import { SPEAR } from './rules.js';

// Two crossed planes per bolt, so it looks the same from every side.
// The shader cuts a torn lightning shape out of them.
function boltMaterial() {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { clock: { value: 0 }, tint: { value: new T.Color() } },
    vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 at; uniform float clock; uniform vec3 tint;
    float hash(float n){ return fract(sin(n * 91.7) * 4375.5); }
    float jag(float x){ float i = floor(x); return mix(hash(i), hash(i + 1.), fract(x)) - .5; }
    void main(){
      float along = at.x, tick = floor(clock * 24.);          // a new shape 24 times a second
      float middle = .5 + .16 * jag(along * 7. + tick * 3.) * smoothstep(1., .7, along);
      float across = abs(at.y - middle) * 2.;
      // Thick behind the head, thin at the tip and the tail, with torn edges.
      float width = smoothstep(0., .72, along) * smoothstep(1., .8, along) * (.42 + .5 * jag(along * 15. - tick * 5.));
      float core = smoothstep(width, width * .45, across);
      float glow = exp(-across * 4.5) * smoothstep(0., .5, along) * smoothstep(1., .85, along);
      gl_FragColor = vec4(mix(tint, vec3(1.7, 1.7, 1.4), core), core + .75 * glow);
    }`,
  });
}

export function createSpears(scene) {
  const plane = new T.PlaneGeometry(4.6, 1.5).rotateY(-Math.PI / 2); // long axis along z
  const bolts = Array.from({ length: 5 }, () => {
    const group = new T.Group(), material = boltMaterial();
    for (const turn of [0, Math.PI / 2]) {
      const m = new T.Mesh(plane, material);
      m.rotation.z = turn;
      m.renderOrder = 5;
      m.frustumCulled = false;
      group.add(m);
    }
    group.visible = false;
    scene.add(group);
    return { group, material };
  });
  const from = new T.Vector3(), goal = new T.Vector3(), next = new T.Vector3();
  // A curve from his hand to the target. `fan` (-2 to 2) is how far it swings out.
  const path = (u, fan, into) => {
    into.copy(from).lerp(goal, u * u * (1.6 - 0.6 * u));
    const out = Math.sin(Math.PI * Math.min(1, u)) ** 0.8;
    into.x += fan * 1.5 * out;
    into.y += (1.5 - 0.35 * Math.abs(fan)) * out * 0.8;
    return into;
  };
  return (p, t, chest) => {
    const a = p.spear;
    bolts.forEach(({ group, material }, i) => {
      const u = a ? (a.age - i * SPEAR.gap) / SPEAR.flight : -1;
      group.visible = !!a && i < a.count && u > 0 && u < 1;
      if (!group.visible) return;
      const drone = a.targets[i];
      if (drone) {
        const at = onWall(p, drone.x, 1.5, drone.s);
        goal.set(at.x, at.y, -drone.s);
      } else goal.copy(chest);
      const hand = onWall(p, p.x + 0.4, p.y + p.alt + 1.1);
      from.set(hand.x, hand.y, -p.s - 0.6);
      const fan = i - (a.count - 1) / 2;
      path(u, fan, group.position);
      group.lookAt(path(u + 0.06, fan, next));
      group.scale.setScalar(a.golden ? 1.15 : 0.95);
      material.uniforms.clock.value = t + i;
      material.uniforms.tint.value.setHex(a.golden ? 0xffa818 : 0xa4ff3c).multiplyScalar(1.4);
    });
  };
}
