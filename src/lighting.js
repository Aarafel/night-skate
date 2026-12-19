// Lights, sky, rain, embers and the soft light cones under the street lamps.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { roundness } from './tunnel.js';
import { mood, sunDirection } from './mood.js';
import { randomSource } from './random.js';

function makeSky(scene) {
  const uniforms = {
    horizon: { value: mood.horizon }, zenith: { value: mood.zenith }, disc: { value: mood.disc },
    ray: { value: mood.ray }, sun: { value: sunDirection }, size: { value: 1 }, dark: { value: 0 }, clock: { value: 0 }, land: { value: 0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(190, 40, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec3 direction;
      void main(){ direction=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 direction;
      uniform vec3 horizon,zenith,disc,ray,sun; uniform float size,dark,clock,land;
      float hash(vec2 i){return fract(sin(dot(i,vec2(23.1,78.9)))*43758.54);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){
        vec3 dir=normalize(direction);
        float h=max(0.,dir.y);
        vec3 c=mix(horizon*.55,zenith,smoothstep(0.,.42,h));
        // Clouds: three layers of noise, drifting.
        vec2 p=dir.xz/max(.06,h)*vec2(1.6,3.)+vec2(clock*.04,clock*.1);
        float vapor=noise(p)*.58+noise(p*2.35)*.29+noise(p*5.)*.13;
        c=mix(c,horizon*.75,smoothstep(.42,.8,vapor)*smoothstep(.04,.2,h)*.7);
        // Moon or sun with a glow. During the Eclipse stage its middle goes black.
        float angle=acos(clamp(dot(dir,sun),-1.,1.));
        float r=.05*size;
        float full=1.-smoothstep(r*.97,r,angle);
        float shade=1.-smoothstep(r*.86,r*.93,angle);
        c=mix(c,disc*1.6*(1.-.12*noise(dir.xy*60.)),full);
        c=mix(c,vec3(.01,0.,.02),shade*dark);
        c+=ray*(.55*exp(-angle*7./size)+.5*exp(-max(0.,angle-r)*28./size)*(1.-shade*dark));
        // Land on the horizon for the punch through the world: mountains or pyramids.
        if(land>.01){
          float side=atan(dir.x,-dir.z);
          float up=clamp(1.-abs(land-1.),0.,1.);
          float ridge=up*(.03+.2*noise(vec2(side*4.+3.,1.))*smoothstep(.05,.5,abs(side))+.04*noise(vec2(side*19.,5.)));
          float rock=.5+.5*noise(vec2(side*40.,dir.y*60.));
          c=mix(c,mix(horizon*.42,vec3(.05,.1,.07),.45)*(.6+.6*rock),smoothstep(0.,.004,ridge-dir.y));
          float tall=clamp(land-1.,0.,1.);
          for(int i=0;i<5;i++){
            float k=float(i),at=-.95+k*.46+.1*sin(k*5.),high=tall*(.12+.13*hash(vec2(k,3.)));
            float x=(side-at)/(high*1.25+.001),edge=high*(1.-abs(x))-dir.y;
            vec3 face=x>.15*(1.-dir.y/max(high,.01))?horizon*.95:horizon*.16;
            c=mix(c,face*(.8+.2*step(.25,fract(dir.y*130.))),smoothstep(0.,.003,edge)*step(.001,tall));
          }
          // Below the horizon: calm water or sand that fades into the distance.
          c=mix(c,horizon*(.5+.5*exp(dir.y*14.))*.6,step(dir.y,0.)*min(1.,land*2.));
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  sky.renderOrder = -1;
  scene.add(sky);
  return { sky, uniforms };
}

// Cones of lit fog. The shader fades them towards the ground and the edges.
function makeLampCones(scene) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { tint: { value: mood.ray }, clock: { value: 0 } },
    vertexShader: `varying float h,depth,rim;varying vec3 w;
    void main(){ h=clamp(position.y/9.4+.5,0.,1.); vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.); w=wp.xyz; vec4 e=viewMatrix*wp; depth=-e.z;
      vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*normal); rim=abs(dot(n,normalize(-e.xyz))); gl_Position=projectionMatrix*e; }`,
    fragmentShader: `varying float h,depth,rim;varying vec3 w;uniform vec3 tint;uniform float clock;
    void main(){
      float dust=.75+.25*sin(w.z*.7+clock*2.)*sin(w.y*2.1-clock);
      // Keep values above zero: pow() of a negative number is invalid and shows as black.
      float a=.17*pow(max(h,.001),1.6)*pow(max(rim,.001),1.6)*dust*smoothstep(1.5,9.,depth)*(1.-smoothstep(60.,115.,depth));
      gl_FragColor=vec4(tint*1.2,a);
    }`,
  });
  const cones = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 2.9, 9.4, 18, 1, true), material, 12);
  cones.frustumCulled = false;
  scene.add(cones);
  const m = new THREE.Matrix4();
  return (s, t) => {
    cones.visible = mood.land < 0.3; // No lamps in the mountains.
    material.uniforms.clock.value = t;
    for (let i = 0; i < 12; i++) {
      const z = (Math.floor(s / 25) + Math.floor(i / 2)) * 25;
      cones.setMatrixAt(i, m.makeTranslation(i % 2 ? 7.56 : -7.56, 4.8, -z));
    }
    cones.instanceMatrix.needsUpdate = true;
  };
}

function makeWeather(scene) {
  const random = randomSource(12);
  const lines = [];
  for (let i = 0; i < 900; i++) {
    const x = random() * 30 - 15, y = random() * 24, z = random() * 46 - 35;
    lines.push(x, y, z, x + 0.05, y - 0.55, z + 0.5);
  }
  const rainShape = new THREE.BufferGeometry();
  rainShape.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  const rain = new THREE.LineSegments(
    rainShape,
    new THREE.LineBasicMaterial({ transparent: true, color: 0xb5d5ea, depthWrite: false }),
  );
  rain.frustumCulled = false;
  const embers = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.035),
    new THREE.MeshBasicMaterial({ color: 0xff7a2c, fog: false }),
    130,
  );
  embers.frustumCulled = false;
  scene.add(rain, embers);
  const seeds = Array.from({ length: 130 }, () => [random(), random(), random()]);
  const o = new THREE.Object3D();
  // `open` is 1 under the sky and 0 inside the tunnel.
  return (camera, t, s, open) => {
    rain.visible = mood.rain * open > 0.02;
    rain.position.set(camera.position.x, -((t * 15) % 12), camera.position.z);
    rain.material.opacity = 0.3 * mood.rain * open;
    embers.visible = mood.ember > 0.02;
    if (!embers.visible) return;
    seeds.forEach(([a, b, c], i) => {
      const z = (c * 60 + s * 0.85) % 60;
      o.position.set(a * 26 - 13 + Math.sin(t + i), ((b * 12 + t * (1 + a)) % 12), camera.position.z - 55 + z);
      o.scale.setScalar(mood.ember * (0.5 + b));
      o.updateMatrix();
      embers.setMatrixAt(i, o.matrix);
    });
    embers.instanceMatrix.needsUpdate = true;
  };
}

