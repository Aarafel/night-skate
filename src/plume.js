// The Chaos energy behind Shadow. It remembers where his body was and draws
// four stacked ribbons through those points. Seen together they look like a volume.
import * as THREE from 'three';
const POINTS = 56;
const LAYERS = [
  { y: 0.2, width: 0.95, alpha: 0.5 },
  { y: 0.5, width: 0.85, alpha: 0.6 },
  { y: 0.85, width: 0.7, alpha: 0.5 },
  { y: 1.2, width: 0.5, alpha: 0.35 },
];
export function createPlume(scene) {
  const uniforms = { clock: { value: 0 }, heat: { value: 0 }, golden: { value: 0 } };
  const layers = LAYERS.map((layer, i) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1, 1, POINTS - 1),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { ...uniforms, seed: { value: i * 3.7 }, alpha: { value: layer.alpha } },
        vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec2 v;uniform float clock,heat,golden,seed,alpha;
        float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
        void main(){
          float age=1.-v.y, x=v.x*2.-1.;
          // Flames: noise that streams backwards and breaks up with age.
          vec2 q=vec2(x*2.2+seed,age*7.-clock*11.);
          float n=noise(q)*.6+noise(q*2.3)*.4;
          float body=(1.-smoothstep(.15,1.,abs(x)+.35*(n-.5)))*smoothstep(age*.75,age*.75+.5,n+.3);
          // Lightning: a thin bright line along a path bent by noise.
          float bend=(noise(vec2(age*9.-clock*14.,seed))-.5)*1.5*(.25+age);
          float bolt=exp(-abs(x-bend)*26.)+.5*exp(-abs(x+bend*.7)*34.);
          vec3 red=mix(vec3(.75,.02,.01),vec3(1.5,.42,.08),n*n*1.4);
          vec3 gold=mix(vec3(1.,.4,.03),vec3(1.5,1.15,.5),n*n*1.4);
          vec3 c=mix(red,gold,golden)*body+mix(vec3(1.7,.75,.35),vec3(1.4,1.6,1.8),golden)*bolt;
          float fade=smoothstep(0.,.07,age)*(1.-smoothstep(.35,1.,age));
          gl_FragColor=vec4(c,alpha*heat*fade);
        }`,
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    scene.add(mesh);
    return { ...layer, mesh };
  });
  const path = [];
  return {
    clear: () => (path.length = 0),
    // heat: 0 calm to 1 full. The life of a point sets the length of the trail.
    update(p, t, heat, golden) {
      const life = 0.1 + 0.24 * heat;
      path.unshift({ x: p.x, y: p.y, z: -p.s, t });
      while (path.length > POINTS || (path.length && t - path.at(-1).t > life)) path.pop();
      uniforms.clock.value = t;
      uniforms.heat.value = heat;
      uniforms.golden.value = golden ? 1 : 0;
      for (const { mesh, y, width } of layers) {
        mesh.visible = heat > 0.02 && path.length > 2;
        if (!mesh.visible) continue;
        const { position, uv } = mesh.geometry.attributes;
        path.forEach((q, j) => {
          const age = (t - q.t) / life,
            w = width * (0.35 + 0.9 * age);
          for (let k = 0; k < 2; k++) {
            position.setXYZ(j * 2 + k, q.x + (k ? w : -w), q.y + y * (1 - 0.35 * age), q.z + 0.25);
            uv.setXY(j * 2 + k, k, 1 - age);
          }
        });
        mesh.geometry.setDrawRange(0, 6 * (path.length - 1));
        position.needsUpdate = uv.needsUpdate = true;
      }
    },
  };
}
