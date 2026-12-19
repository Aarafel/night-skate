import * as T from 'three';
export function pursuit(scene) {
  const world = new T.Group();
  scene.add(world);
  const smooth = T.MathUtils.smoothstep;
  function box(parent, c, x, y, z, w, h, d) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: c }));
    parent.add(m);
    m.position.set(x, y, z);
    return m;
  }
  const drones = [-1, 1].map((side) => {
    const root = new T.Group();
    world.add(root);
    box(root, 0x263449, 0, 0, 0, 1.45, 0.52, 0.85);
    box(root, 0x8595aa, 0, 0.28, 0, 1, 0.09, 0.68);
    box(root, 0xff3921, 0, 0, 0.44, 0.62, 0.12, 0.04);
    const blades = [-1, 1].map((sign) => {
      const rim = new T.Mesh(
        new T.TorusGeometry(0.38, 0.084, 8, 24),
        new T.MeshStandardMaterial({ color: 0x8294ab, metalness: 0.46 }),
      );
      root.add(rim);
      rim.position.x = sign * 1.02;
      rim.rotation.x = 1.15;
      return box(rim, 0xabbcc8, 0, 0, 0, 0.72, 0.09, 0.06);
    });
    const beam = new T.Mesh(
      new T.ConeGeometry(0.95, 1, 20, 1, true),
      new T.MeshBasicMaterial({ color: 0x93d9ff, transparent: true, opacity: 0.085, depthWrite: false }),
    );
    world.add(beam);
    const debris = Array.from({ length: 18 }, (_, i) =>
      box(world, [0xffac34, 0x4d6276, 0xff6328][i % 3], 0, 0, 0, 0.09, 0.09, 0.38),
    );
    return { side, root, blades, beam, debris };
  });
  const barrier = new T.Group();
  world.add(barrier);
  box(barrier, 0x242536, 0, 0.49, 0, 16, 0.96, 0.48);
  for (let i = -9; i <= 9; i++)
    box(barrier, 0xff9626, i * 0.84, 0.49, 0.26, 0.4, 0.95, 0.04).rotation.z = -0.44;
  box(barrier, 0xff4024, 0, 1, 0, 16, 0.065, 0.52);
  const warning = box(world, 0xff2517, 0, 0.07, 0, 3.1, 0.02, 15);
  warning.material.transparent = true;
  const missile = box(world, 0xff8332, 0, 0, 0, 0.22, 0.22, 1.5);
  const finish=new T.Group();world.add(finish);
 for(const side of [-1,1]){
 box(finish,0x142134,side*7.65,4,0,.76,8,1.2);
 box(finish,0xffcf32,side*7.21,4,.63,.12,8,.11)
 }
 box(finish,0x081226,0,7.45,0,16,1.3,1.2);
 const flag=document.createElement('canvas');flag.width=1024;flag.height=128;
 const ink=flag.getContext('2d');ink.fillStyle='#09152a';ink.fillRect(0,0,1024,128);
 ink.fillStyle='#ffcf32';ink.font='italic bold 98px Arial';ink.textAlign='center';ink.fillText('FINISH',512,98);
 ink.fillStyle='#ffffff';for(let i=0;i<32;i++)for(let j=0;j<4;j++)if((i<9||i>=23)&&(i+j)%2)ink.fillRect(32*i,32*j,32,32);
 const map=new T.CanvasTexture(flag);map.colorSpace=T.SRGBColorSpace;
 const sign=box(finish,0xffffff,0,7.45,.64,15.6,1.25,.06);sign.material.map=map;
 const cars = [];
  for (const side of [-1, 1]) {
    box(world, 0x26334a, side * 14, -0.55, 0, 7, 0.44, 420);
    box(world, 0x8294ab, side * 11, -0.25, 0, 0.12, 0.18, 420);
    for (let i = 0; i < 6; i++) {
      const car = new T.Group();
      world.add(car);
      box(car, 0x52657c, 0, 0.12, 0, 2, 0.88, 4.6);
      box(car, 0x162842, 0, 0.82, 0, 1.8, 0.62, 2.5);
      for (const x of [-0.7, 0.7])
        box(car, side === 1 ? 0xff2914 : 0xfff7cc, x, 0.28, 2.34, 0.45, 0.18, 0.08);
      const glow=box(car,side===1?0xff4822:0xaddfff,0,-.42,3.9,1.8,.012,4);
 glow.material.transparent=true;glow.material.opacity=.16;glow.material.depthWrite=false;
 cars.push({ side, i, car });
    }
  }
  return (p, menu,finishTime) => {
    const t = p.time;
    world.position.z = -p.s;
    world.visible = !menu;
 finish.visible=t>=55;
 if(t<60)finish.position.z=(t-60)*47;
 else finish.position.z=finishTime*47;
    for (const { car, i, side } of cars)
      car.position.set(side * 13, 0, ((p.s - side * t * 18 + i * 57 + 500) % 300) - 194);
    barrier.visible = t > 6 && t < 11.35;
    barrier.position.z = (t - 11) * 28;
    warning.visible = missile.visible = !!p.lock;
    if (p.lock) {
      const f = smooth(t, p.lock.at - 0.65, p.lock.at),
        from = drones[p.lock.at === 6 ? 0 : 1].root.position;
      warning.position.set(p.lock.x, 0.07, -5);
      warning.material.opacity = 0.32 + 0.14 * Math.sin(t * 29);
      missile.visible = f > 0;
      missile.position.copy(from).multiplyScalar(1 - f);
      missile.position.x += p.lock.x * f;
      missile.position.y += 0.68 * f;
      missile.lookAt(p.lock.x, 0.68, 0);
    }
    for (const { root, side, beam, blades, debris } of drones) {
      const first = side < 0,
        hit = first ? (p.ball < 0 ? 14 : p.ball + 0.28) : 18,
        age = t - hit;
      const close = first ? smooth(t, 12.4, 12.68) : smooth(t, 15, 17.9);
      const drop = first ? 1.65 : 2.75;
      const x = first ? p.droneX : 3;
      root.visible = t > 2 && age < (first && !p.spinHit ? 0.6 : 0);
      root.position.set(
        side * 4.5 * (1 - close) + x * close,
        drop * close + (1 - close) * (3.55 + 0.27 * Math.sin(t * 4 + side)),
        -11 +
          close * (first ? 4 : 4.8) -
          130 * (1 - smooth(t, 2, 4.3)) +
          (first ? Math.max(0, age) * 28 : 0),
      );
      blades.forEach((b) => (b.rotation.z = t * 39));
      beam.visible = root.visible && close < 0.9;
      beam.scale.y = root.position.y;
      beam.position.copy(root.position);
      beam.position.y *= 0.5;
      debris.forEach((bit, i) => {
        bit.visible = age >= 0 && age < 0.84 && (!first || p.spinHit);
        if (!bit.visible) return;
        bit.position.set(
          x + Math.cos(i * 2.4) * age * 6,
          drop + Math.sin(i * 2.4) * age * 6 - 8 * age * age,
          (first ? -7 : -6.2) + age * (5 + i * 0.54),
        );
        bit.rotation.set(i + age * 11, age * 13, i);
        bit.scale.setScalar(1.6 - age * 1.85);
      });
    }
  };
}
