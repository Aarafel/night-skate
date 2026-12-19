import * as THREE from 'three';

// Local coordinates rotate with the rolling mesh. View-space normals keep the
// luminous rim facing the camera independently of the spin direction.
export function spinMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 local;
      varying vec3 n;
      varying vec3 viewDir;
      void main(){
        local=position;
        n=normalMatrix*normal;
        vec4 p=modelViewMatrix*vec4(position,1.);
        viewDir=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 local;
      varying vec3 n;
      varying vec3 viewDir;
      void main(){
        vec3 p=normalize(local);
        float edge=1.-max(0.,dot(normalize(n),normalize(viewDir)));
        float turn=atan(p.y,p.z)*3.+p.x*5.;
        float band=sin(19.*p.x+1.8*sin(turn));
        float spark=smoothstep(.91,1.,band)*smoothstep(-.6,.9,cos(turn));
        vec3 blue=mix(vec3(.006,.02,.41),vec3(.01,.3,1.),.48+.46*band);
        vec3 color=blue+vec3(.46,1.,1.)*spark+vec3(.13,.78,1.)*pow(edge,1.5);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
}

// Curved bands wrap around the rolling axis. Their uneven spacing lets
// the eye track the rotation even when viewed from directly behind.
export function createShadowSpin(glow, gold = false) {
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: { gold: { value: gold } },
      vertexShader: `
      varying vec3 local, normalView, eye;
      void main(){
        local=position;
        normalView=normalMatrix*normal;
        vec4 v=modelViewMatrix*vec4(position,1.);
        eye=-v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
      fragmentShader: `
      uniform bool gold;
      varying vec3 local, normalView, eye;
      void main(){
        vec3 p=normalize(local);
        float edge=1.-max(0.,dot(normalize(eye),normalize(normalView)));
        float a=atan(p.y,p.z);
        float twist=a*3.+p.x*4.5+1.4*sin(a*2.-p.x*3.);
        float ridge=sin(10.*p.x+2.6*sin(a*2.+p.x*2.));
        float blade=smoothstep(.38,.97,ridge)*(.65+.35*cos(twist));
        vec3 c=mix(vec3(.009,.008,.026),vec3(.97,.012,.003),blade);
        c+=vec3(1.,.42,.035)*smoothstep(.92,1.,ridge)*smoothstep(-.3,.9,cos(twist));
        vec3 n=normalize(normalView);
        c*=.62+.38*max(0.,dot(n,normalize(vec3(-.4,.9,.4))));
        c+=vec3(.58,.76,.94)*pow(max(0.,dot(n,normalize(vec3(-.5,.65,.55)))),18.);
        c+=vec3(1.,.085,.014)*pow(edge,2.1);
        if(gold){
          float light=.5+.5*dot(n,normalize(vec3(-.45,.8,.32)));
          c=mix(vec3(.72,.16,.009),vec3(1.,.75,.07),light);
          c+=vec3(.52,.56,.38)*blade+vec3(.74,.62,.88)*pow(edge,1.65);
          c+=vec3(.8,.9,1.)*smoothstep(.94,1.,ridge);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  ball.castShadow = true;
  ball.position.y = 0.71;
  const aura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glow,
      color: gold ? 0xffce50 : 0xff3607,
      opacity: 0.2,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  aura.scale.setScalar(2.55);
  ball.add(aura);
  for (let i = 0; i < 3; i++) {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.655, 0.012, 5, 40, 2.8),
      new THREE.MeshBasicMaterial({
        color: gold ? (i === 0 ? 0xffeb87 : 0xfff5ed) : i === 0 ? 0xffcd57 : 0xff5018,
      }),
    );
    arc.rotation.set(i * 2.09, 1.02, i * 0.51);
    ball.add(arc);
  }
  ball.visible = false;
  return ball;
}
