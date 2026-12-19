// Picture effects after the 3D scene is drawn: glow, light shafts, speed lines and colour.
// 1. The scene goes into a texture. 2. Bright pixels are copied to a small texture.
// 3. A shader mixes both and adds the effects. This happens once for every pixel.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mood, sunDirection } from './mood.js';

export function createBloom(renderer) {
  const full = new THREE.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
    samples: CONFIG.samples,
  });
  // Mipmaps are smaller and smaller copies of a picture. Reading one works like a cheap blur.
  const lights = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vertexShader = `varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
  const uniforms = {
    frame: { value: full.texture },
    bright: { value: lights.texture },
    clock: { value: 0 },
    speed: { value: 0 },
    control: { value: 0 },
    snap: { value: 0 },
    sun: { value: new THREE.Vector2() },
    rays: { value: 0 },
    dark: { value: 0 },
    rayTint: { value: mood.ray },
  };
  const threshold = new THREE.ShaderMaterial({
    vertexShader,
    uniforms,
    fragmentShader: `varying vec2 at; uniform sampler2D frame;
    void main(){
      vec3 c = texture2D(frame, at).rgb;
      // Strong colours (neon, fire) glow a little more than white.
      float colourful = max(min(c.b, c.g) - c.r, c.r - c.b);
      float bright = smoothstep(${CONFIG.bloom.threshold}, 1., max(c.r, c.b));
      gl_FragColor = vec4(c * (.8 + .2 * smoothstep(.22, .58, colourful)) * bright, 1.);
    }`,
  });
  const mix = new THREE.ShaderMaterial({
    vertexShader,
    uniforms,
    fragmentShader: `varying vec2 at;
    uniform sampler2D frame, bright; uniform vec2 sun; uniform vec3 rayTint;
    uniform float clock, speed, control, snap, rays, dark;
    float grain(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }

    void main(){
      vec3 color = texture2D(frame, at).rgb;
      vec2 p = at - .5;                              // position measured from the middle
      float r = length(p);

      // 1. Glow: add two blurred copies of the bright pixels.
      color += ${CONFIG.bloom.strength} * .5 * (textureLod(bright, at, 1.5).rgb + textureLod(bright, at, 3.5).rgb);

      // 2. Light shafts: walk from this pixel towards the moon and add up the light on the way.
      // Pylons and bosses that cover the moon leave dark gaps, which look like beams in fog.
      if (rays > 0.) {
        vec2 stepTo = (sun - at) / 26.;
        vec2 walk = at + stepTo * grain(at + fract(clock));
        vec3 shaft = vec3(0.);
        float weight = 1.;
        for (int i = 0; i < 26; i++) {
          shaft += textureLod(bright, walk, 1.).rgb * weight;
          weight *= .955;
          walk += stepTo;
        }
        color += rays * shaft * rayTint * .085;
      }

      // 3. High speed: blur the edges of the picture away from the middle.
      float stretch = smoothstep(.5, 1., speed) * smoothstep(.2, .62, r);
      if (stretch > 0.) {
        vec3 sum = vec3(0.);
        for (int i = 0; i < 8; i++) sum += texture2D(frame, at - p * stretch * .16 * (float(i) + grain(at + fract(clock))) / 8.).rgb;
        color = mix(color, sum / 8., stretch);
      }
      // 4. Thin speed lines at the border.
      float edge = smoothstep(${CONFIG.speed.edge}, .5, max(abs(p.x), abs(p.y)));
      if (speed > 0. && edge > 0.) {
        float angle = atan(p.y, p.x) * float(${CONFIG.speed.rays});
        float line = pow(max(0., cos(angle)), 280.);
        vec2 shift = p * speed * ${CONFIG.speed.blur};
        color += edge * .13 * (texture2D(frame, at + shift).rgb + texture2D(frame, at - shift).rgb - 2. * color);
        color += vec3(.38, .7, 1.) * line * edge * speed * ${CONFIG.speed.intensity} * (.5 + .5 * sin(34. * r - clock * 16. + angle));
      }

      // 5. Chaos Control: everything turns cold and grey, only warm light keeps its colour.
      float luminance = dot(color, vec3(.2126, .7152, .0722));
      float warm = smoothstep(.04, .29, color.r - color.b) * smoothstep(.06, .44, color.g);
      color = mix(color, luminance * vec3(.58, .86, 1.1), control * .88 * (1. - warm));
      color += control * .12 * (texture2D(frame, at + p * .012 * sin(clock * 26. + 16. * r)).rgb - color) * smoothstep(.18, .55, r);

      // 6. Chaos Blast: only the bright light stays visible. Snap: red edges when a hit lands.
      color *= mix(1., .16 + .9 * smoothstep(.35, 1., max(color.r, color.g)), dark);
      color += snap * vec3(.48, .075, .018) * smoothstep(.15, .65, r);

      // 7. Final look: a little more colour and contrast, softer highlights, darker corners.
      color = max(vec3(0.), color - vec3(.003, .003, .002)) * vec3(1.06, 1.03, 1.08);
      color = max(vec3(0.), mix(vec3(dot(color, vec3(.21, .72, .07))), color, 1.1));
      color = pow(color, vec3(1.075));
      color = color * (1. + .22 * color) / (1. + .74 * color);
      color *= 1. - .42 * smoothstep(.25, .75, r);
      gl_FragColor = vec4(color, 1.);
      #include <colorspace_fragment>
    }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), threshold);
  quad.frustumCulled = false;
  const size = new THREE.Vector2(),
    toSun = new THREE.Vector3(),
    look = new THREE.Vector3();
  return (scene, view, time, speed, control, snap, dark) => {
    renderer.getDrawingBufferSize(size);
    full.setSize(size.x, size.y);
    lights.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4));
    uniforms.clock.value = time;
    uniforms.speed.value = speed;
    uniforms.control.value = Math.min(1, control * 4);
    uniforms.snap.value = snap;
    uniforms.dark.value = dark;
    // Find the moon on the screen. Fade the shafts when the camera looks away.
    toSun.copy(sunDirection).multiplyScalar(150).add(view.position).project(view);
    uniforms.sun.value.set(toSun.x * 0.5 + 0.5, toSun.y * 0.5 + 0.5);
    const facing = view.getWorldDirection(look).dot(sunDirection);
    uniforms.rays.value = mood.rays * THREE.MathUtils.smoothstep(facing, 0.35, 0.85);
    renderer.setRenderTarget(full);
    renderer.render(scene, view);
    quad.material = threshold;
    renderer.setRenderTarget(lights);
    renderer.render(quad, camera);
    quad.material = mix;
    renderer.setRenderTarget(null);
    renderer.render(quad, camera);
  };
}
