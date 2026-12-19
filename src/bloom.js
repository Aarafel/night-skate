import { CONFIG } from './config.js';
import * as THREE from 'three';
import { mood, sunDirection } from './mood.js';

// Extract bright pixels at quarter resolution and blur their mip levels.
// Composite in linear color before the final conversion to the display.
export function createBloom(renderer) {
  const full = new THREE.WebGLRenderTarget(1, 1, { type:renderer.extensions.has("EXT_color_buffer_float")?THREE.HalfFloatType:THREE.UnsignedByteType,samples: CONFIG.samples });
  const lights = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vertexShader = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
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
    fragmentShader: `
    varying vec2 v; uniform sampler2D frame;
    void main(){
      vec3 c=texture2D(frame,v).rgb;
      float mask=max(min(c.b,c.g)-c.r,c.r-c.b);
      gl_FragColor=vec4(c*(.8+.2*smoothstep(.22,.58,mask))*smoothstep(${CONFIG.bloom.threshold},1.,max(c.r,c.b)),1.);
    }`,
  });
  const mix = new THREE.ShaderMaterial({
    vertexShader,
    uniforms,
    fragmentShader: `
    varying vec2 v;uniform sampler2D frame,bright;uniform float clock,speed,control,snap,rays,dark;uniform vec2 sun;uniform vec3 rayTint;
    float grain(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
    void main(){
      vec3 color=texture2D(frame,v).rgb;
      color+=${CONFIG.bloom.strength}*.5*(textureLod(bright,v,1.5).rgb+textureLod(bright,v,3.5).rgb);
      // Light shafts: walk from this pixel towards the moon and add up the light on the way.
      // Pylons and bosses that cover the moon leave dark gaps, which look like beams in fog.
      if(rays>0.){
        vec2 stepTo=(sun-v)/26.;
        vec2 at=v+stepTo*grain(v+fract(clock));
        vec3 shaft=vec3(0.);float weight=1.;
        for(int i=0;i<26;i++){shaft+=textureLod(bright,at,1.).rgb*weight;weight*=.955;at+=stepTo;}
        color+=rays*shaft*rayTint*.085;
      }
      vec2 p=v-.5;float r=length(p);
      // High speed stretches the edges of the picture away from the centre.
      float stretch=smoothstep(.5,1.,speed)*smoothstep(.2,.62,r);
      if(stretch>0.){
        vec3 sum=vec3(0.);
        for(int i=0;i<8;i++)sum+=texture2D(frame,v-p*stretch*.16*(float(i)+grain(v+fract(clock)))/8.).rgb;
        color=mix(color,sum/8.,stretch);
      }
      float edge=smoothstep(${CONFIG.speed.edge},.5,max(abs(p.x),abs(p.y)));
      if(speed>0. && edge>0.){
        float a=atan(p.y,p.x)*float(${CONFIG.speed.rays});
        float ray=pow(max(0.,cos(a)),280.);
        vec2 delta=p*speed*${CONFIG.speed.blur};
        color+=edge*.13*(texture2D(frame,v+delta).rgb+texture2D(frame,v-delta).rgb-2.*color);
        color+=vec3(.38,.7,1.)*ray*edge*speed*${CONFIG.speed.intensity}*(.5+.5*sin(34.*r-clock*16.+a));
      }
      float luminance=dot(color,vec3(.2126,.7152,.0722));
      // Preserve warm highlights against the cold time-control grade.
 float gold=smoothstep(.04,.29,color.r-color.b)*smoothstep(.06,.44,color.g);
 color=mix(color,luminance*vec3(.58,.86,1.1),control*.88*(1.-gold));
 color+=control*.12*(texture2D(frame,v+p*.012*sin(clock*26.+16.*r)).rgb-color)*smoothstep(.18,.55,r);
      // Chaos Blast: only the bright light stays visible.
      color*=mix(1.,.16+.9*smoothstep(.35,1.,max(color.r,color.g)),dark);
      color+=snap*vec3(.48,.075,.018)*smoothstep(.15,.65,r);
      color=max(vec3(0.),color-vec3(.003,.003,.002));
 color*=vec3(1.06,1.03,1.08);
 color=mix(vec3(dot(color,vec3(.21,.72,.07))),color,1.1);
 color=max(vec3(0.),color);
 color=pow(color,vec3(1.075));
 color=color*(1.+.22*color)/(1.+.74*color);
 color*=1.-.42*smoothstep(.25,.75,r);
      gl_FragColor=vec4(color,1.);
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
