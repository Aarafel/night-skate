// Third-person camera. It follows Shadow, pulls back with speed, rolls into
// turns, and frames the big moments: boss entrances, combos and the finish.
import * as T from 'three';
import { level, inCombo } from './rules.js';
const { smoothstep: smooth, lerp, clamp } = T.MathUtils;

export function createCamera() {
  const camera = new T.PerspectiveCamera(55, 16 / 9, 0.05, 240);
  const eye = new T.Vector3(), // where the camera is
    look = new T.Vector3(), // what it looks at
    point = new T.Vector3();
  let x = 0, pull = 5.8, fov = 55, roll = 0, shake = 0, high = 0, wantHigh = false, skipCloseUp = null;
  const orbit = { yaw: 0, pitch: 0, held: false };
  // Blend the camera towards a cinematic position. `k` is 0 (normal) to 1 (cinematic).
  const blendEye = (k, px, py, pz) => eye.lerp(point.set(px, py, pz), k);
  const blendLook = (k, px, py, pz) => look.lerp(point.set(px, py, pz), k);

  return {
    camera,
    orbit,
    toggle: () => (wantHigh = !wantHigh),
    shake: (amount) => (shake = Math.max(shake, amount)),
    reset() {
      orbit.yaw = orbit.pitch = x = roll = shake = 0;
      fov = 55;
    },
    update(p, t, dt, hit, target, mode, finish) {
      const z = -p.s,
        ease = (rate) => 1 - Math.exp(-rate * dt),
        doom = p.boss?.id === 'doom',
        speed = level(p) - 1;
      if (mode === 'menu') {
        camera.position.set(1.15 + 0.12 * Math.sin(t * 0.5), 1.3, 4.3);
        camera.lookAt(-1.25, 1.24, 0);
        camera.fov = 36;
        camera.updateProjectionMatrix();
        return;
      }
      // Stay a little behind the player sideways, so steering is visible.
      x += (p.x * 0.8 - x) * ease(7);
      pull += (5.7 + speed * 0.22 + (doom ? 0.8 : 0) - pull) * ease(3);
      fov += (55 + speed * 4 + (p.real - p.dash < 0.2 ? 4 : 0) - fov) * ease(3.5);
      high += (Number(wantHigh) - high) * ease(6);
      const stride = Math.cos((p.skate * Math.PI * 2) / 1.55);
      roll += (-0.055 * p.turn - 0.013 * stride - roll) * ease(6);
      shake *= Math.exp(-5 * dt);
      if (!orbit.held) {
        orbit.yaw *= Math.exp(-4 * dt);
        orbit.pitch *= Math.exp(-4 * dt);
      }
      const dist = pull + high * 3.2;
      eye.set(
        x + dist * Math.sin(orbit.yaw),
        2.75 + high * 3.4 + orbit.pitch + p.y * 0.4,
        z + dist * Math.cos(orbit.yaw),
      );
      look.set(lerp(x, p.x, 0.5) + p.turn * 0.35, (doom ? 2.5 : 1.5) + p.y * 0.4, z - 3);

      // Boss entrance: look past Shadow at the boss, low and from the side.
      if (p.boss && p.stageAge < 2.5) {
        const k = smooth(p.stageAge, 0, 0.5) * (1 - smooth(p.stageAge, 1.9, 2.5));
        blendEye(k, p.x + (doom ? 4.2 : 2.6), 0.9, z + (doom ? 5 : 3.9));
        blendLook(k, lerp(p.x, target.x, 0.6), doom ? 5 : 1.7, z - 9);
      }
      // Kicks swing to the side. Combos circle around the fight.
      if (hit) {
        const h = hit.time;
        const k = hit.combo
          ? smooth(h, 0.05, 0.25) * (1 - smooth(h, 2, 2.3))
          : 0.85 * smooth(h, 0.05, 0.22) * (1 - smooth(h, 0.52, 0.72));
        const angle = hit.combo ? 1.45 - 0.55 * smooth(h, 0.3, 1.5) + 0.3 * smooth(h, 1.5, 2) : 1.1;
        const r = (doom ? 7 : 4) + (hit.combo ? 2 * smooth(h, 1.9, 2.2) : 0);
        blendEye(k, target.x + p.side * r * Math.sin(angle), target.y + 0.5, target.z + r * Math.cos(angle));
        look.lerp(target, k);
      }
      // Homing attack: keep the boss in the picture.
      if (p.lunge && !hit) look.lerp(target, 0.45 * smooth(p.lunge, 0, 1));
      // Transformation: a quick look at Super Shadow's face.
      // Skipped when a kick is running, because he is then up at the boss.
      const since = p.real - p.superAt;
      if (hit) skipCloseUp = p.superAt;
      if (since < 1.1 && !finish && p.superAt !== skipCloseUp) {
        const k = smooth(since, 0, 0.15) * (1 - smooth(since, 0.7, 1.1));
        blendEye(k, p.x + (p.x > 0 ? -2.6 : 2.6), 1.25, z - 2.6);
        blendLook(k, p.x, 1.25, z);
      }
      if (p.outro) {
        const u = 2.6 - p.outro,
          k = smooth(u, 0, 0.5) * (1 - smooth(u, 2.1, 2.6));
        blendEye(k, p.x + 3.4, 1.4, z + 4.6);
        blendLook(k, target.x * 0.6, Math.max(1.4, target.y * 0.7), target.z);
      }
      if (finish > 0) {
        // Circle from behind to the side with the sunrise in the background.
        const angle = 0.95 * smooth(finish, 0, 4.5) - 0.2,
          k = smooth(finish, 0, 0.8);
        blendEye(k, p.x + 4.4 * Math.sin(angle), lerp(2.4, 0.8, smooth(finish, 0, 3)), z + 4.4 * Math.cos(angle));
        blendLook(k, p.x, 1.35, z);
      }
      eye.x = clamp(eye.x, -7.9, 7.9);
      eye.y = Math.max(0.35, eye.y);
      camera.position.copy(eye);
      camera.position.x += shake * Math.sin(t * 83) * 0.35;
      camera.position.y += shake * Math.sin(t * 97) * 0.25;
      camera.lookAt(look);
      if (!hit && !finish) camera.rotateZ(roll);
      camera.fov = inCombo(p) || finish ? 50 : fov;
      camera.updateProjectionMatrix();
    },
  };
}