export function setupLighting(scene) {
  scene.fog = new THREE.FogExp2(0x1b395c, 0.011);
  const ambient = new THREE.HemisphereLight(0xafcfff, 0x92a6bf, CONFIG.city.fill);
  const moon = new THREE.DirectionalLight(0xc1d9ff, 2.1);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  Object.assign(moon.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 120 });
  moon.shadow.normalBias = 0.015;
  moon.shadow.bias = -0.00025;
  // A light from ahead draws a bright outline on everybody.
  const rim = new THREE.DirectionalLight(0xffffff, 1.6);
  const bounce = new THREE.PointLight(0xff431e, 0, 6, 2);
  scene.add(ambient, moon, moon.target, rim, rim.target, bounce);
  const { sky, uniforms } = makeSky(scene);
  const cones = makeLampCones(scene),
    weather = makeWeather(scene);
  return (camera, p, t, heat, golden) => {
    const z = -p.s;
    scene.fog.color.copy(mood.fog);
    scene.fog.density = 0.0105;
    ambient.color.copy(mood.ray).lerp(mood.tint, 0.6);
    rim.color.copy(mood.disc);
    rim.position.set(p.x + 4, 5, z - 9);
    rim.target.position.set(p.x, 1, z);
    moon.position.set(p.x - 26, 46, z + 10);
    moon.target.position.set(p.x, 0, z - 8);
    bounce.position.set(p.x, p.y + 0.45, z + 0.5);
    bounce.color.setHex(golden ? 0xffb636 : 0xff3619);
    bounce.intensity = 3.2 * heat;
    sky.position.copy(camera.position);
    uniforms.size.value = mood.size;
    uniforms.dark.value = mood.dark;
    uniforms.land.value = mood.land;
    uniforms.clock.value = t;
    cones(p.s, t);
    weather(camera, t, p.s, 1 - roundness(p, p.s + 6));
  };
}
