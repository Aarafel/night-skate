// Chaos energy on Shadow's body: lightning that crawls over him, and a burning
// edge behind him that makes him a dark shape against the light.
import * as THREE from 'three';

const ARCS = 9;
const JOINTS = 7; // Points in one lightning arc.

function makeCorona() {
  const uniforms = { clock: { value: 0 }, heat: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms,
    // Always face the camera and sit a little behind the body.
    vertexShader: `varying vec2 at;
    void main(){
      at = uv * 2. - 1.;
      vec4 eye = modelViewMatrix * vec4(0., 0., 0., 1.);
      eye.xy += position.xy;
      eye.z -= .4;
      gl_Position = projectionMatrix * eye;
    }`,
    fragmentShader: `varying vec2 at; uniform float clock, heat;
    void main(){
      float r = length(at * vec2(1.25, 1.)), angle = atan(at.y, at.x);
      float flame = .045 * sin(angle * 5. + clock * 13.) + .02 * sin(angle * 11. - clock * 21.);
      float edge = exp(-9. * abs(r - .42 - flame)) * smoothstep(.12, .4, r);
      vec3 color = mix(vec3(1.5, .55, .4), vec3(.4, .3, 1.5), smoothstep(.4, .72, r));
      gl_FragColor = vec4(color * edge * (1. - smoothstep(.7, 1., r)), .55 * heat);
    }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), material);
  mesh.renderOrder = 1;
  return { mesh, uniforms };
}

function makeArcs() {
  const count = ARCS * JOINTS * 2;
  const geometry = new THREE.BufferGeometry();
  const attribute = (name, size) => {
    const a = new THREE.BufferAttribute(new Float32Array(count * size), size);
    geometry.setAttribute(name, a);
    return a;
  };
  const position = attribute('position', 3), along = attribute('along', 3), edge = attribute('edge', 1);
  const index = [];
  for (let a = 0; a < ARCS; a++)
    for (let j = 0; j < JOINTS; j++) {
      const i = (a * JOINTS + j) * 2;
      edge.setX(i, -1), edge.setX(i + 1, 1);
      if (j < JOINTS - 1) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
  geometry.setIndex(index);
  const uniforms = { heat: { value: 0 }, tint: { value: new THREE.Color() } };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms,
    // Give the line a width on screen, so it always faces the camera.
    vertexShader: `attribute vec3 along; attribute float edge; varying float side;
    void main(){
      side = edge;
      vec4 eye = modelViewMatrix * vec4(position, 1.);
      vec2 direction = (modelViewMatrix * vec4(along, 0.)).xy;
      eye.xy += normalize(vec2(-direction.y, direction.x) + .0001) * edge * .035;
      gl_Position = projectionMatrix * eye;
    }`,
    fragmentShader: `varying float side; uniform float heat; uniform vec3 tint;
    void main(){
      float core = 1. - smoothstep(0., .45, abs(side));
      gl_FragColor = vec4(tint * (1. - abs(side)) + vec3(1.2) * core, heat);
    }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, uniforms, position, along };
}

export function createBodyEnergy(scene) {
  const corona = makeCorona(), arcs = makeArcs();
  scene.add(corona.mesh, arcs.mesh);
  const point = new THREE.Vector3(), before = new THREE.Vector3(), centre = new THREE.Vector3();
  let nextChange = 0;

  // Each arc starts somewhere on an egg shape around him and wanders over it.
  function newArcs(active) {
    for (let a = 0; a < ARCS; a++) {
      let angle = Math.random() * Math.PI * 2, height = 0.25 + Math.random() * 1.35;
      const turn = (Math.random() - 0.5) * 0.7, climb = (Math.random() - 0.5) * 0.3;
      for (let j = 0; j < JOINTS; j++) {
        before.copy(point);
        const radius = a < active ? 0.46 + 0.12 * Math.random() : 0;
        point.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius * 0.8);
        if (!j) before.copy(point).y -= 0.1;
        for (const k of [0, 1]) {
          const i = (a * JOINTS + j) * 2 + k;
          arcs.position.setXYZ(i, point.x, point.y, point.z);
          arcs.along.setXYZ(i, point.x - before.x, point.y - before.y, point.z - before.z);
        }
        angle += turn + (Math.random() - 0.5) * 0.5;
        height = Math.max(0.05, height + climb + (Math.random() - 0.5) * 0.22);
      }
    }
    arcs.position.needsUpdate = arcs.along.needsUpdate = true;
  }

  return (actor, t, heat, golden) => {
    const on = heat > 0.3;
    arcs.mesh.visible = on;
    corona.mesh.visible = on && !golden; // Super Shadow has his own aura.
    if (!on) return;
    const strength = THREE.MathUtils.smoothstep(heat, 0.3, 1);
    if (t > nextChange || t < nextChange - 1) {
      newArcs(2 + Math.round(7 * strength));
      nextChange = t + 0.06;
    }
    // Follow the chest, because he leans away from the point where he stands.
    actor.chest.getWorldPosition(centre);
    centre.y = actor.root.position.y;
    arcs.mesh.position.copy(centre);
    arcs.uniforms.heat.value = 0.4 + 0.6 * strength;
    arcs.uniforms.tint.value.set(golden ? 0x6fd0ff : 0xff5a3a);
    corona.mesh.position.copy(centre).y += 0.95;
    corona.uniforms.clock.value = t;
    corona.uniforms.heat.value = strength;
  };
}
