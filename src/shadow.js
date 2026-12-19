import { skate } from './skating.js';
import { combat } from './combat.js';
import { KICK } from './fightMoves.js';
import { CONFIG } from './config.js';
import { createShadowSpin } from './spin.js';
import * as THREE from 'three';
import { glowMap } from './textures.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';

// This file contains a static pose with a skin and 128 joints, but no clips.
// Drive the supplied bones relative to their original orientations.
export async function loadShadow(reference = null) {
  const url = new URL(reference ? '../super.glb' : '../shadow.glb', import.meta.url);
  const { scene: model } = await new GLTFLoader().loadAsync(url.href);
  const glow = glowMap();
  const bones = new Map();
  const cfg = CONFIG.shadow;
  const outlines = [],
    eyes = [];
  // The burning edge on his fur: its colour and strength follow the chaos level.
  const burn = { value: new THREE.Color(0, 0, 0) };
  const ink = new THREE.MeshBasicMaterial({ color: 0x030917, side: THREE.BackSide });
  const viewport = new THREE.Vector2();
  ink.onBeforeCompile = (shader) => {
    shader.uniforms.viewport = { value: viewport };
    shader.vertexShader =
      'uniform vec2 viewport;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        #include <project_vertex>
        // Extrude the animated normal in screen pixels, independent of depth.
        vec2 axis = (normalMatrix * objectNormal).xy;
        gl_Position.xy += axis / max(length(axis), .001) * gl_Position.w * 2. * ${cfg.outline} / viewport;
      `,
      );
  };
  model.traverse((node) => {
    if (node.isBone) bones.set(node.name.replace(/_Shadow_skeleton$/, ''), node);
    if (!node.isMesh) return;
    node.castShadow = true;
    node.frustumCulled = false;
    const mat = node.material;
    if (mat.map) {
      mat.map.anisotropy = 4;
      // Retain the painted colors on the side facing away from the highway lamps.
      mat.emissiveMap = mat.map;
      mat.emissive.setHex(mat.name.includes('eye') ? 0xb5a699 : 0x504a48);
    }
    if (mat.name.includes('eye')) eyes.push(mat);
    const shoe = mat.name.includes('shoes');
    mat.roughness = shoe
      ? cfg.gloss
      : mat.name.includes('eye')
        ? 0.14
        : mat.name.includes('cloth')
          ? 0.77
          : 0.56;
    if (shoe) mat.metalness = 0.19;
    if (shoe) {
      mat.emissive.setHex(0xff5018);
      mat.emissiveIntensity = 0.13;
    }
    const radiant = Boolean(reference && /body|fur/.test(mat.name));
    mat.customProgramCacheKey = () => mat.name + Boolean(reference);
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.burn = burn;
      shader.fragmentShader = 'uniform vec3 burn;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 viewDir = normalize(vViewPosition);
        // Soft sky reflection on dark fur, warm edge from the setting sun.
        float facing = clamp(dot(normal,viewDir),0.,1.);
        float rim = pow(1.-facing,3.) * smoothstep(-.6,.64,normal.y);
        float sky = smoothstep(-.22,.95,normal.y);
        float fibre=sin(120.*normal.y+17.*normal.x)*.002;
        vec3 silk = vec3(fibre+0.064*pow(max(0.,1.-abs(normal.y-.46)),9.)) + vec3(.045,.062,.088) * sky * (1.-.72*facing);
        vec3 edge = mix(vec3(.51,.69,.88),vec3(1.,.77,.52),smoothstep(-.25,.85,-normal.x));
        outgoingLight = outgoingLight*.84 + diffuseColor.rgb*.22 + silk + edge*rim*${cfg.rim};
        ${radiant ? 'outgoingLight = outgoingLight * vec3(.92,.62,.38) + pow(1.-facing,2.) * vec3(1.,.54,.18) + pow(1.-facing,4.) * vec3(.46,.53,.9) + diffuseColor.rgb * vec3(.15,.085,.04);' : ''}
        outgoingLight += burn * pow(1.-facing, 4.);
        #include <opaque_fragment>
      `,
      );
    };
    if (node.isSkinnedMesh && !mat.name.includes('eye')) {
      const hull = node.clone(false);
      hull.material = ink;
      hull.castShadow = false;
      hull.onBeforeRender = (renderer) => renderer.getDrawingBufferSize(viewport);
      outlines.push([node.parent, hull]);
    }
  });
  for (const [parent, hull] of outlines) parent.add(hull);
  function joint(key) {
    const bone = bones.get(key);
    if (!bone) throw new Error('Missing Shadow joint: ' + key);
    return bone;
  }
  // The supplied Super model has the same named joints in a different pose.
  // Use the regular model's rest angles so both share one skating cycle.
  if (reference)
    for (const [key, bone] of bones) {
      if (reference.has(key)) bone.quaternion.copy(reference.get(key));
    }
  const restAngles = new Map([...bones].map(([name, bone]) => [name, bone.quaternion.clone()]));
  model.updateMatrixWorld(true);
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.scale.setScalar(0.059);
  pivot.add(model);
  const spinBall = createShadowSpin(glow, Boolean(reference));
  root.add(pivot, spinBall);

  // Limb axes differ between the two sides. Convert each rotation from
  // model space into the bone parent's rest frame before applying it.
  let blend = 1,
    lastTime = -1,
    curlMix = 0;
  const motion = CONFIG.motion;
  function driver(name) {
    const bone = joint(name);
    const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    const inverse = parent.clone().invert();
    const rest = bone.quaternion.clone();
    const angles = new THREE.Euler(0, 0, 0, 'ZXY');
    const target = new THREE.Quaternion();
    return (x, y, z) => {
      target
        .setFromEuler(angles.set(x, y, z))
        .premultiply(inverse)
        .multiply(parent)
        .multiply(rest);
      bone.quaternion.slerp(target, blend);
    };
  }
  const spine = driver('Spine'),
    head = driver('Head');
  const limbs = ['R', 'L'].map((id, i) => ({
    side: i ? 1 : -1,
    leg: [0.299, 0.446], // thigh and shin in metres
    thigh: driver('Thigh_' + id),
    knee: driver('Calf_' + id),
    ankle: driver('Foot_' + id),
    arm: driver('UpperArm_' + id),
    elbow: driver('ForeArm_' + id),
    wrist: driver('Hand_' + id),
    heel: joint('EffectJet5_' + id),
    toe: joint('EffectJet2_' + id),
  }));
  const jets = [];
  for (const limb of limbs) {
    const id = limb.side === 1 ? 'L' : 'R';
    joint('Foot_' + id).scale.multiplyScalar(cfg.shoe);
    // The rig uses local X along the shin.
    joint('SocksRing_' + id).scale.x *= cfg.ankle;
    limb.fingers = ['Index', 'Middle', 'Ring', 'Pinky'].map((name) =>
      [1, 2, 3].map((index) => driver(name + index + '_' + id)),
    );
    for (const number of [2, 3, 4, 5]) {
      const lamp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow,
          color: 0xff6814,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      lamp.scale.setScalar(3.1);
      joint('EffectJet' + number + '_' + id).add(lamp);
      // A bright annulus surrounds each hover nozzle.
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.56, 16),
        new THREE.MeshBasicMaterial({ color: 0xffce18, side: THREE.DoubleSide }),
      );
      // Face the jet aperture along the bone's local sole normal.
      ring.rotation.y = Math.PI / 2;
      lamp.parent.add(ring);
      jets.push(lamp);
    }
  }
  // The jet extends along the sole normal even when the boot kicks back.
  const flames = limbs.map(({ heel }) => {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 1, 10),
      new THREE.MeshBasicMaterial({
        color: 0xff8214,
        transparent: true,
        opacity: 0.87,
        depthWrite: false,
      }),
    );
    flame.rotation.z = -Math.PI / 2;
    heel.add(flame);
    return flame;
  });
  const clips = combat(root, bones);
  const heels = limbs.map((l) => l.heel);
  const soles = limbs.flatMap((l) => [l.heel, l.toe]);
  const position = new THREE.Vector3(),
    up = new THREE.Vector3();

  const needles = [...bones.keys()].filter((k) => k.startsWith('Needle1')).map(driver);
  const lids = ['EyeLidUp1_L', 'EyeLidUp1_R', 'EyeLidUp_C', 'EyeLidUp2_L', 'EyeLidUp2_R'].map(driver);
  let pace = 0,
    turn = 0,
    spinTime = 0;
  function pose(
    t,
    running,
    air,
    boost,
    glide,
    skateTime = t,
    steer = 0,
    charge = 0,
    kick = 0,
    state = {},
  ) {
    clips.restore();
    blend = t <= 0 || t < lastTime ? 1 : 1 - Math.exp(-motion.blend * (t - lastTime));
    lastTime = t;
    curlMix += ((air && !glide ? 1 : 0) - curlMix) * blend;
    spinBall.visible = curlMix > 0.01;
    spinBall.scale.setScalar(Math.max(0.001, curlMix));
    spinBall.rotation.x -=
      Math.min(0.1, Math.max(0, t - spinTime)) * (charge ? 8 + 32 * charge : boost ? 38 : 18);
    spinTime = t;
    pivot.visible = curlMix < 0.99;
    pivot.scale.setScalar(0.059 * Math.max(0.001, 1 - curlMix));
    if (!pivot.visible) return;
    const skating = running && !air && (!kick || kick > KICK * 0.83 || kick < KICK * 0.19);
    pace += (THREE.MathUtils.smoothstep(state.speed || 0, 25, 52) - pace) * blend * 0.32;
    turn += (steer - turn) * blend * 0.55;
    const land = Math.sin((Math.PI * (state.land || 0)) / 0.24);
    const progress = 1 - kick / KICK,
      strike = kick ? Math.sin(Math.PI * progress) ** 0.65 : 0;
    pivot.rotation.y *= 1 - strike;
    const blink = Math.max(0, 1 - Math.abs((t % 4.6) - 3.5) * 10);
    lids.forEach((fn) => fn(0.21 * blink + 0.045 * pace + 0.09 * strike, 0, 0));
    needles.forEach((fn, i) => fn(0.065 * pace * Math.sin(t * 15 + i) + 0.085 * land, 0.035 * turn, 0));

    for (const jet of jets) {
      jet.visible = skating || glide || state.flying > 0;
      jet.material.opacity = boost || glide ? 1 : 0.71;
    }

    for (const flame of flames) {
      flame.visible = skating || glide;
      flame.scale.y = (cfg.flame / (0.059 * cfg.shoe)) * (0.86 + 0.14 * Math.sin(t * 39));
      flame.position.x = flame.scale.y * 0.5;
    }
    skate({
      t,
      skateTime,
      skating,
      air,
      glide,
      pace,
      turn,
      steer,
      state,
      land,
      progress,
      strike,
      kick,
      running,
      blend,
      pivot,
      spine,
      head,
      limbs,
    });
    // Spear throw: the right arm swings from behind his back across his chest.
    if (state.throwing < 1 && !kick) {
      const swing = THREE.MathUtils.smoothstep(state.throwing, 0.1, 0.5), back = 1 - THREE.MathUtils.smoothstep(state.throwing, 0.65, 1);
      limbs[0].arm(0.8 - 2.5 * swing * back, 0, -1.3 + 1.6 * swing);
      limbs[0].elbow(-0.9 + 0.75 * swing, 0, 0);
    }
    if (kick) clips.sample(state.clip || 'kick', progress, state.hold);
    else if (state.blast) clips.sample('Chaos Blast', state.blast.u, state.blast.hold);
    else if (state.flying > 0.01) clips.sample('Flying', 0.01 + ((t * 0.38) % 0.98), state.flying);
    else if (state.hurtUntil > t) clips.sample('hit', (t - state.hurtUntil + 1.65) / 0.46);
    // Find the lowest sole marker after posing and keep it level with the track.
    root.updateMatrixWorld(true);
    // Project soles onto the local floor normal, including on the ceiling.
    up.set(0, 1, 0).applyQuaternion(root.quaternion);
    let lowest = Infinity;
    for (const sole of soles)
      lowest = Math.min(
        lowest,
        position.setFromMatrixPosition(sole.matrixWorld).sub(root.position).dot(up),
      );
    // During a flying kick neither sole anchors the pelvis.
    pivot.position.y = kick
      ? Math.max(-lowest + 0.033, strike * 0.38 - 0.08)
      : -lowest + (air ? 0.09 : 0.033);
    pivot.position.y += curlMix * 0.85 + strike * 0.08;
    if (!kick && state.flying > 0) {
      // In the air nothing is left of the skating: no swaying, the body stays in the middle.
      const still = 1 - state.flying;
      pivot.position.x *= still;
      pivot.rotation.y *= still;
      pivot.rotation.z *= still;
      pivot.position.y += (0.25 - pivot.position.y) * state.flying;
    }
  }
  return {
    root,
    toes: [joint('Toe_R'), joint('Toe_L')],
    heels,
    restAngles,
    bone: joint,
    // Eyes turn from natural to burning red with the chaos level.
    // `glare` also colours the white of the eye, for the entrance on the water.
    setHeat(heat, golden, rage = 0, glare = 0) {
      const edge = THREE.MathUtils.smoothstep(heat, 0.2, 1);
      burn.value.setHex(golden ? 0xffc860 : 0xff5838).multiplyScalar(edge * (golden ? 0.5 : 1.3));
      const k = THREE.MathUtils.smoothstep(heat, 0.4, 1);
      for (const eye of eyes) {
        const rest = 1 - 0.85 * glare; // green and blue that are left
        eye.color.setRGB(1, rest, rest);
        eye.emissive.setRGB(0.46 + 1.5 * k + 3.5 * rage + 0.9 * glare, (0.38 + 0.1 * k) * rest, 0.32 * rest);
      }
    },
    hands: [joint('Hand_R'), joint('Hand_L')],
    skates: true,
    spinBall,
    pose,
  };
}
