// The chaos trail: burning streams that start on Shadow's hands, shoes, quills
// and back. JavaScript only stores where those points were in the last third of
// a second. The graphics card builds, bends and colours the streams.
import * as THREE from 'three';

const STEPS = 24; // Points along one stream.
const SECONDS = 0.32; // How far back in time the end of a stream looks.

export function createChaosTrail(scene, streams, violet = 0) {
  // One texture row per stream, one column per moment: x, y and the offset in z.
  const data = new Float32Array(STEPS * streams.length * 4);
  const history = new THREE.DataTexture(data, STEPS, streams.length, THREE.RGBAFormat, THREE.FloatType);

  const corners = [], index = [];
  streams.forEach((stream, row) => {
    for (let i = 0; i < STEPS; i++) {
      const at = corners.length / 3;
      corners.push(i, row, -1, i, row, 1);
      if (i < STEPS - 1) index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)); // step, stream, side
  geometry.setAttribute('shape', new THREE.Float32BufferAttribute(streams.flatMap((s) => Array(STEPS * 2).fill([s.width, s.from]).flat()), 2));
  geometry.setIndex(index);

  const uniforms = {
    history: { value: history }, bodyZ: { value: 0 }, clock: { value: 0 },
    heat: { value: 0 }, golden: { value: 0 }, violet: { value: violet }, metres: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec2 shape; // width in metres, heat level where this stream starts to burn
      uniform sampler2D history; uniform float bodyZ, clock, heat, metres;
      varying float age, across, seed, power, depth;

      vec3 pointAt(float i){
        vec3 p = texelFetch(history, ivec2(int(clamp(i, 0., ${STEPS - 1}.)), int(position.y)), 0).xyz;
        float a = i / ${STEPS - 1}.;
        p.z += bodyZ + a * metres;
        // The streams flutter, more towards the end, and sink towards the road.
        float flutter = a * a * .3;
        p.x += flutter * sin(a * 9. - clock * 17. + position.y * 2.1);
        p.y += flutter * .6 * sin(a * 11. - clock * 21. + position.y * 3.7);
        p.y = mix(p.y, p.y * .5 + .12, a);
        return p;
      }
      void main(){
        age = position.x / ${STEPS - 1}.;
        across = position.z;
        seed = position.y * 7.3;
        power = smoothstep(shape.y, shape.y + .3, heat);
        vec4 here = viewMatrix * vec4(pointAt(position.x), 1.);
        vec4 next = viewMatrix * vec4(pointAt(position.x + 1.), 1.);
        if (position.x > ${STEPS - 2}.5) { next = here; here = viewMatrix * vec4(pointAt(position.x - 1.), 1.); }
        // Compare the direction on the screen, so the ribbon always faces the camera.
        vec2 along = next.xy / next.z - here.xy / here.z;
        vec2 sideways = normalize(vec2(-along.y, along.x) + vec2(1e-6, 0.));
        vec4 eye = position.x > ${STEPS - 2}.5 ? next : here;
        float width = shape.x * (.45 + 1.5 * age) * (1. - .55 * age * age);
        eye.xy += sideways * across * width * .5;
        depth = -eye.z;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform float clock, heat, golden, violet;
      varying float age, across, seed, power, depth;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(41.7, 289.3))) * 43758.5); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
      }
      // One bright thread that jumps from side to side.
      float thread(float offset, float speed){
        float path = noise(vec2(age * 9. - clock * speed, seed + offset)) * 2. - 1.;
        path += .35 * (noise(vec2(age * 31. - clock * speed * 1.7, seed + offset * 2.)) * 2. - 1.);
        float d = abs(across - path * .7 * smoothstep(0., .18, age));
        return exp(-d * 16.) + .35 * exp(-d * 4.);
      }
      void main(){
        float flame = noise(vec2(across * 2.2 + seed, age * 7. - clock * 13.));
        flame = flame * .65 + .35 * noise(vec2(across * 6. + seed, age * 19. - clock * 24.));
        float body = smoothstep(.25 + .45 * age, .95, flame + .35 * (1. - age)) * (1. - across * across);

        // White-hot on his body, coral, red, and cold violet smoke at the end.
        vec3 hotColor = mix(vec3(1.5, 1.05, .9), vec3(1.4, .34, .2), smoothstep(0., .16, age));
        hotColor = mix(hotColor, vec3(.95, .1, .1), smoothstep(.2, .6, age));
        hotColor = mix(hotColor, vec3(.34, .26, .85), smoothstep(.55, .95, age));
        vec3 calmColor = mix(vec3(1.2, .3, .08), vec3(.6, .03, .02), smoothstep(0., .5, age));
        vec3 color = mix(calmColor, hotColor, smoothstep(.35, .9, heat));
        vec3 gold = mix(vec3(1.5, 1.35, .95), vec3(1.15, .52, .07), smoothstep(0., .35, age));
        color = mix(color, gold, golden);
        color = mix(color, mix(vec3(1.1, .6, 1.5), vec3(.4, .06, 1.1), smoothstep(0., .45, age)), violet);

        vec3 spark = mix(vec3(1.7, .75, .5), vec3(1.3, 1.45, 1.7), golden);
        spark = mix(spark, vec3(1.1, .5, 1.7), violet);
        float threads = thread(1., 5.) + .7 * thread(5., 7.);
        vec3 light = color * body * .85 + spark * threads * .55;
        float fade = pow(max(0., 1. - age), 1.15) * smoothstep(1.2, 3.8, depth);
        gl_FragColor = vec4(light, power * fade * (.45 + .12 * heat));
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);

  const moments = []; // Newest first: { t, at: [x, y, z offset, ...] }
  const point = new THREE.Vector3();
  let lastZ = 0;
  return {
    clear: () => (moments.length = 0),
    hide: () => (mesh.visible = false),
    update(actor, t, heat, golden) {
      mesh.visible = heat > 0.02;
      if (!mesh.visible) return (moments.length = 0);
      const root = actor.root.position;
      const at = streams.flatMap(({ bone }) => {
        actor.bone(bone).getWorldPosition(point);
        return [point.x, point.y, point.z - root.z];
      });
      // After a teleport the old points are somewhere else, so start again.
      if (moments.length && Math.abs(moments[0].at[0] - at[0]) + Math.abs(root.z - lastZ) > 6) moments.length = 0;
      lastZ = root.z;
      if (!moments.length || t > moments[0].t) moments.unshift({ t, at });
      else moments[0].at = at;
      while (moments.length > 2 && moments.at(-2).t < t - SECONDS) moments.pop();
      // Read the history at evenly spaced times, so the frame rate does not matter.
      let m = 0;
      for (let i = 0; i < STEPS; i++) {
        const when = t - (SECONDS * i) / (STEPS - 1);
        while (m < moments.length - 2 && moments[m + 1].t > when) m++;
        const a = moments[m], b = moments[Math.min(m + 1, moments.length - 1)];
        const k = a.t > b.t ? Math.min(1, Math.max(0, (a.t - when) / (a.t - b.t))) : 0;
        streams.forEach((_, row) => {
          const to = (row * STEPS + i) * 4;
          for (let c = 0; c < 3; c++) data[to + c] = a.at[row * 3 + c] + (b.at[row * 3 + c] - a.at[row * 3 + c]) * k;
        });
      }
      history.needsUpdate = true;
      uniforms.bodyZ.value = root.z;
      uniforms.clock.value = t % 100;
      uniforms.heat.value = heat;
      uniforms.golden.value = golden ? 1 : 0;
      uniforms.metres.value = 1.2 + 3 * heat;
    },
  };
}
