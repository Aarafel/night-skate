// Short-lived effects: sparks, flashes and rings that grow. Each one uses a fixed
// pool of objects, so nothing is created while the game is running.
import * as THREE from 'three';
export function createEffects(scene) {
  const COUNT = 360;
  const sparks = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ fog: false }),
    COUNT,
  );
  sparks.frustumCulled = false;
  scene.add(sparks);
  const bits = Array.from({ length: COUNT }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, total: 1, size: 0 }));
  const color = new THREE.Color(), o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  for (let i = 0; i < COUNT; i++) sparks.setColorAt(i, color.set(0xffffff));
  let next = 0;

  const waves = Array.from({ length: 5 }, () => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1, 64),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }),
    );
    m.visible = false;
    scene.add(m);
    return { m, life: 0, size: 1 };
  });
  let nextWave = 0;
  const flash = new THREE.PointLight(0xffffff, 0, 30, 1.5);
  scene.add(flash);

  return {
    // speed: the burst keeps moving forward with the player so it stays in view.
    burst(x, y, z, hex, count = 30, power = 7, size = 0.09, speed = 0) {
      for (let i = 0; i < count; i++) {
        const b = bits[next],
          a = Math.random() * Math.PI * 2,
          h = Math.random() * 2 - 1,
          r = Math.sqrt(1 - h * h);
        b.p.set(x, y, z);
        b.v.set(r * Math.cos(a), h + 0.35, r * Math.sin(a)).multiplyScalar(power * (0.35 + Math.random()));
        b.v.z -= speed;
        b.total = b.life = 0.35 + Math.random() * 0.45;
        b.size = size * (0.5 + Math.random());
        sparks.setColorAt(next, color.set(i % 4 ? hex : 0xfff6dc));
        next = (next + 1) % COUNT;
      }
      sparks.instanceColor.needsUpdate = true;
      flash.position.set(x, y + 0.5, z);
      flash.color.set(hex);
      flash.intensity = 25 * power;
    },
    ring(x, y, z, hex, size = 8, flat = true) {
      const w = waves[nextWave++ % waves.length];
      w.m.position.set(x, y, z);
      w.m.rotation.x = flat ? -Math.PI / 2 : 0;
      w.m.material.color.set(hex);
      w.size = size;
      w.life = 0.55;
    },
    update(dt, speed) {
      flash.intensity *= Math.exp(-9 * dt);
      flash.position.z -= speed * dt;
      bits.forEach((b, i) => {
        if (b.life > 0) {
          b.life -= dt;
          b.v.y -= 12 * dt;
          b.p.addScaledVector(b.v, dt);
          if (b.p.y < 0.03) (b.p.y = 0.03), (b.v.y *= -0.4);
        }
        const k = Math.max(0, b.life / b.total);
        o.position.copy(b.p);
        o.quaternion.setFromUnitVectors(up, dir.copy(b.v).normalize());
        o.scale.set(0.45, 2.4, 0.45).multiplyScalar(b.size * k);
        o.updateMatrix();
        sparks.setMatrixAt(i, o.matrix);
      });
      sparks.instanceMatrix.needsUpdate = true;
      for (const w of waves) {
        w.life -= dt;
        w.m.visible = w.life > 0;
        if (!w.m.visible) continue;
        const u = 1 - w.life / 0.55;
        w.m.position.z -= speed * dt;
        w.m.scale.setScalar(0.3 + w.size * Math.sqrt(u));
        w.m.material.opacity = 0.9 * (1 - u);
      }
    },
    clear() {
      for (const b of bits) b.life = 0;
      for (const w of waves) w.life = 0;
      flash.intensity = 0;
    },
  };
}
