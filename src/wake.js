// Water thrown up by the skates: flying drops and two lines of foam.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { waterDepth } from './course.js';

const FOAM_SECONDS = 0.42; // How long a piece of foam stays.
const FOAM_POINTS = 64;

export function createWake(scene) {
  // A fixed pool of drops. Old drops are used again, so no new memory is needed.
  const count = CONFIG.water.spray;
  const drops = Array.from({ length: count }, () => ({ position: new THREE.Vector3(), velocity: new THREE.Vector3(), life: 0 }));
  const spray = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 5, 3),
    new THREE.MeshBasicMaterial({ color: 0xc4edff, transparent: true, opacity: 0.62, depthWrite: false }),
    count,
  );
  spray.frustumCulled = false;
  spray.count = 0;
  scene.add(spray);

  // Foam: one ribbon on each side. It starts at his feet and gets wider behind him.
  const ribbons = [-1, 1].map((side) => {
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { clock: { value: 0 }, strength: { value: 0 } },
      vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 at; uniform float clock, strength;
      void main(){
        float age = 1. - at.y;                       // 0 at his feet, 1 at the end
        float across = 2. * at.x - 1.;               // -1 to 1 over the width
        float t = age * 29. - clock * 13.;
        float middle = .21 * sin(t) + .14 * sin(2.7 * t) + .075 * sin(5.1 * t);
        float lace = .52 + .26 * sin(across * 28. + t * 2. + sin(t * 5.) * 6.) + .22 * cos(4. * t - across * 14.);
        float shape = 1. - smoothstep(.02, .94, abs(across - middle));
        float fade = 1. - smoothstep(.1, 1., age);
        gl_FragColor = vec4(.44, .78, .94, strength * fade * lace * shape * .64);
      }`,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, FOAM_POINTS - 1), material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 3;
    scene.add(mesh);
    return { side, mesh, material, points: [] };
  });

  let next = 0, // the drop to use next
    last = -1, // time of the last frame
    waiting = 0; // part of a drop that did not fit in the last frame
  const foot = new THREE.Vector3(), other = new THREE.Vector3(), place = new THREE.Object3D();

  function clear() {
    for (const ribbon of ribbons) {
      ribbon.points.length = 0;
      ribbon.mesh.visible = false;
    }
    for (const drop of drops) drop.life = 0;
    spray.count = waiting = 0;
    last = -1;
  }

  function updateFoam({ side, mesh, material, points }, x, z, t, wet) {
    if (wet) points.unshift({ x: x + side * 0.16, z, t });
    while (points.length && (points.length > FOAM_POINTS || t - points.at(-1).t > FOAM_SECONDS)) points.pop();
    mesh.visible = points.length > 1;
    if (!mesh.visible) return;
    material.uniforms.clock.value = t;
    material.uniforms.strength.value = wet;
    const { position, uv } = mesh.geometry.attributes;
    points.forEach((point, i) => {
      const age = (t - point.t) / FOAM_SECONDS,
        centre = point.x + side * age * 7.2, // The foam moves away to the side.
        half = 0.19 + age * 1.9;
      position.setXYZ(i * 2, centre - half, 0.045, point.z);
      position.setXYZ(i * 2 + 1, centre + half, 0.045, point.z);
      uv.setXY(i * 2, 0, 1 - age);
      uv.setXY(i * 2 + 1, 1, 1 - age);
    });
    mesh.geometry.setDrawRange(0, 6 * (points.length - 1));
    position.needsUpdate = uv.needsUpdate = true;
  }
  // Throw new drops from the lower foot. More speed and deeper water give more drops.
  function throwDrops(actor, p, dt, wet) {
    actor.heels[0].getWorldPosition(foot);
    actor.heels[1].getWorldPosition(other);
    if (other.y < foot.y) foot.copy(other);
    waiting += Math.min(1.45, p.speed / 28) * wet * dt * count * 2.6;
    for (; waiting >= 1; waiting--) {
      const drop = drops[next++ % count],
        side = next % 2 ? 1 : -1;
      drop.position.set(foot.x, p.y + 0.07, foot.z);
      drop.velocity.set(side * (3 + Math.random() * 13), 0.9 + Math.random() * (4 + p.speed * 0.1), -p.speed * 0.43 + Math.random() * 5);
      drop.life = 0.18 + Math.random() * 0.24;
    }
  }
  function moveDrops(dt) {
    spray.count = 0;
    for (const drop of drops) {
      drop.life -= dt;
      if (drop.life <= 0) continue;
      drop.velocity.y -= 26 * dt; // gravity
      drop.position.addScaledVector(drop.velocity, dt);
      if (drop.position.y < 0) continue;
      // A drop is a thin line that points where it flies.
      place.position.copy(drop.position);
      place.scale.set(0.011, 0.009, 0.055).multiplyScalar(Math.min(1, drop.life * 9));
      place.lookAt(other.copy(drop.position).add(drop.velocity));
      place.updateMatrix();
      spray.setMatrixAt(spray.count++, place.matrix);
    }
    spray.instanceMatrix.needsUpdate = true;
  }

  return {
    clear,
    update(actor, p, t) {
      if (t < last || t - last > 0.25) clear(); // After a pause the old points are too far away.
      const dt = last < 0 ? 0 : t - last;
      last = t;
      const wet = p.grounded && p.moving ? waterDepth() : 0;
      if (dt > 0) for (const ribbon of ribbons) updateFoam(ribbon, p.x, -p.s, t, wet);
      if (wet) throwDrops(actor, p, dt, wet);
      moveDrops(dt);
    },
  };
}
