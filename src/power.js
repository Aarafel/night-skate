// Sparks that spin around Super Shadow's hands and head.
import * as T from 'three';
export function powerEffects(scene) {
  const group = new T.Group();
  scene.add(group);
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
  const v = new T.Vector3();
  return (actor, active) => {
    const t = performance.now() / 1000;
    group.position.copy(actor.root.position);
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
