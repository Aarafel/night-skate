// Black Doom: load the model and animate his bones for each attack.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { outline } from './outline.js';

const smooth = THREE.MathUtils.smoothstep;
const HEIGHT = 13.5;
export async function loadDoom(scene) {
  const model = (await new GLTFLoader().loadAsync('./doom.glb')).scene;
  const root = new THREE.Group();
  const bounds = new THREE.Box3().setFromObject(model),
    scale = HEIGHT / bounds.getSize(new THREE.Vector3()).y;
  model.scale.multiplyScalar(scale);
  model.position.sub(bounds.getCenter(new THREE.Vector3()).multiplyScalar(scale));
  root.add(model);
  scene.add(root);
  const bones = {},
    glows = [];
  model.traverse((n) => {
    if (n.isBone) bones[n.name.replace(/_\d+$/, '')] = n;
    if (!n.isMesh) return;
    n.frustumCulled = false;
    n.material.roughness = 0.6;
    n.material.fog = false; // Keep him sharp against the red haze. The cold edge light stands out from the red sky.
    glows.push(outline(n.material, 'vec3(.5,.62,1.35)', 3, 0.5));
  });
  model.updateMatrixWorld(true);
  // Turn a bone around the model's own X, Y, Z axes, starting from its rest pose.
  const euler = new THREE.Euler(),
    q = new THREE.Quaternion();
  function driver(name) {
    const bone = bones[name],
      rest = bone.quaternion.clone(),
      parent = bone.parent.getWorldQuaternion(new THREE.Quaternion()),
      inverse = parent.clone().invert();
    return (x, y, z) => {
      q.setFromEuler(euler.set(x, y, z)).premultiply(inverse).multiply(parent).multiply(rest);
      bone.quaternion.copy(q);
    };
  }
  const spine = driver('Spine1'), head = driver('Head');
  const arms = ['L', 'R'].map((id) => ({ side: id === 'L' ? 1 : -1, upper: driver('UpperArm_' + id), fore: driver('ForeArm_' + id), hand: bones['Hand_' + id] }));
  const cloth = Object.keys(bones).filter((n) => /^(Cloth|Chain)\d/.test(n)).map((n) => [driver(n), Number(n.match(/\d/)[0])]);
  const eye = new THREE.PointLight(0xff3a18, 0, 26, 1.6);
  // The light stays in the scene when Doom is hidden. If the number of lights changes,
  // the graphics card has to rebuild every lit material, and the game stutters.
  scene.add(eye);
  const moveEye = () => {
    eye.position.set(0, HEIGHT * 0.28, 3).applyEuler(root.rotation).add(root.position);
    if (!root.visible) eye.intensity = 0;
  };

  // `a` is the current attack. `hurt` is 1 right after a hit and fades to 0.
  function pose(t, a, hurt, rage) {
    let raise = [0.25, 0.25], // how high each arm is, 0 down to 1 overhead
      push = [0, 0],
      lean = 0.06 * Math.sin(t * 1.3),
      twist = 0.08 * Math.sin(t * 0.9),
      charge = 0;
    if (a) {
      const first = a.strikes[0]?.at || a.start,
        wind = smooth(a.age, 0, first * 0.8),
        hit = smooth(a.age, first - 0.16, first),
        rest = 1 - smooth(a.age, a.end - 0.1, a.end + 0.4);
      charge = wind * rest;
      if (a.kind === 'slam') {
        // His left is the player's right because he faces us.
        const arm = a.side > 0 ? 0 : 1;
        raise[arm] = 0.25 + 0.85 * wind * (1 - hit) - 0.3 * hit;
        push[arm] = hit * rest;
        lean += 0.55 * hit * rest - 0.2 * wind * (1 - hit);
        twist += (arm ? 1 : -1) * 0.35 * hit * rest;
      } else if (a.kind === 'meteors') {
        raise = [1.05 * charge + 0.1, 1.05 * charge + 0.1];
        lean -= 0.22 * charge;
      } else if (a.kind === 'laser') {
        raise = [0.55 * charge, 0.55 * charge];
        lean += 0.3 * charge;
      } else {
        raise = [0.9 * wind * (1 - hit) + 0.1, 0.9 * wind * (1 - hit) + 0.1];
        push = [hit * rest, hit * rest];
        lean += 0.5 * hit * rest;
      }
    }
    spine(lean - 0.5 * hurt, twist, 0.1 * Math.sin(t * 1.1) + 0.25 * hurt);
    head(0.12 - 0.3 * hurt - lean * 0.4, -twist, 0);
    arms.forEach(({ side, upper, fore }, i) => {
      const sway = 0.1 * Math.sin(t * 1.4 + i * 2);
      upper(-1.1 * push[i], -side * 0.35 * push[i], side * (-0.75 + 1.75 * raise[i] + sway));
      fore(-0.5 * push[i], -side * (0.35 + 0.25 * sway) * (1 - push[i]), side * 0.3 * raise[i]);
    });
    cloth.forEach(([turn, depth], i) => turn(-0.05 * depth * (0.4 + 0.6 * Math.sin(t * 2.6 - depth * 0.6 + i)) * 0.35, 0, 0.03 * Math.sin(t * 2 - depth)));
    glows.forEach((g) => (g.value = 0.6 + 0.7 * charge + 1.2 * hurt + (rage ? 0.5 + 0.3 * Math.sin(t * 9) : 0)));
    eye.intensity = 20 + 110 * charge;
  }
  root.visible = false;
  return { moveEye, root, pose, head: bones.Head, hands: arms.map((a) => a.hand) };
}
