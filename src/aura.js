import * as THREE from 'three';
import { CONFIG } from './config.js';

// A camera-facing corona behind the rig preserves the model silhouette.
// The initial wave expands once. The smaller filaments move continuously.
export function createAura(scene) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { clock: { value: 0 }, age: { value: 0 }, power: { value: CONFIG.superFx.halo } },
    vertexShader: `
      varying vec2 v;
      void main(){
        v=uv*2.-1.;
        vec4 eye=modelViewMatrix*vec4(0.,0.,0.,1.);
        eye.xy+=position.xy;
        eye.z-=.35;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 v;
      uniform float clock,age,power;
      void main(){
        vec2 q=v*vec2(1.32,1.);
        float a=atan(q.y,q.x);
        float r=length(q);
        float flow=.04*sin(9.*a+clock*6.)+.022*sin(17.*a-clock*9.)+.014*cos(35.*a+clock*12.);
        float hot=exp(-6.*abs(r-.36-flow));
        float field=exp(-9.*r*r);
        float arc=exp(-135.*abs(r-.51-flow*1.7))*smoothstep(.1,.85,sin(4.*a+clock*10.));
        float pulse=exp(-42.*abs(length(v)-.22-age*1.28))*(1.-smoothstep(.15,.58,age));
        // Narrow streams climb along the outline, leaving the face unobscured.
        float strand=sin(a*34.+sin(a*7.+clock*2.)+r*13.-clock*6.);
        float flame=pow(max(0.,strand),6.)*exp(-10.*abs(r-.47-flow))*(.57+q.y*.7);
        vec3 fire=vec3(1.,.43,.095)*hot+vec3(1.,.73,.24)*field+vec3(1.,.82,.52)*flame;
        vec3 spark=vec3(.97,.83,1.)*(arc*2.5+pulse*1.35);
        gl_FragColor=vec4((fire+spark)*(1.-smoothstep(.65,1.,length(v))),power);
      }`,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), material);
  halo.visible = false;
  scene.add(halo);
  const up = new THREE.Vector3();
  const motes = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.024),
    new THREE.MeshBasicMaterial({ color: 0xffed98 }),
    36,
  );
  motes.frustumCulled = false;
  scene.add(motes);
  const mote = new THREE.Object3D();
  return (root, time, remaining, curl) => {
    motes.visible = halo.visible = remaining > 0;
    if (!halo.visible) return;
    up.set(0, 1, 0).applyQuaternion(root.quaternion);
    halo.position.copy(root.position).addScaledVector(up, 1.14 - 0.43 * curl);
    const age = CONFIG.pursuit.superSeconds - remaining;
    const pulse = Math.exp(-age * 4);
    const gather = THREE.MathUtils.smoothstep(age, 0, 0.36);
    halo.scale.setScalar(1 + 0.28 * pulse - 0.24 * curl);
    root.updateWorldMatrix(true, false);
    for (let i = 0; i < 36; i++) {
      const u = (time * 0.87 + i * 0.618) % 1,
        a = i * 2.4 + time,
        r = 0.65 + u * 0.63 + (1 - gather) * (1.8 + u);
      mote.position.set(r * Math.cos(a), u * 3, r * Math.sin(a)).applyMatrix4(root.matrixWorld);
      mote.scale.set(1, 2.3, 1).multiplyScalar(Math.sin(Math.PI * u));
      mote.updateMatrix();
      motes.setMatrixAt(i, mote.matrix);
    }
    motes.instanceMatrix.needsUpdate = true;
    material.uniforms.clock.value = time;
    material.uniforms.age.value = CONFIG.pursuit.superSeconds - remaining;
    material.uniforms.power.value =
      CONFIG.superFx.halo * (0.78 + 0.6 * pulse) * Math.min(1, remaining * 4);
  };
}
