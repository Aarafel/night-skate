// Third-person camera. It follows Shadow, pulls back with speed, rolls into
// turns, and frames the big moments: boss entrances, combos and the finish.
import * as T from 'three';
import { level, inBlast, isSuper, stageId } from './rules.js';
import { onWall, roundness } from './tunnel.js';
import { AROUND, RADIUS } from './course.js';
import { cameraShot, BLAST_HIT, BLAST_TIME } from './fightMoves.js';
const { smoothstep: smooth, lerp, clamp } = T.MathUtils;

export function createCamera() {
  const camera = new T.PerspectiveCamera(55, 16 / 9, 0.05, 240);
  const eye = new T.Vector3(), // where the camera is
    look = new T.Vector3(), // what it looks at
    point = new T.Vector3();
  let lastX = 0, x = 0, pull = 7, fov = 55, roll = 0, lean = 0, shake = 0, high = 0, close = 0, beside = 0, viewpoint = 0, skipCloseUp = null;
  const orbit = { yaw: 0, pitch: 0, held: false };
  // Blend the camera towards a cinematic position. `k` is 0 (normal) to 1 (cinematic).
  const blendEye = (k, px, py, pz) => eye.lerp(point.set(px, py, pz), k);
  const blendLook = (k, px, py, pz) => look.lerp(point.set(px, py, pz), k);

  return {
    camera,
    orbit,
    // The C key goes round three views: normal, high and close.
    next() {
      viewpoint = (viewpoint + 1) % 3;
      return ['NORMAL', 'HIGH', 'CLOSE'][viewpoint];
    },
    shake: (amount) => (shake = Math.max(shake, amount)),
    reset() {
      orbit.yaw = orbit.pitch = x = roll = shake = 0;
      fov = 55;
    },
    update(p, t, dt, hit, boss, mode, finish, head) {
      const target = boss.chest;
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
      // In the tunnel it follows completely, also when he crosses the ceiling
      // and his position jumps from one end of the unrolled wall to the other.
      const round = roundness(p, p.s);
      if (Math.abs(p.x - lastX) > AROUND / 2) {
        const jump = Math.sign(p.x - lastX) * AROUND;
        x += jump;
        lean += jump / RADIUS;
      }
      lastX = p.x;
      x += (p.x * lerp(0.82, 1, round) - x) * ease(8 + 4 * round);
      // Flying: the camera hangs back during a boost and tips into the turns.
      const golden = isSuper(p), rush = Math.max(0, 1 - (p.real - p.boost) / 0.9);
      const height = p.y * 0.4 + p.alt * 0.8;
      pull += (6.9 + speed * 0.2 + (doom ? 0.8 : 0) - pull) * ease(3);
      fov += (52 + speed * 3 + (p.real - p.boost < 0.5 ? 20 : 0) - (golden ? 0.5 * p.climb : 0) + (p.real - p.dash < 0.2 ? 3 : 0) - fov) * ease(3.5);
      high += (Number(viewpoint === 1) - high) * ease(6);
      close += (Number(viewpoint === 2) - close) * ease(6);
      const stride = golden ? 0 : Math.cos((p.skate * Math.PI * 2) / 1.55);
      roll += (-(golden ? 0.15 : 0.055) * p.turn - 0.013 * stride - roll) * ease(6);
      shake *= Math.exp(-5 * dt);
      if (!orbit.held) {
        orbit.yaw *= Math.exp(-4 * dt);
        orbit.pitch *= Math.exp(-4 * dt);
      }
      const dist = pull + 1.3 * rush + high * 1.6 - close * 2.7;
      eye.set(
        x + dist * Math.sin(orbit.yaw),
        3.15 + high * 1.5 - close * 1.15 + orbit.pitch + height,
        z + dist * Math.cos(orbit.yaw),
      );
      look.set(lerp(x, p.x, 0.5) + p.turn * 0.35, (doom ? 2.5 : 1.45) + height + (golden ? 0.06 * p.climb : 0), z - 3);

      // Boss entrance: look past Shadow at the boss, low and from the side.
      if (p.boss && p.stageAge < 2.5) {
        const k = smooth(p.stageAge, 0, 0.5) * (1 - smooth(p.stageAge, 1.9, 2.5));
        blendEye(k, p.x + (doom ? 4.2 : 2.6), 0.9, z + (doom ? 5 : 3.9));
        blendLook(k, lerp(p.x, target.x, 0.6), doom ? 5 : 1.7, z - 9);
      }
      // Fight moves: every hit has its own shot. The picture cuts between them.
      let zoom = fov + 8 * close; // A wider lens, so the road ahead stays visible.
      if (hit) {
        const k = smooth(hit.time, 0.04, 0.14) * (1 - smooth(hit.time, hit.end - 0.22, hit.end));
        const shot = cameraShot(hit, p.side, doom);
        const [ex, ey, ez] = shot.eye, [lx, ly, lz] = shot.look;
        const at = boss.before;
        blendEye(k, at.x + ex, at.y + ey, at.z + ez);
        blendLook(k, at.x + lx, at.y + ly, at.z + lz);
        zoom = lerp(zoom, shot.fov, k);
      }
      // Chaos Blast: look up at Shadow while he gathers power, then cut far back.
      if (inBlast(p)) {
        const time = p.real - p.blast;
        if (time < BLAST_HIT) {
          const s = head.x > 0 ? -1 : 1; // Look from the middle of the road.
          if (time < 0.95) {
            // From the side: Shadow curls in right in front of the boss.
            const k = smooth(time, 0.08, 0.14);
            blendEye(k, head.x + s * 4.3, head.y - 0.2, head.z + 1.7 - 0.9 * time);
            blendLook(k, head.x - s * 0.2, head.y - 0.2, head.z - 0.9);
            zoom = lerp(zoom, 46, k);
          } else {
            // Close-up of his eyes.
            const u = time - 0.95;
            eye.set(head.x + s * 0.35, head.y + 0.3, head.z - 1.6 + 0.35 * u);
            look.set(head.x, head.y + 0.2, head.z);
            zoom = 38 - 8 * u;
          }
        } else {
          const k = 1 - smooth(time, BLAST_TIME - 0.35, BLAST_TIME);
          blendEye(k, p.x * 0.6 + 4.5, 3.6, z + 9);
          blendLook(k, target.x, 2.6, z - 5);
          zoom = lerp(zoom, 62, k);
        }
      }
      // The flood stage opens with a look at Shadow from the front, low over the water.
      if (stageId(p) === 'flood' && p.stageAge < 2.3 && !p.homing) {
        const k = smooth(p.stageAge, 0, 0.35) * (1 - smooth(p.stageAge, 1.75, 2.3));
        blendEye(k, p.x - 1.9 + 0.9 * p.stageAge, 0.62, z - 4.6);
        blendLook(k, p.x + 0.5, 0.62, z);
        zoom = lerp(zoom, 46, k);
      }
      // Homing attack: keep the boss in the picture.
      if (p.lunge && !hit) look.lerp(target, 0.45 * smooth(p.lunge, 0, 1));
      // Transformation: a quick look at Super Shadow's face.
      // Skipped when a kick is running, because he is then up at the boss.
      const since = p.real - p.superAt;
      if (hit) skipCloseUp = p.superAt;
      if (since < 1.1 && !finish && p.superAt !== skipCloseUp) {
        const k = smooth(since, 0, 0.15) * (1 - smooth(since, 0.7, 1.1));
        blendEye(k, p.x + (p.x > 0 ? -3 : 3), 1.7 + p.alt, z - 3.4);
        blendLook(k, p.x, 2.1 + p.alt, z);
      }
      if (p.outro) {
        const u = 2.6 - p.outro,
          k = smooth(u, 0, 0.5) * (1 - smooth(u, 2.1, 2.6));
        blendEye(k, p.x + 3.4, 1.4, z + 4.6);
        blendLook(k, target.x * 0.6, Math.max(1.4, target.y * 0.7), target.z);
      }
      if (finish > 0) {
        // Circle from behind to the side with the sunrise in the background.
        const angle = 0.95 * smooth(finish, 0, 4.5) - 0.2 - 0.45 * Math.sin(Math.max(0, finish - 4.5) * 0.25),
          far = 4.4 + 1.2 * smooth(finish, 3, 7),
          k = smooth(finish, 0, 0.8);
        blendEye(k, p.x + far * Math.sin(angle), lerp(2.4, 0.8, smooth(finish, 0, 3)), z + far * Math.cos(angle));
        // Leave room for the words: credits on the right, the result on the left.
        beside += ((finish < 2.5 ? 0 : mode === 'result' ? -1.5 : 1.35) - beside) * ease(1.5);
        blendLook(k, p.x + beside * Math.cos(angle), 2.05, z - beside * Math.sin(angle));
      }
      // In the tunnel the camera climbs the wall together with Shadow.
      const behind = onWall(p, eye.x, eye.y, p.s - 2),
        ahead = onWall(p, look.x, look.y, p.s);
      if (behind.roll || ahead.roll) {
        eye.set(behind.x, behind.y, eye.z);
        look.set(ahead.x, ahead.y, look.z);
      }
      lean += ((behind.roll || 0) - lean) * ease(12);
      camera.up.set(-Math.sin(lean), Math.cos(lean), 0);
      eye.x = clamp(eye.x, -9.6, 9.6);
      eye.y = Math.max(0.35, eye.y);
      camera.position.copy(eye);
      camera.position.x += shake * Math.sin(t * 83) * 0.35;
      camera.position.y += shake * Math.sin(t * 97) * 0.25;
      camera.lookAt(look);
      if (!hit && !finish) camera.rotateZ(roll);
      camera.fov = finish ? 50 : zoom;
      camera.updateProjectionMatrix();
    },
  };
}
