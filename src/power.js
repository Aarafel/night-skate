import * as T from 'three';
export function powerEffects(scene) {
  const group = new T.Group();
  scene.add(group);
  const rings = new T.InstancedMesh(
    new T.TorusGeometry(0.19, 0.028, 6, 22),
    new T.MeshBasicMaterial({ color: 0xffcf53 }),
    16,
  );
  rings.frustumCulled = false;
  group.add(rings);
  const shell = new T.Mesh(
    new T.SphereGeometry(1, 52, 28),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { fade: { value: 0 } },
      vertexShader: `varying vec3 n,d;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;d=-p.xyz;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec3 n,d;uniform float fade;void main(){vec3 v=normalize(n);float rim=pow(1.-abs(dot(v,normalize(d))),3.);
 float arc=pow(max(0.,cos(33.*v.y+2.*sin(v.x*14.)+sin(v.z*27.))),18.);
 gl_FragColor=vec4(1.,.62,.14,fade*(.045+rim+.42*arc));}`,
    }),
  );
  group.add(shell);
  const sparkGeo = new T.BufferGeometry(),
    points = new T.BufferAttribute(new Float32Array(3 * 18 * 3), 3);
  sparkGeo.setAttribute('position', points);
  const sparks = new T.LineSegments(
    sparkGeo,
    new T.LineBasicMaterial({
      color: 0xffec94,
      transparent: true,
      opacity: 0.87,
      blending: T.AdditiveBlending,
    }),
  );
  sparks.frustumCulled = false;
  group.add(sparks);
  const tmp = new T.Object3D(),
    v = new T.Vector3();
  return (actor, t, gather, blast, finish, active) => {
    group.position.copy(actor.root.position);
    rings.visible = gather > 0 && gather < 1;
    if (rings.visible)
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4 + gather * 6,
          r = (1 - gather) * (3 + (i % 4) * 0.45) + 0.4;
        tmp.position.set(r * Math.cos(a), 0.42 + (i % 6) * 0.44, r * Math.sin(a));
        tmp.rotation.set(a * 0.23, a, 0);
        tmp.scale.setScalar(1 - gather * 0.75);
        tmp.updateMatrix();
        rings.setMatrixAt(i, tmp.matrix);
      }
    rings.instanceMatrix.needsUpdate = rings.visible;
    const age = Math.min(blast, finish);
    shell.visible = age >= 0 && age < 0.73;
    if (shell.visible) {
      shell.position.y = 1.1;
      shell.scale.setScalar(0.4 + age * (age === finish ? 10 : 18));
      shell.material.uniforms.fade.value = 1 - age / 0.73;
    }
    sparks.visible = active;
    if (!active) return;
    for (let j = 0; j < 3; j++) {
      if (j < 2) actor.hands[j].getWorldPosition(v).sub(group.position);
      else v.set(0, 2.04, 0);
      for (let i = 0; i <= 9; i++) {
        const a = t * 19 + i * 0.81 + j * 2,
          r = 0.14 + 0.1 * Math.sin(a * 6);
        const idx = j * 18 + 2 * i;
        const x = v.x + r * Math.cos(a),
          y = v.y + 0.16 * Math.sin(a) + i * 0.025,
          z = v.z + i * 0.115;
        if (i > 0) points.setXYZ(idx - 1, x, y, z);
        if (i < 9) points.setXYZ(idx, x, y, z);
      }
    }
    points.needsUpdate = true;
  };
}
