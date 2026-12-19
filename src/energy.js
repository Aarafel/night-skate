// Lightning that crawls over Shadow. Every arc runs along a chain of his own
// bones, so it stays on his skin while he moves.
import * as THREE from 'three';

const ARCS = 8;
const JOINTS = 8; // Points in one lightning arc.
// How far the skin is from each bone, in metres.
const CHAINS = [
  [['Hand_L', 0.1], ['ForeArm_L', 0.08], ['UpperArm_L', 0.1], ['Spine', 0.22]],
  [['Hand_R', 0.1], ['ForeArm_R', 0.08], ['UpperArm_R', 0.1], ['Spine', 0.22]],
  [['Spine', 0.2], ['Thigh_L', 0.12], ['Calf_L', 0.08], ['Foot_L', 0.12]],
  [['Spine', 0.2], ['Thigh_R', 0.12], ['Calf_R', 0.08], ['Foot_R', 0.12]],
  [['Head', 0.34], ['Needle_U_C', 0.14], ['Needle1_U_C', 0.1]],
  [['Head', 0.34], ['Needle_U_L', 0.14], ['Needle1_U_L', 0.1]],
  [['Head', 0.34], ['Needle_U_R', 0.14], ['Needle1_U_R', 0.1]],
  [['Needle1_B_L', 0.1], ['Needle_B_L', 0.14], ['Spine', 0.22], ['Needle_B_R', 0.14], ['Needle1_B_R', 0.1]],
];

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
      float length2 = dot(along, along); // Arcs that are switched off have no length.
      eye.xy += normalize(vec2(-direction.y, direction.x) + .0001) * edge * (length2 > 0. ? .022 : 0.);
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
  const { mesh, uniforms, position, along } = makeArcs();
  scene.add(mesh);
  const arcs = Array.from({ length: ARCS }, () => ({ chain: CHAINS[0], jitter: Array.from({ length: JOINTS }, () => new THREE.Vector3()) }));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), point = new THREE.Vector3(), before = new THREE.Vector3();
  let nextChange = 0;

  return (actor, t, heat, golden) => {
    mesh.visible = heat > 0.35;
    if (!mesh.visible) return;
    const strength = THREE.MathUtils.smoothstep(heat, 0.35, 1);
    // New zigzags about 16 times a second, at new places on the body.
    if (t > nextChange || t < nextChange - 1) {
      nextChange = t + 0.06;
      arcs.forEach((arc, i) => {
        arc.on = i < 2 + 6 * strength;
        arc.chain = CHAINS[Math.floor(Math.random() * CHAINS.length)];
        arc.start = Math.random() * 0.4;
        for (const j of arc.jitter) j.randomDirection();
      });
    }
    arcs.forEach((arc, n) => {
      for (let j = 0; j < JOINTS; j++) {
        // Walk along the chain of bones and step out to the skin.
        const u = Math.min(0.999, arc.start + (0.6 * j) / (JOINTS - 1)) * (arc.chain.length - 1),
          i = Math.floor(u), [boneA, skinA] = arc.chain[i], [boneB, skinB] = arc.chain[i + 1];
        actor.bone(boneA).getWorldPosition(a);
        actor.bone(boneB).getWorldPosition(b);
        before.copy(point);
        point.lerpVectors(a, b, u - i).addScaledVector(arc.jitter[j], arc.on ? skinA + (skinB - skinA) * (u - i) : 0);
        if (!j) before.copy(point).y -= 0.1;
        for (const k of [0, 1]) {
          const v = (n * JOINTS + j) * 2 + k;
          position.setXYZ(v, point.x, point.y, point.z);
          along.setXYZ(v, arc.on ? point.x - before.x : 0, arc.on ? point.y - before.y : 0, arc.on ? point.z - before.z : 0);
        }
      }
    });
    position.needsUpdate = along.needsUpdate = true;
    uniforms.heat.value = 0.35 + 0.55 * strength;
    uniforms.tint.value.set(golden ? 0x6fd0ff : 0xff5a3a);
  };
}
