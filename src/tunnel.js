// The storm drain: a round tunnel where Shadow can skate up the walls.
// The rules still think the floor is flat (x = sideways, y = height). `onWall`
// bends that flat floor into a circle, and everything is drawn at the bent place.
import * as THREE from 'three';
import { mood } from './mood.js';
import { RADIUS } from './course.js';

export const MORPH = 30; // Metres in which the flat road turns into a circle.
const HALF_WIDTH = 8.5, // Width and height of the entrance.
  HEIGHT = 14;
const smooth = THREE.MathUtils.smoothstep;

// 0 on the flat road, 1 inside the round part.
export function roundness(p, s) {
  const t = p.tunnel;
  return t ? smooth(s, t.start, t.start + MORPH) * (1 - smooth(s, t.end - MORPH, t.end)) : 0;
}
// Bend one point. The distance x along the floor becomes an angle: angle = x / radius.
export function onWall(p, x, y, s = p.s) {
  const k = roundness(p, s);
  if (!k) return { x, y, roll: 0 };
  const angle = x / RADIUS,
    r = RADIUS - y;
  return {
    x: x + (r * Math.sin(angle) - x) * k,
    y: y + (RADIUS - r * Math.cos(angle) - y) * k,
    roll: angle * k,
  };
}

export function createTunnel(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const LENGTH = 200; // The mesh moves along with the player.
  const uniforms = {
    start: { value: 0 }, end: { value: 0 }, clock: { value: 0 },
    feet: { value: new THREE.Vector2() }, heat: { value: 0 }, golden: { value: 0 },
    neon: { value: mood.neon }, haze: { value: mood.fog },
  };
  // Each vertex stores (x along the floor, distance). The shader bends it exactly like onWall().
  const shell = new THREE.PlaneGeometry(2 * Math.PI * RADIUS, LENGTH, 72, 100);
  const wall = new THREE.Mesh(
    shell,
    new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6,
      vertexShader: `uniform float start, end; varying vec2 at; varying vec3 world; varying float k;
      void main(){
        float s = clamp(position.y - modelMatrix[3].z, start, end);
        at = vec2(position.x, s);
        k = smoothstep(start, start + ${MORPH}., s) * (1. - smoothstep(end - ${MORPH}., end, s));
        float angle = position.x / ${RADIUS}.;
        vec2 circle = vec2(${RADIUS}. * sin(angle), ${RADIUS}. - ${RADIUS}. * cos(angle));
        // The entrance: a flat floor with an arch above it.
        float over = max(0., abs(position.x) - ${HALF_WIDTH}) / (${(Math.PI * RADIUS).toFixed(3)} - ${HALF_WIDTH}) * 1.5708;
        vec2 arch = over > 0. ? vec2(sign(position.x) * ${HALF_WIDTH} * cos(over), ${HEIGHT}. * sin(over)) : vec2(position.x, 0.);
        world = vec3(mix(arch, circle, k) + vec2(0., .04 * (1. - min(1., over * 9.))), -s);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
      fragmentShader: `uniform float start, end, clock, heat, golden; uniform vec2 feet; uniform vec3 neon, haze;
      varying vec2 at; varying vec3 world; varying float k;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(45.72, 95.17))) * 4789.5); }
      float noise(vec2 p){
        vec2 f = fract(p), i = floor(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
      }
      float line(float d, float width){ return 1. - smoothstep(width, width + .04, abs(d)); }
      void main(){
        // 1. Concrete panels with dirt and dark gaps between them.
        vec2 panel = vec2(mod(at.x + 1.1, 2.2), mod(at.y, 8.));
        float gap = max(line(panel.x, .03), line(panel.y, .05));
        float dirt = noise(at * vec2(1.2, .35)) * .6 + noise(at * vec2(5., 1.4)) * .4;
        float tone = hash(floor(vec2((at.x + 1.1) / 2.2, at.y / 8.)));
        vec3 color = vec3(.05, .062, .08) * (.6 + .5 * dirt + .35 * tone) * (1. - .6 * gap);

        // 2. A ring of light every 16 metres shines on the concrete and on the wet floor.
        float ring = abs(mod(at.y + 8., 16.) - 8.);
        float wet = smoothstep(.35, .7, noise(at * vec2(.8, .2) + 3.)) + (1. - smoothstep(1., 4.5, abs(at.x)));
        float ripple = noise(at * vec2(3., 9.) + clock * vec2(.4, 2.)) - .5;
        color += neon * (exp(-ring * 1.1) * .55 + exp(-ring * .28) * .13 + wet * .3 * exp(-abs(ring + ripple * 3.) * .6));
        // Two warm light strips along the ceiling.
        float strip = abs(abs(at.x) - 16.6);
        color += vec3(1.25, .62, .22) * (line(strip, .09) * step(.25, fract(at.y / 5.)) + .16 * exp(-strip * .9));

        // 3. Glowing lane lines, also up on the walls.
        float lane = abs(mod(at.x, 5.6) - 2.8);
        color += neon * line(lane, .035) * step(.45, fract(at.y / 6.)) * .75 * step(abs(at.x), 15.);

        // 4. Shadow's dark patch, the fire of his shoes and the light of his trail.
        float across = at.x - feet.x;
        across -= ${(2 * Math.PI * RADIUS).toFixed(4)} * floor(across / ${(2 * Math.PI * RADIUS).toFixed(4)} + .5); // the short way round
        vec2 d = vec2(across, feet.y - at.y);       // d.y grows behind him
        color *= 1. - .8 * exp(-dot(d * vec2(1.4, 1.), d * vec2(1.4, 1.)) * 1.9);
        vec3 fire = mix(vec3(.8, .12, .04), vec3(1., .55, .08), golden);
        color += fire * (.35 * exp(-abs(d.x) * 2. - abs(d.y) * .8)
               + heat * .4 * smoothstep(-.6, .6, d.y) * exp(-abs(d.x + ripple) * 1.5 - max(0., d.y) * .25));

        float far = smoothstep(30., 150., length(cameraPosition - world));
        gl_FragColor = vec4(mix(color, haze * .8, far), 1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  wall.frustumCulled = false;
  group.add(wall);

  // Steel ribs that carry the rings of light.
  const ribs = new THREE.InstancedMesh(
    new THREE.TorusGeometry(RADIUS - 0.02, 0.1, 6, 72),
    new THREE.MeshBasicMaterial({ fog: false }),
    14,
  );
  ribs.frustumCulled = false;
  group.add(ribs);

  // The concrete front around the entrance, with a glowing edge.
  const outside = new THREE.Shape([[-60, -20], [60, -20], [60, 34], [-60, 34]].map(([x, y]) => new THREE.Vector2(x, y)));
  const arch = (grow) => {
    const points = [];
    for (let i = 0; i <= 40; i++) {
      const a = (Math.PI * i) / 40;
      points.push(new THREE.Vector2((HALF_WIDTH + grow) * Math.cos(a), (HEIGHT + grow) * Math.sin(a)));
    }
    return points;
  };
  outside.holes.push(new THREE.Path(arch(0)));
  const front = new THREE.Mesh(
    new THREE.ShapeGeometry(outside),
    new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide,
      vertexShader: `varying vec3 world; void main(){ vec4 w = modelMatrix * vec4(position, 1.); world = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 neon, haze; varying vec3 world;
      void main(){
        float edge = length(world.xy / vec2(${HALF_WIDTH}, ${HEIGHT}.)) - 1.; // 0 on the edge of the arch
        vec2 block = step(.03, fract(world.xy / vec2(4., 2.)));
        vec3 color = vec3(.045, .055, .075) * (.75 + .25 * block.x * block.y);
        color += neon * (exp(-edge * 5.) * .5 + 1.6 * (1. - smoothstep(.02, .035, edge)));
        gl_FragColor = vec4(mix(color, haze, .75 * smoothstep(30., 170., length(cameraPosition - world))), 1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  group.add(front);

  const place = new THREE.Object3D(),
    tint = new THREE.Color();
  return (p, t, body, heat, golden) => {
    const tunnel = p.tunnel;
    group.visible = !!tunnel && p.s > tunnel.start - 230 && p.s < tunnel.end + 12;
    if (!group.visible) return false;
    uniforms.start.value = tunnel.start;
    uniforms.end.value = tunnel.end;
    uniforms.clock.value = t % 100;
    uniforms.feet.value.set(p.x, p.s);
    uniforms.heat.value = Math.min(1, heat);
    uniforms.golden.value = golden ? 1 : 0;
    // Move in whole steps of 2 metres, so the mesh does not shimmer.
    wall.position.z = -(Math.floor(p.s / 2) * 2 + LENGTH / 2 - 14);
    front.position.z = -tunnel.start;
    front.visible = p.s < tunnel.start + 2;
    ribs.count = 0;
    for (let s = Math.ceil((p.s - 10) / 16) * 16; s < p.s + 190 && ribs.count < 14; s += 16) {
      if (s < tunnel.start + MORPH || s > tunnel.end - MORPH) continue;
      place.position.set(0, RADIUS, -s);
      place.updateMatrix();
      ribs.setMatrixAt(ribs.count, place.matrix);
      ribs.setColorAt(ribs.count++, tint.copy(mood.neon).multiplyScalar(1.5 * (1 - 0.8 * smooth(s - p.s, 40, 170))));
    }
    ribs.instanceMatrix.needsUpdate = true;
    if (ribs.instanceColor) ribs.instanceColor.needsUpdate = true;
    return p.s > tunnel.start + 14 && p.s < tunnel.end - 150; // Completely inside: the city is hidden.
  };
}
