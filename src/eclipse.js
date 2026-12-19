import { outline } from './outline.js';
import { stroke, joints } from './eclipseStroke.js';
import { skate } from './skating.js';
import { CONFIG } from './config.js';
import { combat } from './combat.js';
import * as T from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';

// Convert model-space animation offsets to each joint's local rest axes.
export async function eclipse(scene) {
  const root = new T.Group(),
    model = (await new GLTFLoader().loadAsync('./eclipse.glb')).scene;
  const pivot = new T.Group();
  root.add(pivot);
  pivot.add(model);
  scene.add(root);
  model.scale.multiplyScalar(0.066);
  model.updateMatrixWorld(true);
  const bones = {},
    skins = [];
  model.traverse((n) => {
    if (n.isMesh) {
      n.frustumCulled = false;
      n.material.roughness = 0.53;
      n.material.emissive.setHex(0x2a1038);
      outline(n.material, 'vec3(1.,.35,1.)', 2.4, 1.05);
      n.material.fog = false;
      skins.push(n.material);
    }
    if (n.isBone) bones[n.name.replace(/_\d+$/, '')] = n;
  });
  let blend = 1,
    last = -1,
    pace = 0,
    turn = 0;
  // Eclipse has horizontal upper arms. Align each segment to Shadow's
  // resting direction before applying the shared model-space stroke.
  function drive(id, correction = new T.Quaternion(), previous = new T.Quaternion()) {
    const joint = bones[id],
      rest = joint.quaternion.clone(),
      parent = joint.parent.getWorldQuaternion(new T.Quaternion()),
      inv = parent.clone().invert(),
      angle = new T.Euler(0, 0, 0, 'ZXY'),
      target = new T.Quaternion(),
      undo = previous.clone().invert();
    return (x, y, z) => {
      target
        .setFromEuler(angle.set(x, y, z))
        .premultiply(undo)
        .multiply(correction)
        .premultiply(inv)
        .multiply(parent)
        .multiply(rest);
      joint.quaternion.slerp(target, blend);
    };
  }
  const limbs = ['L', 'R'].map((id, i) => {
    const side = i ? -1 : 1;
    const align = (x, y, z) =>
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(side, 0, -0.025).normalize(),
        new T.Vector3(side * x, y, z).normalize(),
      );
    const upper = align(0.33, -0.9, -0.27),
      lower = align(0.27, -0.96, 0.03);
    return {
      side,
      leg: [0.309, 0.552], // thigh and shin in metres
      thigh: drive('Thigh_' + id),
      knee: drive('Calf_1_' + id),
      ankle: drive('Foot_' + id),
      arm: drive('UpperArm_' + id, upper),
      elbow: drive('ForeArm_1_' + id, lower, upper),
      wrist: drive('Hand_' + id),
      fingers: [],
    };
  });
  const spine = drive('Spine'),
    head = drive('Head'),
    tail = Array.from({ length: 9 }, (_, i) => drive('Tail' + (i + 1)));
  const feet = ['Toe_L', 'Toe_R', 'Foot_L', 'Foot_R'].map((id) => bones[id]);
  const clips = combat(root, new Map(Object.entries(bones)), true);
  const tracks = joints.map((id) => bones[id]);
  const bases = tracks.map((b) => b.quaternion.clone());
  const q = new T.Quaternion(),
    r = new T.Quaternion();
  let applied = false;
  function pose(t, speed, attack, recoil, reaction = 0, motion) {
    clips.restore();
    if (applied) tracks.forEach((b, i) => b.quaternion.copy(bases[i]));
    applied = false;
    const body = motion?.body;
    const dt = t - last;
    blend = last < 0 || dt < 0 ? 1 : 1 - Math.exp(-CONFIG.motion.blend * dt);
    last = t;
    const steer = motion?.steer || 0;
    pace += (T.MathUtils.smoothstep(speed, 25, 52) - pace) * blend * 0.32;
    turn += (steer - turn) * blend * 0.55;
    const air = body && !body.grounded,
      running = speed > 1;
    const a = ((motion?.phase || 0) * Math.PI * 2) / CONFIG.motion.period;
    skate({
      t,
      skateTime: motion?.phase || 0,
      skating: running && !air,
      air,
      glide: false,
      pace,
      turn,
      steer,
      state: body || { speed },
      land: 0,
      progress: 1,
      strike: 0,
      kick: 0,
      running,
      blend,
      pivot,
      spine,
      head,
      limbs,
    });
    // Apply the Blender edge hold after the shared stroke, before sole placement.
    if (running && !air && !recoil) {
      const sample = ((a / (2 * Math.PI)) % 1) * (stroke.length - 1),
        frame = Math.floor(sample);
      tracks.forEach((bone, i) => {
        bases[i].copy(bone.quaternion);
        const left = stroke[frame][i],
          right = stroke[frame + 1][i];
        q.set(left[1], left[2], left[3], left[0]).normalize();
        r.set(right[1], right[2], right[3], right[0]).normalize();
        bone.quaternion.multiply(q.slerp(r, sample - frame));
      });
      applied = true;
      // He keeps skating forward and only glances back over his shoulder.
      bones.Spine.rotateY((motion.look || 0) * 0.45);
      bones.Head.rotateY((motion.look || 0) * 1.1);
      // Wind up one arm for a throw, or lean away before a shoulder bump.
      const load = Math.sin((attack || 0) * Math.PI);
      if (motion.throwing) {
        bones.UpperArm_L.rotateY(-1.3 * load);
        bones.Spine.rotateZ(0.3 * load);
      }
      bones.Spine.rotateZ(motion.tilt || 0);
    }
    // Plant the lowest toe in rig space. The course controller supplies the jump height.
    if (motion?.limp > 0.02) clips.sample('Blown Back', 0.12 + 0.6 * motion.limp, Math.min(1, motion.limp * 2));
    else if (motion?.kick) clips.sample('Mma Kick', motion.kick, 1);
    else clips.sample('hit', reaction);
    root.updateMatrixWorld(true);
    let low = Infinity;
    for (const bone of feet)
      low = Math.min(low, bone.matrixWorld.elements[13] - (bone.name.startsWith('Toe') ? 0.13 : 0.24));
    pivot.position.y = root.matrixWorld.elements[13] - low;
    tail.forEach((joint, i) =>
      joint(0.021 * Math.cos(a * 0.5 - i), 0.074 * Math.sin(a * 0.32 - i * 0.4), 0),
    );
  }
  root.visible = false;
  // Turn white for a moment when he is hit.
  const flash = (k) => skins.forEach((m) => m.emissive.setRGB(0.16 + 1.3 * k, 0.06 + 1.1 * k, 0.22 + 1.2 * k));
  return { root, pose, flash, bone: (id) => bones[id], chest: bones.Spine, neck: bones.Head };
}
