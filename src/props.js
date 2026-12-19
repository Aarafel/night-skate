// Everything on the road: rings, boost pads, blocks, walls, drones and gates.
import * as T from 'three';
import { gateX, gateY, GATES, RADIUS } from './course.js';
import { gateS, stageId, inBlast } from './rules.js';
import { strikeState } from './fightMoves.js';
import { LASER_GAP } from './rules.js';
import { onWall } from './tunnel.js';
import { phongMaterial } from './phong.js';
const smooth = T.MathUtils.smoothstep;
const FAR = 150;

function stripes(a, b, label) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = a;
  g.fillRect(0, 0, 512, 256);
  // Painted steel: panels, scratches and rust.
  g.strokeStyle = '#00000055';
  g.lineWidth = 5;
  for (let x = 0; x < 512; x += 64) g.strokeRect(x, 30, 64, 196);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = i % 3 ? '#ffffff12' : '#00000030';
    g.fillRect((i * 97) % 512, (i * 53) % 256, 2 + (i % 17), 2);
  }
  g.fillStyle = b;
  for (const y of [0, 226])
    for (let x = -40; x < 512; x += 60) {
      g.beginPath();
      g.moveTo(x, y + 30), g.lineTo(x + 30, y), g.lineTo(x + 60, y), g.lineTo(x + 30, y + 30);
      g.fill();
    }
  if (label) {
    g.font = 'italic bold 74px Arial';
    g.textAlign = 'center';
    g.fillText(label, 256, 154);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function createProps(scene) {
  const glow = (color, opacity = 1) =>
    new T.MeshBasicMaterial({ color, fog: false, transparent: opacity < 1, opacity, depthWrite: opacity === 1, blending: opacity < 1 ? T.AdditiveBlending : T.NormalBlending });
  const steel = new T.MeshStandardMaterial({ color: 0x42526b, metalness: 0.6, roughness: 0.35 });
  const add = (parent, geometry, material, x = 0, y = 0, z = 0) => {
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);

  const build = {
    block(g) {
      const crate = new T.MeshStandardMaterial({ map: stripes('#9c2f22', '#ffc531', 'G.U.N.'), roughness: 0.55, metalness: 0.3 });
      add(g, box(3.4, 2.1, 4.4), crate, 0, 1.06, 0).castShadow = true;
      add(g, box(3.5, 0.08, 0.1), glow(0xff5a30), 0, 2.13, 2.2);
      add(g, box(3.5, 0.08, 0.1), glow(0xff5a30), 0, 0.1, 2.24);
    },
    wall(g) {
      const board = new T.MeshStandardMaterial({ map: stripes('#252a38', '#ff9626', ''), roughness: 0.5 });
      board.map.wrapS = T.RepeatWrapping;
      board.map.repeat.set(4, 1);
      add(g, box(19.6, 0.95, 0.5), board, 0, 0.5, 0).castShadow = true;
      add(g, box(19.6, 0.08, 0.55), glow(0xff4024), 0, 1.02, 0);
    },
    drone(g) {
      g.userData.body = new T.Group();
      g.add(g.userData.body);
      const b = g.userData.body;
      add(b, box(1.3, 0.5, 0.85), steel).castShadow = true;
      add(b, box(0.9, 0.12, 0.7), new T.MeshStandardMaterial({ color: 0x93a5bd }), 0, 0.3, 0);
      add(b, box(0.62, 0.13, 0.05), glow(0xff3921), 0, 0, 0.45);
      g.userData.blades = [-1, 1].map((side) => {
        add(b, new T.TorusGeometry(0.4, 0.07, 8, 24), steel, side * 1.02, 0, 0).rotation.x = Math.PI / 2;
        return add(b, box(0.72, 0.03, 0.08), glow(0xabbcc8), side * 1.02, 0.04, 0);
      });
      add(g, new T.ConeGeometry(0.9, 1.6, 20, 1, true), glow(0xff4a30, 0.12), 0, 0.8, 0);
      add(g, new T.RingGeometry(0.75, 0.9, 28), glow(0xff4a30, 0.8), 0, 0.06, 0).rotation.x = -Math.PI / 2;
    },
    pad(g) {
      for (let i = 0; i < 4; i++)
        for (const side of [-1, 1]) {
          const arm = add(g, box(1.5, 0.05, 0.34), glow(0x5ff5ff, 0.85), side * 0.6, 0.09, 2.4 - i * 1.5);
          arm.rotation.y = side * -0.62;
        }
      add(g, new T.PlaneGeometry(3.2, 7), glow(0x1a9dff, 0.22), 0, 0.07, 0).rotation.x = -Math.PI / 2;
    },
  };
  // A laser gate: short beams all around the tunnel wall, with a gap.
  build.laser = (g) => {
    g.userData.beams = Array.from({ length: 30 }, (_, i) => {
      const arm = new T.Group();
      arm.rotation.z = (i / 30) * Math.PI * 2;
      add(arm, box(0.09, 3.1, 0.09), glow(0xff3a24), 0, 1.65 - RADIUS, 0);
      add(arm, box(0.42, 3.1, 0.02), glow(0xff2010, 0.22), 0, 1.65 - RADIUS, 0);
      add(arm, box(0.5, 0.3, 0.5), steel, 0, 0.1 - RADIUS, 0);
      g.add(arm);
      return arm;
    });
    g.userData.edges = [-1, 1].map(() => add(g, new T.SphereGeometry(0.28, 14, 10), glow(0x6dffb0)));
  };
  // Health capsule: a green cross inside a glass shell.
  build.capsule = (g) => {
    const c = (g.userData.body = new T.Group());
    g.add(c);
    const green = glow(0x5dff9a);
    add(c, box(0.26, 0.8, 0.26), green);
    add(c, box(0.8, 0.26, 0.26), green);
    add(c, new T.SphereGeometry(0.78, 24, 16), glow(0x2cff80, 0.22));
    add(g, new T.CylinderGeometry(0.9, 0.9, 2.6, 24, 1, true), glow(0x2cff80, 0.12), 0, 1.3, 0);
  };
  build.mover = build.block;
  const pools = {};
  for (const [type, count] of Object.entries({ block: 5, mover: 3, wall: 3, drone: 9, pad: 2, laser: 2, capsule: 1 }))
    pools[type] = Array.from({ length: count }, () => {
      const g = new T.Group();
      build[type](g);
      if (type === 'mover') add(g, box(20, 0.05, 0.22), glow(0xffae3a, 0.5), 0, 0.05, 0).name = 'rail';
      scene.add(g);
      return g;
    });

  const gold = phongMaterial(0xffb020, 0.45),
    bright = phongMaterial(0xffb828, 1); // Rings worth five glow more.
  const hoop = new T.TorusGeometry(0.5, 0.085, 10, 36);
  const makeRings = (material, count) => {
    const mesh = new T.InstancedMesh(hoop, material, count);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const small = makeRings(gold, 60),
    large = makeRings(bright, 12),
    ring = new T.Object3D();

  const gates = Array.from({ length: GATES }, () => {
    const g = new T.Group();
    add(g, new T.TorusGeometry(2.7, 0.15, 14, 80), bright);
    add(g, new T.TorusGeometry(2.4, 0.035, 10, 80), glow(0xfff0c0));
    scene.add(g);
    return g;
  });
  const arch = new T.Group();
  for (const side of [-1, 1]) add(arch, box(0.8, 9, 1.2), steel, side * 9.6, 4.5, 0);
  const sign = new T.MeshBasicMaterial({ map: stripes('#131c30', '#ffcf32', 'FINISH'), fog: false });
  add(arch, box(20, 2.6, 0.6), sign, 0, 8.4, 0);
  scene.add(arch);

  const body = new T.Vector3();
  return (p, t) => {
    const used = {};
    for (const list of Object.values(pools)) for (const g of list) g.visible = false;
    for (const o of p.objects) {
      const d = o.s - p.s;
      if (o.gone || d > FAR || d < -12) continue;
      const g = pools[o.type][(used[o.type] = (used[o.type] || 0) + 1) - 1];
      if (!g) continue;
      g.visible = true;
      const at = onWall(p, o.x, 0, o.s);
      g.position.set(at.x, at.y, -o.s);
      g.rotation.z = at.roll;
      if (o.type === 'mover') {
        const rail = g.getObjectByName('rail');
        rail.position.x = -o.x;
        rail.visible = !at.roll;
      }
      if (o.type === 'laser') {
        g.position.set(0, RADIUS, -o.s);
        g.rotation.z = 0;
        const gap = LASER_GAP / RADIUS,
          centre = o.x / RADIUS;
        for (const arm of g.userData.beams) {
          const off = Math.atan2(Math.sin(arm.rotation.z - centre), Math.cos(arm.rotation.z - centre));
          arm.visible = Math.abs(off) > gap;
        }
        g.userData.edges.forEach((m, i) => {
          const a = centre + (i ? gap : -gap);
          m.position.set((RADIUS - 0.3) * Math.sin(a), -(RADIUS - 0.3) * Math.cos(a), 0);
        });
      }
      if (o.type === 'capsule') {
        g.userData.body.position.y = 1.2 + 0.12 * Math.sin(t * 3);
        g.userData.body.rotation.y = t * 2;
      }
      if (o.type === 'drone') {
        g.userData.body.position.y = 1.55 + 0.14 * Math.sin(t * 4 + o.id);
        g.userData.body.rotation.set(0.12, 0, 0.1 * Math.sin(t * 3 + o.id));
        for (const blade of g.userData.blades) blade.rotation.y = t * 38;
      }
      if (o.type === 'pad') g.children[8].material.opacity = 0.2 + 0.12 * Math.sin(t * 12);
    }
    const escape = stageId(p) === 'escape';
    small.count = large.count = 0;
    const me = onWall(p, p.x, p.y + p.alt + 0.9);
    // No rings during close-up shots: they would fly past right in front of the camera.
    const closeUp = (p.boss && strikeState(p)) || inBlast(p);
    for (const r of closeUp ? [] : p.rings3d) {
      const d = r.s - p.s,
        since = r.taken ? p.real - r.taken : 0;
      if (d > FAR - 10 || (!r.taken && d < -3) || since > 0.16) continue;
      const mesh = r.value > 1 ? large : small;
      if (mesh.count >= mesh.instanceMatrix.count) continue;
      const at = onWall(p, r.x, r.y + 0.07 * Math.sin(r.step + t * 4), r.s);
      ring.position.set(at.x, at.y, -r.s);
      // A collected ring flies into Shadow and shrinks.
      if (r.taken) ring.position.lerp(body.set(me.x, me.y, -p.s), Math.min(1, since / 0.12));
      ring.rotation.y = t * 3 + r.step * 0.45;
      ring.scale.setScalar((r.value > 1 ? 1.5 : 1) * (1 - smooth(d, 110, FAR - 10)) * (r.taken ? 1 - 0.8 * (since / 0.16) : 1));
      ring.updateMatrix();
      mesh.setMatrixAt(mesh.count++, ring.matrix);
    }
    small.instanceMatrix.needsUpdate = large.instanceMatrix.needsUpdate = true;
    // Six gate models are used again and again: model k shows the next gate with number k, k + 6, ...
    gates.forEach((g, k) => {
      const i = p.gate + ((((k - p.gate) % GATES) + GATES) % GATES);
      const d = gateS(p, i) - p.s;
      g.visible = escape && d < 320 && (p.free || i < GATES);
      if (!g.visible) return;
      g.position.set(gateX(i), 2.2 + gateY(i), -gateS(p, i));
      g.scale.setScalar(i === p.gate ? 1 + 0.04 * Math.sin(t * 9) : 0.94);
    });
    arch.visible = escape && !p.free;
    arch.position.z = -gateS(p, GATES - 1);
  };
}
