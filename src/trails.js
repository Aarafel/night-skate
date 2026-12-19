import { CONFIG } from './config.js';
import * as THREE from 'three';
const floorAt = () => 0; // The bridge is flat.

// Store each heel's contact path in world space. A lifted boot leaves its old
// mark on the road instead of pulling the ribbon up through the character.
export function createTrails(scene) {
  const capacity = 64;
  const tracks = [-1, 1].map((side) => {
    const geometry = new THREE.PlaneGeometry(1, 1, 1, capacity - 1);
    const positions = geometry.attributes.position;
    positions.setUsage(THREE.DynamicDrawUsage);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        tint: { value: new THREE.Color() },
        power: { value: 1 },
        clock: { value: 0 },
        ember: { value: false },
      },
      vertexShader: `
        varying vec2 v;
        void main(){
          v=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 v;
        uniform vec3 tint;
        uniform float power,clock;
        uniform bool ember;
        void main(){
          if(ember){
            // A warm core and two softer, broken filaments spread out as
            // the heel print ages. Fade the entire ribbon at its far end.
            float age=1.-v.y;
            float x=v.x*2.-1.;
            float wave=age*13.-clock*9.;
            float centre=.14*age*sin(wave);
            float dist=abs(x-centre);
            float core=1.-smoothstep(.01,.115,dist);
            float mist=exp(-6.*dist*dist);
            float split=.11+.33*age;
            float a=abs(x-split-.12*sin(wave+1.8));
            float b=abs(x+split-.09*cos(wave*1.3));
            float strands=(1.-smoothstep(.0,.062,min(a,b)))*(.64+.36*sin(wave*1.7));
            vec3 hot=tint.r>.5?mix(vec3(1.,.49,.065),vec3(1.,.95,.75),core):mix(vec3(1.,.015,.002),vec3(1.,.46,.06),core);
            gl_FragColor=vec4(hot,power*pow(v.y,1.35)*(.43*mist+.63*core+.55*strands));
          }else{
          float edge=abs(2.*v.x-1.);
          float core=1.-smoothstep(.0,.20,edge);
          float halo=pow(1.-edge,2.);
          vec3 color=mix(tint,vec3(1.),.76*core);
          gl_FragColor=vec4(color, power*v.y*(.55*core+.86*halo));
          }
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 2;
    scene.add(mesh);
    return { mesh, side, points: [], heel: new THREE.Vector3() };
  });
  let previous;
  function clear() {
    for (const track of tracks) {
      track.points.length = 0;
      track.mesh.visible = false;
    }
  }
  function update(actor, p, t) {
    if (previous !== actor) clear();
    previous = actor;
    const ball = actor.spinBall?.visible;
    const airborne = actor.skates && !p.grounded;
    const life = actor.skates
      ? airborne
        ? 0.215
        : CONFIG.shadow.jetLife * (1 + 1.6 * p.heat)
      : p.boost
        ? 0.23
        : 0.115;
    tracks.forEach(({ mesh, side, points, heel }, i) => {
      const { geometry, material } = mesh;
      const { position, uv } = geometry.attributes;
      if (ball)
        heel
          .set(side * (airborne ? 0.22 : 0.17), airborne ? 0.45 : 0.05, airborne ? -0.46 : -0.24)
          .applyMatrix4(actor.root.matrixWorld);
      else actor.heels[i].getWorldPosition(heel);
      const y = airborne ? heel.y : floorAt(heel.x, -heel.z) + 0.044;
      if (
        airborne ||
        (p.grounded &&
          p.moving &&
          heel.y - y < (actor.skates ? 0.165 : 0.296) &&
          Math.abs(y - p.y) < 0.25)
      ) {
        const head = points[0];
        if (
          head &&
          (head.airborne !== airborne ||
            Math.abs(head.y - y) > (airborne ? 1.35 : 0.5) ||
            t - head.t > 0.1 ||
            Math.abs(head.x - heel.x) + Math.abs(head.z - heel.z) > 4)
        )
          points.length = 0;
        if (!points.length || t > points[0].t)
          points.unshift({ x: heel.x, y, z: heel.z, t, angle: p.yaw, airborne });
      }
      while (points.length && (points.length > capacity || t - points.at(-1).t > life)) points.pop();
      mesh.visible = points.length > 1;
      if (!mesh.visible) return;
      material.uniforms.ember.value = actor.skates;
      material.uniforms.clock.value = t + side * 0.15;
      material.uniforms.tint.value.setHex(p.superTime ? 0xffca51 : 0x008cff);
      material.uniforms.power.value = p.boost ? 1 : actor.skates ? 0.91 : 0.68;
      points.forEach((point, j) => {
        const strength = 1 - (t - point.t) / life;
        const width = actor.skates
          ? (point.airborne ? 0.24 : p.boost ? 0.4 : 0.295) * (1.22 - 0.32 * strength)
          : (p.boost ? 0.35 : 0.21) * (0.3 + 0.7 * strength);
        for (let k = 0; k < 2; k++) {
          const offset = k ? width : -width;
          position.setXYZ(
            j * 2 + k,
            point.x + offset * Math.cos(point.angle),
            point.y,
            point.z - offset * Math.sin(point.angle),
          );
          uv.setXY(j * 2 + k, k, strength);
        }
      });
      geometry.setDrawRange(0, 6 * (points.length - 1));
      position.needsUpdate = uv.needsUpdate = true;
    });
  }
  return { clear, update };
}
