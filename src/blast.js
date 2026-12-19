// Chaos Blast: light streams into Shadow, a core of energy grows around him,
// then a dome of light explodes over the whole road.
import * as THREE from 'three';
import { BLAST_HIT } from './fightMoves.js';
const { smoothstep: smooth } = THREE.MathUtils;

const STREAKS = 70, SPIKES = 34;
export function createBlast(scene) {
  const uniforms = { clock: { value: 0 }, power: { value: 0 }, red: { value: 0 } };
  const shell = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms,
    vertexShader: `varying vec3 normalEye, toEye, local;
    void main(){
      vec4 eye = modelViewMatrix * vec4(position, 1.);
      normalEye = normalMatrix * normal;
      toEye = -eye.xyz;
      local = position;
      gl_Position = projectionMatrix * eye;
    }`,
    fragmentShader: `varying vec3 normalEye, toEye, local; uniform float clock, power, red;
    float hash(vec3 p){ return fract(sin(dot(p, vec3(41.3, 289.1, 73.7))) * 4375.5); }
    float noise(vec3 p){
      vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      vec2 o = vec2(0., 1.);
      return mix(mix(mix(hash(i), hash(i + o.yxx), f.x), mix(hash(i + o.xyx), hash(i + o.yyx), f.x), f.y),
                 mix(mix(hash(i + o.xxy), hash(i + o.yxy), f.x), mix(hash(i + o.xyy), hash(i + o.yyy), f.x), f.y), f.z);
    }
    void main(){
      float edge = pow(1. - abs(dot(normalize(normalEye), normalize(toEye))), 2.2);
      // Lightning: thin lines where two noise fields are equal.
      vec3 p = local * 9.;
      float veins = 1. - smoothstep(0., .05, abs(noise(p + clock * 3.) - noise(p.zxy * 1.7 - clock * 2.)));
      vec3 color = vec3(1.6, .9, .3) * edge + vec3(1.6, 1.4, 1.1) * veins * (.25 + edge) * power * 1.5 + vec3(1.2, .4, .08) * .12;
      color = mix(color * vec3(.75, 1.15, .75), color.rrr * vec3(1.5, .16, .1), red);
      gl_FragColor = vec4(color, power);
    }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 32), shell);
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), shell.clone());
  core.material.uniforms = { clock: uniforms.clock, power: { value: 0 }, red: { value: 1 } };
  const streaks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.025, 0.025, 1),
    new THREE.MeshBasicMaterial({ color: 0xff3a24, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    STREAKS,
  );
  // A wave of light that runs over the road.
  const wave = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1, 72).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xc8ff70, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  // Jagged spikes of energy that shoot out of him.
  const spikes = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.5, 1, 4, 1, true).translate(0, 0.5, 0),
    new THREE.MeshBasicMaterial({ color: 0xc4f070, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    SPIKES,
  );
  const up = new THREE.Vector3(0, 1, 0);
  const all = [dome, core, streaks, wave, spikes];
  for (const m of all) {
    m.frustumCulled = false;
    m.renderOrder = 4;
    m.visible = false;
    scene.add(m);
  }
  const o = new THREE.Object3D(), from = new THREE.Vector3();
  const seeds = Array.from({ length: STREAKS }, () => ({ dir: new THREE.Vector3().randomDirection(), start: Math.random(), far: 4 + Math.random() * 5 }));

  return (centre, time, t) => {
    const gathering = time >= 0 && time < BLAST_HIT,
      after = time - BLAST_HIT,
      exploding = after >= 0 && after < 0.85;
    core.visible = streaks.visible = gathering;
    dome.visible = wave.visible = spikes.visible = exploding;
    uniforms.clock.value = t % 50;
    if (gathering) {
      const k = smooth(time, 0.05, BLAST_HIT);
      core.position.copy(centre);
      core.scale.setScalar(0.5 + 0.9 * k + 0.05 * Math.sin(t * 60));
      core.material.uniforms.power.value = 0.15 + 0.55 * k;
      seeds.forEach(({ dir, start, far }, i) => {
        // Each streak flies inwards again and again, faster towards the end.
        const u = (start + time * (1.2 + 1.6 * k)) % 1;
        from.copy(dir).multiplyScalar(0.6 + far * (1 - u) ** 2);
        o.position.copy(centre).add(from);
        o.lookAt(centre);
        o.scale.set(1, 1, (0.3 + 1.3 * u) * k);
        o.updateMatrix();
        streaks.setMatrixAt(i, o.matrix);
      });
      streaks.instanceMatrix.needsUpdate = true;
    }
    if (exploding) {
      const u = after / 0.85,
        radius = 2 + 32 * (1 - (1 - u) ** 3);
      dome.position.copy(centre).y = 0.5;
      dome.scale.setScalar(radius);
      uniforms.power.value = 0.38 * (1 - u) ** 1.8;
      wave.position.set(centre.x, 0.15, centre.z);
      wave.scale.setScalar(radius * 1.25);
      wave.material.opacity = 0.8 * (1 - u);
      for (let i = 0; i < SPIKES; i++) {
        const { dir, start, far } = seeds[i];
        const grow = Math.min(1, u * (4 + 3 * start)), thin = (1 - u) ** 1.3;
        o.position.copy(centre).addScaledVector(dir, 0.4 + 7 * u * start);
        o.quaternion.setFromUnitVectors(up, dir);
        o.scale.set(0.9 * thin, (3 + far * 1.5) * grow * (0.75 + 0.5 * Math.random()), 0.9 * thin);
        o.updateMatrix();
        spikes.setMatrixAt(i, o.matrix);
      }
      spikes.instanceMatrix.needsUpdate = true;
      spikes.material.opacity = 0.85 * (1 - u);
    }
  };
}
