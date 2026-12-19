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
  // Impact flash: a small white star that is gone after a tenth of a second.
  const stars = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { age: { value: 0 }, turn: { value: 0 } },
        vertexShader: `varying vec2 at;
        void main(){
          at = uv * 2. - 1.;
          vec4 eye = modelViewMatrix * vec4(0., 0., 0., 1.);
          eye.xy += position.xy * length(modelMatrix[0].xyz);
          gl_Position = projectionMatrix * eye;
        }`,
        fragmentShader: `varying vec2 at; uniform float age, turn;
        void main(){
          float r = length(at), a = atan(at.y, at.x) + turn;
          float spikes = pow(abs(cos(a * 2.)), 24.) + .6 * pow(abs(cos(a * 3.5 + 1.)), 40.);
          float star = exp(-r * 9.) * 2. + spikes * exp(-r * 4.5);
          gl_FragColor = vec4(vec3(1.5, 1.15, .85) * star * (1. - smoothstep(.7, 1., r)), 1. - age);
        }`,
      }),
    );
    m.visible = false;
    m.renderOrder = 6;
    scene.add(m);
    return { m, life: 0, size: 1 };
  });
  let nextStar = 0;
  // Slash: a bright curved stroke that follows the kick.
  const arcs = Array.from({ length: 3 }, () => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 1, 48, 1, 0, Math.PI * 1.25),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { age: { value: 0 }, tint: { value: new THREE.Color() } },
        vertexShader: `varying vec2 at; void main(){ at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `varying vec2 at; uniform float age; uniform vec3 tint;
        void main(){
          float turn = mod(atan(at.y, at.x) + 6.2832, 6.2832) / 3.927, r = (length(at) - .72) / .28;
          float head = age * 1.9;                                  // the stroke runs along the curve
          float stroke = smoothstep(head - .9, head, turn) * step(turn, head) * sin(3.1416 * clamp(turn, 0., 1.));
          float blade = smoothstep(0., .9, r) * (1. - smoothstep(.93, 1., r));
          gl_FragColor = vec4(mix(tint, vec3(1.6), blade * blade), stroke * blade * 1.3);
        }`,
      }),
    );
    m.visible = false;
    m.renderOrder = 6;
    scene.add(m);
    return { m, life: 0 };
  });
  let nextArc = 0;
  // Broken pieces of crates and drones. They tumble, bounce and stay on the road for a moment.
  const PIECES = 48;
  const rubble = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.3 }), PIECES);
  rubble.frustumCulled = false;
  rubble.castShadow = true;
  scene.add(rubble);
  const pieces = Array.from({ length: PIECES }, (_, i) => {
    rubble.setColorAt(i, color.set(0xffffff));
    return { p: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Vector3(), size: new THREE.Vector3(), life: 0, turn: 0 };
  });
  let nextPiece = 0;
  // Glowing cracks in the road where the boss was slammed down.
  const cracks = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { age: { value: 1 } },
      vertexShader: 'varying vec2 at; void main(){ at = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 at; uniform float age;
      float hash(float n){ return fract(sin(n * 91.7) * 4375.5); }
      void main(){
        float r = length(at), a = (atan(at.y, at.x) / 6.2832 + .5) * 11., ray = floor(a);
        // Eleven rays. Each one bends at random and ends at a random distance.
        float bend = .5 + .3 * (hash(ray + floor(r * 7.) * 13.) - .5) + .25 * (hash(ray * 3.) - .5);
        float line = smoothstep(.045 / (r + .12), 0., abs(fract(a) - bend)) * step(r, .45 + .5 * hash(ray * 7.));
        float ring = smoothstep(.03, 0., abs(r - .3 - .03 * sin(a * 9.))) * .6;
        float k = max(line, ring) * smoothstep(1., .5, r);
        vec3 hot = mix(vec3(1.8, .7, .2), vec3(.02, .01, .02), smoothstep(0., .6, age));
        gl_FragColor = vec4(hot, k * (1. - smoothstep(.7, 1., age)));
      }`,
    }),
  );
  cracks.visible = false;
  cracks.renderOrder = 2;
  scene.add(cracks);
  const flash = new THREE.PointLight(0xffffff, 0, 30, 1.5);
  scene.add(flash);

  return {
    // speed: the burst keeps moving forward with the player so it stays in view.
    burst(x, y, z, hex, count = 30, power = 7, size = 0.09, speed = 0, glow = true) {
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
      if (!glow) return;
      flash.position.set(x, y + 0.5, z);
      flash.color.set(hex);
      flash.intensity = 25 * power;
    },
    debris(x, y, z, count, hex, speed) {
      for (let i = 0; i < count; i++) {
        const b = pieces[nextPiece];
        b.p.set(x + (Math.random() - 0.5) * 2.6, y + (Math.random() - 0.5) * 1.6, z);
        b.v.set((Math.random() - 0.5) * 15, 3 + Math.random() * 9, -speed * (0.75 + 0.7 * Math.random()));
        b.spin.randomDirection();
        b.size.set(0.2 + Math.random() * 0.9, 0.1 + Math.random() * 0.4, 0.2 + Math.random() * 0.6);
        b.life = 1.5;
        rubble.setColorAt(nextPiece, color.set(hex).multiplyScalar(0.6 + 0.8 * Math.random()));
        nextPiece = (nextPiece + 1) % PIECES;
      }
      rubble.instanceColor.needsUpdate = true;
    },
    crack(x, z) {
      cracks.position.set(x, 0.06, z);
      cracks.material.uniforms.age.value = 0;
    },
    ring(x, y, z, hex, size = 8, flat = true) {
      const w = waves[nextWave++ % waves.length];
      w.m.position.set(x, y, z);
      w.m.rotation.x = flat ? -Math.PI / 2 : 0;
      w.m.material.color.set(hex);
      w.size = size;
      w.life = 0.55;
    },
    slash(x, y, z, size, hex, camera) {
      const s = arcs[nextArc++ % arcs.length];
      s.m.position.set(x, y, z);
      s.m.quaternion.copy(camera.quaternion); // Face the camera, with a random tilt.
      s.m.rotateX(Math.random() - 0.5);
      s.m.rotateZ(Math.random() * 6);
      s.m.scale.setScalar(size);
      s.m.material.uniforms.tint.value.set(hex);
      s.life = 0.2;
    },
    flash(x, y, z, size = 2) {
      const s = stars[nextStar++ % stars.length];
      s.m.position.set(x, y, z);
      s.m.material.uniforms.turn.value = Math.random() * 6;
      s.size = size;
      s.life = 0.13;
    },
    update(dt, speed) {
      pieces.forEach((b, i) => {
        if (b.life > 0) {
          b.life -= dt;
          b.turn += dt * 11;
          b.v.y -= 22 * dt;
          b.p.addScaledVector(b.v, dt);
          if (b.p.y < 0.15) (b.p.y = 0.15), (b.v.y *= -0.35), b.v.multiplyScalar(0.8);
        }
        o.position.copy(b.p);
        o.quaternion.setFromAxisAngle(b.spin, b.turn);
        o.scale.copy(b.size).multiplyScalar(Math.max(0, Math.min(1, b.life * 3)));
        o.updateMatrix();
        rubble.setMatrixAt(i, o.matrix);
      });
      rubble.instanceMatrix.needsUpdate = true;
      const age = cracks.material.uniforms.age;
      age.value = Math.min(1, age.value + dt / 1.6);
      cracks.visible = age.value < 1;
      for (const s of arcs) {
        s.life -= dt;
        s.m.visible = s.life > 0;
        s.m.material.uniforms.age.value = 1 - s.life / 0.2;
      }
      for (const s of stars) {
        s.life -= dt;
        s.m.visible = s.life > 0;
        const u = 1 - s.life / 0.13;
        s.m.material.uniforms.age.value = u * u;
        s.m.scale.setScalar(s.size * (0.6 + 0.4 * u));
      }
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
      for (const b of [...bits, ...pieces]) b.life = 0;
      for (const w of waves) w.life = 0;
      flash.intensity = 0;
    },
  };
}
