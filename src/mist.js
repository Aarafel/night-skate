import * as THREE from 'three';
import { center, height, inLoop, SECTION } from './course.js';
import { CONFIG } from './config.js';

// Integrate a soft ellipsoidal density along the view ray. Stretching and
// tilting the same volume gives narrow moon shafts or broad tunnel mist.
export function mist(scene) {
  const geo = new THREE.SphereGeometry(1, 20, 14);
  function material(color, power) {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: { tint: { value: new THREE.Color(color) }, power: { value: power } },
      vertexShader: `
      varying vec3 local,eye;
      void main(){
        local=position;
        eye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 local,eye;
      uniform vec3 tint;
      uniform float power;
      void main(){
        vec3 ray=normalize(local-eye);
        float halfChord=max(0.,-dot(local,ray));
        float distanceToEye=1./gl_FragCoord.w;
        float fade=smoothstep(2.,14.,distanceToEye)*(1.-smoothstep(64.,108.,distanceToEye));
        gl_FragColor=vec4(tint,power*fade*pow(halfChord,3.));
        #include <colorspace_fragment>
      }`,
    });
  }
  const beam = material(0x91caff, CONFIG.city.shaft),
    haze = material(0x608cdf, CONFIG.city.haze);
  const pool = Array.from({ length: 12 }, () => {
    const m = new THREE.Mesh(geo, beam);
    scene.add(m);
    return m;
  });
  return (distance) => {
    pool.forEach((m, i) => {
      const idx = Math.floor(distance / 27) + Math.floor(i / 2);
      const s = idx * 27 + 16;
      const covered = (s >= SECTION && s < 2 * SECTION) || inLoop(s);
      const shaft = i % 2 === 1;
      m.visible = shaft ? !covered : covered || idx % 3 === 0;
      if (!m.visible) return;
      m.material = shaft ? beam : haze;
      m.position.set(center(s) + (shaft ? Math.sin(idx * 17) * 4 : 0), height(s) + (shaft ? 10 : 2), -s);
      m.rotation.z = shaft ? 0.44 : 0;
      if (shaft) m.scale.set(1.4 + Math.sin(idx) * 0.65, 18, 2.6);
      else m.scale.set(16, covered ? 10 : 5, 6);
    });
  };
}
