import * as T from 'three';
import { randomSource, glowMap } from './textures.js';
export function bridge(scene) {
  const rng = randomSource(904),
    V = T.Vector3,
    one = new V(0, 1, 0);
  const boxes = [],
    obj = new T.Object3D();
  function box(x, y, z, w, h, d, c, q) {
    obj.position.set(x, y, z);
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
  // Recessed tunnel lights, service ducts and ribbed concrete bays.
  for (let z = -166; z > -362; z -= 10) {
    box(0, 10.7, z, 19, 0.65, 10, 0x162338);
    box(0, 10.16, z, 18, 0.45, 0.48, 0x37455c);
    for (const side of [-1, 1]) {
      box(side * 8.95, 5, z, 0.55, 10.6, 10, 0x1d3046);
      box(side * 8.52, 5, z, 0.38, 10, 0.55, 0x425973);
      box(side * 8.3, 2, z, 0.12, 0.11, 9.75, 0xfac388);
      box(side * 6.9, 9.85, z, 0.78, 0.22, 10, 0x425670);
      box(side * 4, 9.92, z, 0.28, 0.12, 6.8, 0xd1f2ff);
      for (let i = 0; i < 3; i++) box(side * 8.35, 6 + i * 0.47, z, 0.3, 0.27, 10, 0x536279);
    }
  }
  // Spillway barriers and paired amber beacons mark the floodplain.
  for (let z = -735; z > -1490; z -= 18)
    for (const side of [-1, 1]) {
      box(side * 8.12, 1, z, 0.56, 2, 1.1, 0x304860);
      box(side * 8.12, 2, z, 0.3, 0.22, 0.6, 0xffbb55);
      box(side * 8.15, 0.55, z, 0.54, 0.15, 17.8, 0x779aaa);
    }
  const geom = new T.BoxGeometry();
  for (let side of [-1, 1]) {
    for (let row = 0; row < 3; row++)
      for (let z = 60; z > -2690; z -= 22 + rng() * 29) {
        const w = 10 + rng() * 21,
          h = 18 + rng() * 75 + row * 14,
          x = side * (32 + rng() * 18 + row * 31),
          d = 12 + rng() * 20;
        const tower = new T.Mesh(geom, glass);
        tower.position.set(x, h / 2 - 17, z);
        tower.scale.set(w, h, d);
        scene.add(tower);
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
    for (let z = 60; z > -2690; z -= 5) {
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
    for (const z of Array.from({ length: 20 }, (_, i) => -55 - i * 100)) {
      const x = side * 9.7;
      brace([x, -4, z], [x * 0.74, 24, z], 1.45, 0x475874);
      brace([x - side * 0.85, 0.1, z], [x * 0.74 - side * 0.85, 24, z], 0.09, 0x87e3fc);
      box(x * 0.74, 24, z, 0.4, 0.44, 0.4, 0xff4821);
      for (let j = 1; j <= 10; j++)
        for (const dir of [1, -1]) {
          brace([x * 0.8, 21 - j * 0.6, z], [side * 8.85, 0.55, z + dir * (3 + j * 4)], 0.093, 0x54698a);
        }
      if (side === 1) box(0, 20, z, 15, 1.25, 1.4, 0x495879);
    }
  }
  const structural = new T.MeshBasicMaterial();
  for (let start = 0; start < boxes.length; start += 120) {
    const group = boxes.slice(start, start + 120);
    const instances = new T.InstancedMesh(geom, structural, group.length);
    group.forEach(([m, c], i) => {
      instances.setMatrixAt(i, m);
      instances.setColorAt(i, c);
    });
    scene.add(instances);
  }
  const light = glowMap();
  for (let z = 50; z > -2690; z -= 25)
    for (const side of [-1, 1]) {
      const glow = new T.Sprite(
        new T.SpriteMaterial({
          map: light,
          color: 0xaadaff,
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      );
      glow.position.set(side * 5.56, 9.46, z);
      glow.scale.set(6, 3, 1);
      scene.add(glow);
    }
  // Reflect the actors, skyline and lamps from below the road into a mipmapped wet surface.
  const buffer = new T.WebGLRenderTarget(640, 360, {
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
  };
  const road = new T.Mesh(
    new T.PlaneGeometry(17, 2800),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `uniform mat4 project;varying vec4 clip;varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;clip=project*w;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform sampler2D city;uniform float clock,hot;uniform vec3 feet;varying vec4 clip;varying vec3 wp;
 float h(vec2 p){return fract(sin(dot(p,vec2(45.72,95.17)))*4789.5);}
 float n(vec2 p){vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
 void main(){vec2 p=wp.xz;vec2 uv=clip.xy/clip.w*.5+.5;
 float pool=smoothstep(.28,.72,n(p*vec2(1.3,.34))*.8+.2*n(p*3.));
 float grain=n(p*85.)-.5;
 float rip=n(p*vec2(3.,12.)+clock*.8)-.5+.4*(n(p*vec2(14.,42.)-clock)-.5);
 // Use world depth so distant wet asphalt stays fixed as the camera moves.
 float depth=clamp(min((-wp.z-710.)/145.,(1510.+wp.z)/160.),0.,1.);
 float wet=smoothstep(0.,1.,depth+.36*(pool-.5)*sin(depth*3.14159));
 rip+=.09*sin(wp.x*5.+clock*3.+sin(wp.z*1.4));
 float wave=mix(grain*.004+rip*.005,rip*.073,wet);
 vec3 ref=textureLod(city,clamp(uv+vec2(wave*.24,wave),.002,.998),mix(2.1,.6,max(wet,pool))).rgb;
 float fres=pow(1.-normalize(cameraPosition-wp).y,3.);
 vec3 c=mix(vec3(.014,.027,.049)*(1.+.2*grain-.36*pool),vec3(.002,.023,.046),wet);
 float edge=abs(abs(p.x)-7.82);
 float line=1.-smoothstep(.06,.085,abs(p.x));
 float dash=1.-smoothstep(.17,.18,abs(fract(p.y*.17)-.5));
 c+=(1.-wet)*(vec3(.82,.46,.08)*line*dash+vec3(.4,.59,.72)*exp(-edge*32.));
 c+=ref*(.14+.19*pool+.45*fres+.12*wet);
 c+=vec3(.025,.45,.8)*exp(-edge*2.5)*(.3+grain*.15);
 c+=wet*vec3(.38,.64,.88)*pow(max(0.,rip*1.65),8.);
 vec2 q=p-feet.xz;c+=hot*wet*vec3(.36,.16,.016)*exp(-abs(q.x+wave*6.)*2.7-abs(q.y)*.41);c*=1.-.84*exp(-dot(q*vec2(1.4,1.),q*vec2(1.4,1.))*1.9);
 c+=mix(vec3(.64,.024,.002),vec3(.97,.45,.018),hot)*exp(-abs(q.x)*2.-abs(q.y)*.8)*(.29+grain*.22);
 gl_FragColor=vec4(mix(c,vec3(.028,.07,.17),smoothstep(22.,110.,length(cameraPosition-wp))),1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.z = -1300;
  scene.add(road);
  let last = -1;
  return (renderer, camera, t, actor, hot) => {
    uniforms.clock.value = t;

    uniforms.hot.value = hot;
    uniforms.feet.value.copy(actor.position);
    if (t >= last && t - last < 0.031) return;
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
