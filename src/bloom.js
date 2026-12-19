import { CONFIG } from './config.js';
import * as THREE from 'three';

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
    varying vec2 v;uniform sampler2D frame,bright;uniform float clock,speed,control,snap;
    void main(){
      vec3 color=texture2D(frame,v).rgb;
      color+=${CONFIG.bloom.strength}*.5*(textureLod(bright,v,1.5).rgb+textureLod(bright,v,3.5).rgb);
      vec2 p=v-.5;float r=length(p);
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
      color+=snap*vec3(.48,.075,.018)*smoothstep(.15,.65,r);
      color=max(vec3(0.),color-vec3(.003,.003,.002));
 color*=vec3(1.06,1.03,1.08);
 color=mix(vec3(dot(color,vec3(.21,.72,.07))),color,1.1);
 color=max(vec3(0.),color);
 color=pow(color,vec3(1.075));
 color=color*(1.+.22*color)/(1.+.74*color);
 color*=1.-.55*smoothstep(.20,.73,r);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), threshold);
  quad.frustumCulled = false;
  const size = new THREE.Vector2();
  return (scene, view, time, speed, control, snap) => {
    renderer.getDrawingBufferSize(size);
    full.setSize(size.x, size.y);
    lights.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4));
    uniforms.clock.value = time;
    uniforms.speed.value = speed;
    uniforms.control.value = Math.min(1, control * 4);
    uniforms.snap.value = snap;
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
