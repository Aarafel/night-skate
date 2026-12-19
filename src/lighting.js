import { center as roadCenter } from './course.js';
import { mist } from './mist.js';
import { CONFIG } from './config.js';
import * as THREE from 'three';

export function setupLighting(scene) {
  const air = mist(scene);
  scene.fog = new THREE.FogExp2(CONFIG.city.fog, 0.011);
  scene.add(new THREE.HemisphereLight(0xafcfff, 0x92a6bf, CONFIG.city.fill));
  const sun = new THREE.DirectionalLight(0xc1d9ff, 2.33);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 120 });
  sun.shadow.normalBias = 0.015;
  sun.shadow.bias = -0.00025;
  scene.add(sun, sun.target);
  const lamps = [0x7bcfff, 0xffba7f].map((color) => new THREE.PointLight(color, 36, 12, 2));
  const bounce = new THREE.PointLight(0xff431e, 0, 4.6, 2);
  scene.add(...lamps, bounce);
  const rim = new THREE.DirectionalLight(0xbdd5e5, 0.65);
  rim.position.set(4, 3, -6);
  scene.add(rim);

  // Use the view direction for a horizon gradient independent of camera position.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(190, 40, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 direction;
      float hash(vec2 i){return fract(sin(dot(i,vec2(23.1,78.9)))*43758.54);}
      float cloud(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main() {
        vec3 dir = normalize(direction);
        float h = max(0.,dir.y);
        vec3 horizon = vec3(.069,.115,.295);
        vec3 blue = mix(vec3(.02,.036,.136),vec3(.003,.006,.035),smoothstep(.05,.76,h));
        vec3 skyColor = mix(horizon,blue,smoothstep(0.,.24,h));
        float sun = max(0.,dot(dir,normalize(vec3(-.125,.149,-1.))));
        vec2 layer=dir.xz/max(.06,h)*vec2(1.6,3.);
        float vapor = cloud(layer)*.58+cloud(layer*2.35)*.29+cloud(layer*5.)*.13;
        skyColor=mix(skyColor,vec3(.084,.107,.225),smoothstep(.42,.75,vapor)*smoothstep(.05,.26,h)*.78);
        skyColor+=vec3(.84,.96,1.)*smoothstep(.9987,.99885,sun);
        gl_FragColor = vec4(skyColor + vec3(.17,.35,.77)*(pow(sun,42.)*.44+pow(sun,850.)),1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  sky.renderOrder = -1;
  scene.add(sky);
  const evening = new THREE.Color(CONFIG.city.fog),
    storm = new THREE.Color(0x253345);
  const harbor = new THREE.Color(0x155675),
    factory = new THREE.Color(0x584056);
  const rainGeo = new THREE.BufferGeometry();
  const drops = [];
  for (let i = 0; i < 960; i++) {
    const x = Math.random() * 30 - 15,
      y = Math.random() * 24,
      z = Math.random() * 46 - 35;
    drops.push(x, y, z, x + 0.06, y - 0.48, z + 0.08);
  }
  rainGeo.setAttribute('position', new THREE.Float32BufferAttribute(drops, 3));
  const rain = new THREE.LineSegments(
    rainGeo,
    new THREE.LineBasicMaterial({
      transparent: true,
      opacity: 0.24,
      color: 0xaabfd4,
      depthWrite: false,
    }),
  );
  scene.add(rain);
  return (camera, z, time, position, p) => {
    bounce.position.copy(position);
    bounce.position.y += 0.42;
    bounce.position.z += 0.42;
    bounce.color.setHex(p.superTime ? 0xffb636 : 0xff3619);
    bounce.intensity = p.superTime ? (p.dash ? 3.9 : 1.85) : p.kick ? 1.6 : p.boost ? 0.67 : 0;
    air(-z);
    const fade = THREE.MathUtils.smoothstep(-z, 950, 1120);
    const sector = (start, end) =>
      THREE.MathUtils.smoothstep(-z, start - 140, start) *
      (1 - THREE.MathUtils.smoothstep(-z, end - 140, end));
    const water = sector(710, 1510),
      iron = sector(155, 370);
    scene.fog.color
      .copy(evening)
      .lerp(harbor, water)
      .lerp(factory, iron * 0.63)
      .lerp(storm, fade);
    rim.intensity = 1.22 + water * 0.32 + fade * 0.65;
    scene.fog.density = 0.0108 + 0.002 * water + 0.007 * fade;
    const tunnel=THREE.MathUtils.smoothstep(-z,154,175)*(1-THREE.MathUtils.smoothstep(-z,347,370));
 sun.intensity=(1.89-fade*.88)*(1-.65*tunnel);
    rain.visible = fade > 0;
    rain.position.set(camera.position.x, -(time * 11) % 11, z);
    rain.material.opacity = 0.16 * fade;
    // Two lights follow the nearest illuminated section of the highway.
    lamps.forEach((lamp, i) => {
      lamp.position.set(roadCenter(-z) + (i ? 5 : -5), 3.7, z + 1.5);
      lamp.intensity = tunnel*(4+3*Math.cos(z*.63))+CONFIG.city.lamp + 0.8 * Math.cos((z * Math.PI) / 19 + i);
    });
    sky.position.copy(camera.position);
    // A small moving shadow volume preserves detail along the full track.
    const center = z - 8;
    const x = roadCenter(-z);
    sun.position.set(x - 26, 46, center + 18);
    sun.target.position.set(x, 0, center);
  };
}
