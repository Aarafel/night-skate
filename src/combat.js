import { poses as extra } from './strikes.js';
import * as T from '../vendor/three.module.min.js';
import { poses } from './poses.js';
import { moves } from './moves.js';
// Blender sampled the FBX in model space. Aim each existing limb at its
// sampled direction, preserving the original skeleton lengths and bind axes.
export function combat(root, bones, eclipse = false) {
  const links = [];
  function link(key, from, to) {
    const joint = bones.get(from),
      tip = bones.get(to);
    const rest = joint.quaternion.clone();
    const axis = tip
      .getWorldPosition(new T.Vector3())
      .sub(joint.getWorldPosition(new T.Vector3()))
      .normalize()
      .applyQuaternion(joint.parent.getWorldQuaternion(new T.Quaternion()).invert());
    links.push({ key, joint, axis, rest, base: rest.clone() });
  }
  link('Spine', 'Spine', eclipse ? 'Head' : 'Neck');
  for (const side of ['_L', '_R']) {
    const calf = (eclipse ? 'Calf_1' : 'Calf') + side,
      arm = (eclipse ? 'ForeArm_1' : 'ForeArm') + side;
    link('Thigh' + side, 'Thigh' + side, calf);
    link('Calf' + side, calf, 'Foot' + side);
    link('Foot' + side, 'Foot' + side, 'Toe' + side);
    link('UpperArm' + side, 'UpperArm' + side, arm);
    link('ForeArm' + side, arm, 'Hand' + side);
  }
  const parent = new T.Quaternion(),
    q = new T.Quaternion(),
    v = new T.Vector3(),
    w = v.clone();
  let applied = false;
  return {
    restore() {
      if (applied) for (const l of links) l.joint.quaternion.copy(l.base);
      applied = false;
    },
    // Pose the body as in clip `id` at time u (0 to 1). Without `hold` it fades in and out.
    sample(id, u, hold = 0) {
      if (!(u > 0 && u < 1)) return;
      const frames = poses[id] ?? extra[id] ?? moves[id],
        f = u * (id === 'kick' ? 27 : frames.length - 1),
        i = Math.floor(f);
      const weight = hold || T.MathUtils.smoothstep(u, 0, 0.16) * (1 - T.MathUtils.smoothstep(u, 0.74, 1));
      for (const l of links) {
        const { joint, key } = l;
        if (id === 'hit' && /Thigh|Calf|Foot/.test(key)) continue;
        l.base.copy(joint.quaternion);
        joint.parent.getWorldQuaternion(parent).invert();
        v.fromArray(frames[i][key])
          .lerp(w.fromArray(frames[i + 1][key]), f - i)
          .normalize()
          .applyQuaternion(root.quaternion)
          .applyQuaternion(parent);
        q.setFromUnitVectors(l.axis, v).multiply(l.rest);
        joint.quaternion.slerp(q, weight);
      }
      applied = true;
    },
  };
}
