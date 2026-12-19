// The charged fist: rings of light spin around his hand and close in on it.
import * as T from 'three';

export function createFist(scene) {
  const group = new T.Group();
  const light = () => new T.MeshBasicMaterial({ color: 0xffb838, fog: false, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  // Broken rings look like spinning strokes, not like solid hoops.
  const rings = [0.34, 0.46, 0.6, 0.76].map((r, i) => new T.Mesh(new T.TorusGeometry(r, 0.016 + 0.005 * i, 6, 48, Math.PI * (1.2 + 0.15 * i)), light()));
  const core = new T.Mesh(
    new T.PlaneGeometry(2.6, 2.6),
    new T.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { power: { value: 0 } },
      vertexShader: 'varying vec2 at; void main(){ at = uv * 2. - 1.; vec4 eye = modelViewMatrix * vec4(0., 0., 0., 1.); eye.xy += position.xy; gl_Position = projectionMatrix * eye; }',
      fragmentShader: 'varying vec2 at; uniform float power; void main(){ float r = length(at); gl_FragColor = vec4(vec3(1.8, 1.2, .45) * (exp(-r * 9.) * 1.8 + exp(-r * 4.) * .5) * smoothstep(1., .6, r), power); }',
    }),
  );
  group.add(...rings, core);
  group.visible = false;
  group.traverse((m) => ((m.frustumCulled = false), (m.renderOrder = 6)));
  scene.add(group);
  return (hand, charge, t) => {
    group.visible = charge > 0.01;
    if (!group.visible) return;
    group.position.copy(hand);
    core.material.uniforms.power.value = charge * (0.85 + 0.15 * Math.sin(t * 70));
    rings.forEach((ring, i) => {
      ring.rotation.set(0.5 * Math.sin(t * 5 + i * 2), 0.6 * Math.cos(t * 4 + i), t * (18 + 5 * i) * (i % 2 ? -1 : 1));
      ring.scale.setScalar(1.7 - 0.8 * charge);
      ring.material.opacity = charge;
    });
  };
}
