// Dash ghosts: frozen glowing copies of Shadow that fade out behind him.
// They share his mesh on the graphics card, so a copy costs almost nothing.
import * as THREE from 'three';

const COUNT = 4, LIFE = 0.34, EVERY = 0.045;

export function createGhosts(scene, actors) {
  const ghosts = Array.from({ length: COUNT }, () => {
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { tint: { value: new THREE.Color() }, power: { value: 0 } },
      vertexShader: `
        #include <common>
        #include <skinning_pars_vertex>
        varying vec3 n, toEye;
        void main(){
          #include <beginnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          #include <project_vertex>
          n = normalMatrix * objectNormal;
          toEye = -mvPosition.xyz;
        }`,
      fragmentShader: `
        varying vec3 n, toEye; uniform vec3 tint; uniform float power;
        void main(){
          float edge = pow(1. - abs(dot(normalize(n), normalize(toEye))), 1.6);
          gl_FragColor = vec4(tint * (.18 + 1.3 * edge), power);
        }`,
    });
    const copies = actors.map((actor) => copySkinned(actor.root, material));
    copies.forEach((copy) => scene.add(copy.root));
    return { copies, material, life: 0, active: null };
  });
  let next = 0, wait = 0, lastDash = -99;

  return (p, actor, dt, golden, allowed) => {
    wait -= dt;
    const dashing = p.real - p.dash < 0.2 && allowed;
    if (dashing && (p.dash !== lastDash || wait <= 0)) {
      const ghost = ghosts[next++ % COUNT];
      ghost.active = ghost.copies[actors.indexOf(actor)];
      ghost.active.follow(actor.root);
      ghost.life = LIFE;
      ghost.s = p.s;
      ghost.z = ghost.active.root.position.z;
      ghost.material.uniforms.tint.value.setHex(golden ? 0xffb733 : 0xff4030);
      lastDash = p.dash;
      wait = EVERY;
    }
    for (const g of ghosts) {
      g.life -= dt;
      for (const copy of g.copies) copy.root.visible = g.life > 0 && copy === g.active;
      if (g.life <= 0) continue;
      g.material.uniforms.power.value = 0.5 * (g.life / LIFE) ** 1.5;
      // Keep up with the player but fall behind slowly, otherwise it is gone at once.
      g.active.root.position.z = g.z - (p.s - g.s) + (LIFE - g.life) * 4;
    }
  };
}

// Copy a model with bones. The copy uses the same geometry but has its own skeleton.
function copySkinned(source, material) {
  const root = source.clone();
  const from = [], to = [];
  source.traverse((o) => from.push(o));
  root.traverse((o) => to.push(o));
  const twin = new Map(from.map((o, i) => [o, to[i]]));
  to.forEach((o, i) => {
    if (o.isSkinnedMesh) {
      const original = from[i];
      o.bind(new THREE.Skeleton(original.skeleton.bones.map((b) => twin.get(b)), original.skeleton.boneInverses), original.bindMatrix);
      o.material = material;
      o.castShadow = false;
      o.onBeforeRender = () => {};
      o.frustumCulled = false;
    }
    // Hide lamps, flames and the dark outline copies. Only his body glows.
    if ((o.isMesh && !o.isSkinnedMesh) || o.isSprite || (o.isSkinnedMesh && from[i].material.side === THREE.BackSide)) o.visible = false;
  });
  root.visible = false;
  return {
    root,
    follow() {
      from.forEach((o, i) => {
        to[i].position.copy(o.position);
        to[i].quaternion.copy(o.quaternion);
        to[i].scale.copy(o.scale);
      });
    },
  };
}
