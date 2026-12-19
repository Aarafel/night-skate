import * as T from 'three';
import { randomSource, glowMap } from './textures.js';
import { mood } from './mood.js';
import { LANE, LANES } from './course.js';

// The city repeats every PERIOD metres. Two copies leapfrog ahead of the player,
// so the bridge never ends.
const PERIOD = 2700;
const HALF = 9.85; // Half the road width, up to the kerb.
const WIDER = 2; // How far everything beside the road moved out from the first design.
export function bridge(scene) {
  const city = new T.Group();
  const rng = randomSource(904),
    V = T.Vector3,
    one = new V(0, 1, 0);
  const towers = [],
    boxes = [],
    obj = new T.Object3D();
  function box(x, y, z, w, h, d, c, q) {
    obj.position.set(x + Math.sign(x) * WIDER, y, z);
    obj.scale.set(w, h, d);
    obj.quaternion.identity();
    if (q) obj.quaternion.copy(q);
    obj.updateMatrix();
    boxes.push([obj.matrix.clone(), new T.Color(c)]);
  }
  function brace(start, end, r, c) {
    const a = new V(...start),
      b = new V(...end),
      v = b.clone().sub(a);
    box(
      ...a.lerp(b, 0.5).toArray(),
      r,
      v.length(),
      r,
      c,
      new T.Quaternion().setFromUnitVectors(one, v.normalize()),
    );
  }
  const glass = new T.MeshBasicMaterial();
  const atlas = document.createElement('canvas');
  atlas.width = 1024;
  atlas.height = 2048;
  const g = atlas.getContext('2d');
  g.fillStyle = '#080f1e';
  g.fillRect(0, 0, 1024, 2048);
  for (let y = 0; y < 2048; y += 32) {
    const band = rng();
    for (let x = 0; x < 1024; x += 16) {
      const warm = rng() < 0.38,
        lit = rng() < band * 0.33;
      g.fillStyle = lit ? (warm ? '#ffc497' : '#a6dfff') : rng() < 0.5 ? '#172942' : '#112138';
      g.globalAlpha = lit ? 0.22 + rng() * 0.55 : 1;
      g.fillRect(x + 1, y + 1, 14, 23);
      g.fillStyle = '#071227';
      g.fillRect(x + 1, y + 16, 14, 8);
      g.fillRect(x + 1, y + 1, 14, rng() * 12);
      g.globalAlpha = 1;
      g.fillStyle = '#304464';
      g.fillRect(x, y + 25, 16, 1);
    }
  }
  glass.map = new T.CanvasTexture(atlas);
  glass.map.colorSpace = T.SRGBColorSpace;
  glass.map.anisotropy = 8;
  // Spillway barriers and paired amber beacons mark the floodplain.
  for (let z = -1010; z > -1690; z -= 18)
    for (const side of [-1, 1]) {
      box(side * 8.12, 1, z, 0.56, 2, 1.1, 0x304860);
      box(side * 8.12, 2, z, 0.3, 0.22, 0.6, 0xffbb55);
      box(side * 8.15, 0.55, z, 0.54, 0.15, 17.8, 0x779aaa);
    }
  const geom = new T.BoxGeometry();
  for (let side of [-1, 1]) {
    for (let row = 0; row < 3; row++)
      for (let z = 0; z > -PERIOD + 20; z -= 22 + rng() * 29) {
        const w = 10 + rng() * 21,
          h = 18 + rng() * 75 + row * 14,
          x = side * (32 + rng() * 18 + row * 31),
          d = 12 + rng() * 20;
        towers.push([x + side * WIDER, h / 2 - 17, z, w, h, d]);
        box(x, h - 17, z, w + 0.35, 0.58, d + 0.5, 0x34425c);
        box(x, h - 15.8, z, w * 0.5, 2, d * 0.6, 0x131c31);
        if (rng() < 0.65) {
          box(x, h - 12, z, 0.17, 9, 0.17, 0x293954);
          box(x, h - 7.5, z, 0.4, 0.38, 0.4, 0xff3414);
        }
        if (row === 0) {
          for (let j = -2; j <= 2; j++)
            box(x - (side * w) / 2, h / 2 - 17, z + j * d * 0.25, 0.28, h, 0.23, 0x101931);
        }
      }
    for (let z = 0; z > -PERIOD; z -= 5) {
      const x = side * 8.36;
      box(x, 0.33, z, 0.48, 0.7, 4.96, 0x233047);
      box(x, 0.72, z, 0.58, 0.09, 4.98, 0x425774);
      box(x - side * 0.26, 0.22, z, 0.05, 0.045, 4.85, 0x6ddaff);
      box(x, 0.95, z, 0.12, 0.62, 0.14, 0x394256);
      box(x, 1.21, z, 0.13, 0.11, 5.05, 0x69829f);
      box(x - side * 0.28, 0.58, z, 0.03, 0.09, 0.32, 0xffcb80);
      if (z % 25 === 0) {
        box(x, 4.6, z, 0.14, 8.1, 0.14, 0x29394e);
        brace([x, 8.6, z], [x - side * 2.4, 9.5, z], 0.14, 0x455d74);
        box(x - side * 2.8, 9.5, z, 1.45, 0.11, 0.44, 0xfff5da);
      }
    }
    for (const z of Array.from({ length: 27 }, (_, i) => -55 - i * 100)) {
      const x = side * 9.7;
      brace([x, -4, z], [x * 0.74, 24, z], 1.45, 0x475874);
      brace([x - side * 0.85, 0.1, z], [x * 0.74 - side * 0.85, 24, z], 0.09, 0x87e3fc);
      box(x * 0.74, 24, z, 0.4, 0.44, 0.4, 0xff4821);
      for (let j = 1; j <= 10; j++)
        for (const dir of [1, -1]) {
          brace([x * 0.8, 21 - j * 0.6, z], [side * 8.85, 0.55, z + dir * (3 + j * 4)], 0.093, 0x54698a);
        }
      if (side === 1) box(0, 20, z, 19, 1.25, 1.4, 0x495879);
    }
  }
  // Instancing: the graphics card draws many copies of one box in a single call.
  // Sorting by distance keeps every group short, so groups behind us are skipped.
  function instanced(items, material, size, place) {
    for (let start = 0; start < items.length; start += size) {
      const group = items.slice(start, start + size);
      const mesh = new T.InstancedMesh(geom, material, group.length);
      group.forEach((item, i) => place(mesh, item, i));
      mesh.computeBoundingSphere();
      city.add(mesh);
    }
  }
  towers.sort((a, b) => b[2] - a[2]);
  boxes.sort((a, b) => b[0].elements[14] - a[0].elements[14]);
  instanced(towers, glass, 16, (mesh, [x, y, z, w, h, d], i) => {
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    obj.quaternion.identity();
    obj.updateMatrix();
    mesh.setMatrixAt(i, obj.matrix);
  });
  const structural = new T.MeshBasicMaterial();
  instanced(boxes, structural, 260, (mesh, [matrix, color], i) => {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color);
  });
  // The glow around the street lamps: flat squares that the shader turns to the camera.
  const lampSpots = [];
  for (let z = 0; z > -PERIOD; z -= 25) for (const side of [-1, 1]) lampSpots.push([side * (5.56 + WIDER), 9.46, z]);
  const lampGlow = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { map: { value: glowMap() } },
    vertexShader: `varying vec2 at;
    void main(){
      at = uv;
      vec4 eye = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
      eye.xy += position.xy;
      gl_Position = projectionMatrix * eye;
    }`,
    fragmentShader: `varying vec2 at; uniform sampler2D map;
    void main(){ gl_FragColor = vec4(vec3(.4, .7, 1.) * texture2D(map, at).rgb, .4 * texture2D(map, at).a); }`,
  });
  const lampShape = new T.PlaneGeometry(5, 2.2);
  for (let start = 0; start < lampSpots.length; start += 24) {
    const spots = lampSpots.slice(start, start + 24);
    const mesh = new T.InstancedMesh(lampShape, lampGlow, spots.length);
    spots.forEach((at, i) => mesh.setMatrixAt(i, obj.matrix.makeTranslation(...at)));
    mesh.computeBoundingSphere();
    city.add(mesh);
  }
  const copy = city.clone();
  scene.add(city, copy);
  // Reflect the actors, skyline and lamps from below the road into a mipmapped wet surface.
  const buffer = new T.WebGLRenderTarget(960, 540, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const mirror = new T.PerspectiveCamera(),
    dir = new V();
  const uniforms = {
    city: { value: buffer.texture },
    clock: { value: 0 },

    project: { value: new T.Matrix4() },
    feet: { value: new V() },
    hot: { value: 0 },
    heat: { value: 0 },
    lane: { value: 0 },
    flood: { value: 0 },
    haze: { value: mood.fog },
    neon: { value: mood.neon },
    sky: { value: mood.ray },
  };
  const road = new T.Mesh(
    new T.PlaneGeometry(HALF * 2 + 0.6, 700),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `uniform mat4 project; varying vec4 mirrored; varying vec3 world;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.);
        world = w.xyz;
        mirrored = project * w; // Where this point is in the mirror picture.
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
      fragmentShader: `uniform sampler2D city;
      uniform float clock, hot, flood, heat, lane;
      uniform vec3 feet, haze, neon, sky;
      varying vec4 mirrored; varying vec3 world;

      float hash(vec2 p){ return fract(sin(dot(p, vec2(45.72, 95.17))) * 4789.5); }
      float noise(vec2 p){
        vec2 f = fract(p), i = floor(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
      }
      // A painted line: 1 on the line, 0 beside it.
      float stripe(float distance, float width){ return 1. - smoothstep(width, width + .03, abs(distance)); }

      void main(){
        vec2 spot = vec2(world.x, mod(world.z, ${PERIOD}.));
        vec2 behind = world.xz - feet.xz;        // Position measured from Shadow.

        // 1. Water: puddles join into one sheet as the flood rises.
        float puddle = smoothstep(.28, .72, noise(spot * vec2(1.3, .34)) * .8 + .2 * noise(spot * 3.));
        float wet = smoothstep(0., 1., flood + .5 * (puddle - .5) * sin(flood * 3.14159));
        float grain = noise(spot * 85.) - .5;
        float ripple = noise(spot * vec2(3., 12.) + clock * .8) - .5 + .4 * (noise(spot * vec2(14., 42.) - clock) - .5);
        ripple += .09 * sin(world.x * 5. + clock * 3. + sin(spot.y * 1.4));

        // 2. The V-shaped wave behind Shadow: two ridges that move apart.
        float ridge = abs(behind.x) - .34 * behind.y;
        float wave = step(0., behind.y) * exp(-ridge * ridge * 5.) * exp(-behind.y * .09)
                   * sin(behind.y * 3. - clock * 14. + abs(behind.x) * 4.);
        ripple += wet * (.25 + .55 * heat) * wave;

        // 3. Reflection: read the mirror picture, pushed around by the ripples.
        float bend = mix(grain * .004 + ripple * .005, ripple * .073, wet);
        vec2 at = mirrored.xy / mirrored.w * .5 + .5;
        vec3 reflection = textureLod(city, clamp(at + vec2(bend * .24, bend), .002, .998), mix(2.1, .6, max(wet, puddle))).rgb;
        float fresnel = pow(1. - normalize(cameraPosition - world).y, 3.); // Flat angles reflect more.

        // 4. Asphalt. The two wheel tracks in each lane are worn smooth.
        float inLane = abs(mod(world.x + ${(LANE / 2).toFixed(2)}, ${LANE.toFixed(2)}) - ${(LANE / 2).toFixed(2)});
        float worn = exp(-pow((inLane - 1.15) * 1.9, 2.));
        vec3 asphalt = vec3(.014, .027, .049) * (1. + .2 * grain - .36 * puddle + .35 * worn);
        vec3 color = mix(asphalt, vec3(.002, .023, .046), wet);
        color += reflection * (.14 + .19 * puddle + .45 * fresnel + .12 * wet + .05 * worn);

        // 5. Paint: worn dashes between the three lanes and a solid line at each side.
        float between = abs(abs(world.x) - ${(LANE / 2).toFixed(2)});
        float dashes = step(abs(fract(spot.y / 9.) - .5), .2);
        float wear = smoothstep(.2, .62, noise(spot * vec2(16., 3.)) + .25);
        float side = abs(abs(world.x) - 8.75);
        color += (1. - .6 * wet) * wear * (vec3(.55, .6, .66) * stripe(between, .055) * dashes + vec3(.42, .33, .14) * stripe(side, .06));

        // 6. Soft light along the lane Shadow is in.
        float edge = abs(abs(world.x - lane) - ${(LANE / 2).toFixed(2)});
        color += neon * exp(-edge * 5.) * smoothstep(-34., -3., behind.y) * (1. - smoothstep(0., 5., behind.y)) * .16;

        // 7. Neon light from the kerbs, and foam on the wave tops.
        float kerb = abs(abs(world.x) - ${HALF});
        color += neon * exp(-kerb * 2.5) * (.3 + grain * .15);
        color += wet * (.35 + .65 * sky) * pow(max(0., ripple * 1.65), 8.);

        // 8. Shadow's own dark patch, the fire of his shoes and the light of his trail.
        color *= 1. - .84 * exp(-dot(behind * vec2(1.4, 1.), behind * vec2(1.4, 1.)) * 1.9);
        vec3 fire = mix(vec3(.75, .1, .03), vec3(.97, .45, .02), hot);
        color += fire * exp(-abs(behind.x) * 2. - abs(behind.y) * .8) * (.29 + grain * .22);
        float streak = smoothstep(-.6, .6, behind.y) * exp(-abs(behind.x + bend * 9.) * 1.7) * exp(-max(0., behind.y) * .3);
        color += heat * streak * (.1 + wet * (.16 + 1.1 * max(0., ripple))) * fire;

        float far = smoothstep(18., 130., length(cameraPosition - world));
        gl_FragColor = vec4(mix(color, haze, far * .92), 1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  road.rotation.x = -Math.PI / 2;
  scene.add(road);
  let last = -1;
  // `inside`: deep in the tunnel the city and the mirror are hidden, so do not draw them.
  return (renderer, camera, t, body, hot, s, heat, inside, away) => {
    road.visible = !inside;
    city.visible = copy.visible = !inside && !away; // `away`: the punch rush leaves the city.
    if (inside) return;
    const lap = Math.floor((s - 60) / PERIOD);
    city.position.z = -lap * PERIOD;
    copy.position.z = -(lap + 1) * PERIOD;
    road.position.z = -s - 250;
    structural.color.copy(mood.tint);
    glass.color.copy(mood.tint);
    uniforms.flood.value = mood.water;
    uniforms.clock.value = t;

    uniforms.hot.value = hot;
    uniforms.heat.value = Math.min(1, heat);
    uniforms.feet.value.copy(body);
    const lane = LANES.reduce((best, x) => (Math.abs(x - body.x) < Math.abs(best - body.x) ? x : best));
    uniforms.lane.value += (lane - uniforms.lane.value) * 0.16;
    if (t >= last && t - last < 0.014) return;
    last = t;
    mirror.position.copy(camera.position);
    mirror.position.y *= -1;
    camera.getWorldDirection(dir);
    dir.y *= -1;
    mirror.up.copy(camera.up);
    mirror.up.y *= -1;
    mirror.lookAt(dir.add(mirror.position));
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.updateMatrixWorld();
    uniforms.project.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    road.visible = false;
    renderer.setRenderTarget(buffer);
    renderer.render(scene, mirror);
    renderer.setRenderTarget(null);
    road.visible = true;
  };
}
