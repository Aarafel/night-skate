import * as THREE from 'three';
import { CONFIG } from './config.js';
import { waterDepth } from './course.js';
const height = () => 0; // The bridge is flat.

// A fixed particle pool keeps spray allocations independent of frame rate.
export function createWake(scene) {
  const count = CONFIG.water.spray;
  const drops = Array.from({ length: count }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    life: 0,
  }));
  const spray = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 5, 3),
    new THREE.MeshBasicMaterial({
      color: 0xc4edff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
    count,
  );
  spray.frustumCulled = false;
  spray.count = 0;
  scene.add(spray);
  const matrix = new THREE.Object3D();
  const foot = new THREE.Vector3();
  const lamp = new THREE.PointLight(0xff4218, 0, 4, 2);
  scene.add(lamp);
  let cursor = 0,
    last = -1,
    residue = 0;
  // Ribbons follow the recent world-space path of each boot and wrist.
  const tracks = Array.from({ length: 6 }, (_, index) => {
    const foam = index >= 4;
    const geometry = new THREE.PlaneGeometry(1, 1, 1, 63);
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        clock: { value: 0 },
        strength: { value: 0 },
        foam: { value: foam },
        gold: { value: false },
      },
      vertexShader: `varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      varying vec2 v; uniform float clock,strength; uniform bool foam,gold;
      void main(){
        float a=1.-v.y;
        float x=2.*v.x-1.;
        float t=a*29.-clock*13.;
        float wave=.21*sin(t)+.14*sin(2.7*t)+.075*sin(5.1*t);
        float d=abs(x-wave);
        float fade=strength*(1.-smoothstep(.1,1.,a));
        if(foam){
          float lace=.52+.26*sin(x*28.+t*2.+sin(t*5.)*6.)+.22*cos(4.*t-x*14.);
          gl_FragColor=vec4(.44,.78,.94,fade*lace*(1.-smoothstep(.02,.94,d))*.64);
        }else{
          float branch=abs(x+.39*sin(t*.45)+.14*cos(3.*t));
          float wire=exp(-d*37.)+.63*exp(-branch*48.);
          vec3 light=vec3(.96,.024,.005)*exp(-d*4.)+vec3(2.,.62,.16)*wire;
          if(gold) light=light.r*vec3(1.,.49,.065)+wire*vec3(.48,.96,.99);
          gl_FragColor=vec4(light,fade*(1.-smoothstep(.72,1.,abs(x))));
        }
      }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 3;
    scene.add(mesh);
    return { mesh, foam, points: [], side: index % 2 ? 1 : -1 };
  });

  function clear() {
    for (const track of tracks) {
      track.points.length = 0;
      track.mesh.visible = false;
    }
    for (const drop of drops) drop.life = 0;
    lamp.intensity = spray.count = residue = 0;
    last = -1;
  }
  function update(actor, p, t) {
    if (!actor.skates && last < 0) return;
    if (!actor.skates || t < last || t - last > 0.25) clear();
    if (!actor.skates) return;
    const dt = last < 0 ? 0 : t - last;
    last = t;
    const skating = p.grounded && p.moving && !p.charge;
    const wet = skating ? waterDepth() : 0;
    // Heat comes from the chaos level: no lightning when calm, long bolts at level 3.
    const intensity = skating ? p.heat : 0;
    lamp.position.set(p.x, p.y + 0.48, -p.s + 0.4);
    lamp.intensity = p.superTime ? 2.6 : intensity * 2.7;
    lamp.color.setHex(p.superTime ? 0xffbe38 : 0xff4218);
    tracks.forEach(({ mesh, points, foam, side }, i) => {
      const active = foam ? wet : intensity > 0;
      const life = foam ? 0.42 : 0.1 + 0.22 * p.heat;
      if (active && dt > 0) {
        const marker = i < 2 ? actor.heels[i] : i < 4 ? actor.hands[i - 2] : actor.root;
        marker.getWorldPosition(foot);
        if (foam) foot.x += side * 0.16;
        if (foam || i < 2) foot.y = height(-foot.z) + 0.09;
        points.unshift({ x: foot.x, y: foot.y, z: foot.z, t, angle: p.angle });
      }
      while (points.length && (points.length > 64 || t - points.at(-1).t > life)) points.pop();
      mesh.visible = points.length > 1;
      if (!mesh.visible) return;
      const { geometry, material } = mesh;
      material.uniforms.clock.value = t + i;
      material.uniforms.gold.value = !!p.superTime;
      material.uniforms.strength.value = foam ? wet : intensity * (i < 2 ? 1.4 : 0.87);
      const { position, uv } = geometry.attributes;
      points.forEach((q, j) => {
        const age = (t - q.t) / life;
        for (let k = 0; k < 2; k++) {
          const width = foam ? 0.19 + age * 1.9 : 0.22 + age * 0.38;
          const offset = side * age * (foam ? 7.2 : 1.05) + (k ? width : -width);
          const z = q.z - offset * Math.sin(q.angle);
          position.setXYZ(
            j * 2 + k,
            q.x + offset * Math.cos(q.angle),
            foam ? height(-z) + 0.045 : q.y + (i >= 2 ? offset * 0.38 : 0),
            z,
          );
          uv.setXY(j * 2 + k, k, 1 - age);
        }
      });
      geometry.setDrawRange(0, 6 * (points.length - 1));
      position.needsUpdate = uv.needsUpdate = true;
    });
    if (wet) {
      actor.heels[0].getWorldPosition(foot);
      const other = actor.heels[1];
      if (other.matrixWorld.elements[13] < foot.y) other.getWorldPosition(foot);
      residue += Math.min(1.45,p.speed/28)*wet*dt*count * (p.land > 0 ? 5.2 : 2.6);
      while (residue >= 1) {
        residue--;
        const d = drops[cursor++ % count];
        const side = cursor % 2 ? 1 : -1;
        d.p.set(foot.x, p.y + 0.07, foot.z);
        d.v
          .set(
            side * (3 + Math.random() * 13),
            0.9 + Math.random() * (4+p.speed*.1),
            -p.speed * 0.43 + Math.random() * 5,
          )
          .applyAxisAngle(THREE.Object3D.DEFAULT_UP, p.angle);
        d.life = 0.18 + Math.random() * 0.24;
      }
    }
    spray.count = 0;
    for (const d of drops) {
      if ((d.life -= dt) <= 0) continue;
      d.v.y -= 26 * dt;
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < height(-d.p.z)) continue;
      const size = Math.min(1, d.life * 9);
      matrix.position.copy(d.p);
      matrix.scale.set(0.011 * size, 0.008 * size, 0.035 * size);
      matrix.lookAt(d.p.x + d.v.x, d.p.y + d.v.y, d.p.z + d.v.z);
      matrix.updateMatrix();
      spray.setMatrixAt(spray.count++, matrix.matrix);
    }
    spray.instanceMatrix.needsUpdate = true;
  }
  return { clear, update };
}
