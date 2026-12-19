// The look of each stage. Colours and weather blend smoothly from one to the next.
import * as THREE from 'three';
import { flood } from './course.js';

const C = (hex) => new THREE.Color(hex);
const MOODS = {
  //        fog colour       sky near horizon     sky above          moon or sun      light shafts colour   road edge
  run: { fog: C(0x1b395c), horizon: C(0x4a5f95), zenith: C(0x060a22), disc: C(0xe8f3ff), ray: C(0x8fc4ff), neon: C(0x35b8e8), tint: C(0xffffff), water: 0, rain: 0, dark: 0, size: 1, rays: 0.55, height: 0.149, ember: 0 },
  eclipse: { fog: C(0x35204f), horizon: C(0x7a3f95), zenith: C(0x0c0418), disc: C(0xffc9f2), ray: C(0xd58bff), neon: C(0xc23cff), tint: C(0xe6c8ff), water: 0.15, rain: 0.5, dark: 1, size: 1.5, rays: 0.8, height: 0.17, ember: 0.3 },
  flood: { fog: C(0x125066), horizon: C(0x2f86a0), zenith: C(0x031422), disc: C(0xe6fff9), ray: C(0x7fffe6), neon: C(0x22e6c8), tint: C(0xcdf6ff), water: 1, rain: 1, dark: 0, size: 1, rays: 0.6, height: 0.149, ember: 0 },
  doom: { fog: C(0x2c0d1c), horizon: C(0x9c2a1c), zenith: C(0x0d0208), disc: C(0xff6a38), ray: C(0xff5a30), neon: C(0xff3018), tint: C(0xb9a0b4), water: 0.45, rain: 0, dark: 0, size: 2.4, rays: 0.6, height: 0.24, ember: 1 },
  escape: { fog: C(0xa8643c), horizon: C(0xffa050), zenith: C(0x27408a), disc: C(0xfff3c4), ray: C(0xffc878), neon: C(0xffc24a), tint: C(0xffe9cf), water: 0.7, rain: 0, dark: 0, size: 2.6, rays: 1.15, height: 0.1, ember: 0 },
  // The places Super Shadow punches a boss through. `land`: 1 raises mountains, 2 raises pyramids.
  storm: { fog: C(0x2c3a38), horizon: C(0x6f8274), zenith: C(0x0a1214), disc: C(0xdfe8c8), ray: C(0xb8cfa8), neon: C(0x8fb09a), tint: C(0xb8c8c0), water: 1, rain: 1, dark: 0, size: 1.2, rays: 0.3, height: 0.2, ember: 0, land: 1 },
  valley: { fog: C(0x5f93a4), horizon: C(0xa9d8e0), zenith: C(0x2a6cae), disc: C(0xfff4cc), ray: C(0xffedb0), neon: C(0xffe08a), tint: C(0xffffff), water: 1, rain: 0, dark: 0, size: 1.6, rays: 0.7, height: 0.22, ember: 0, land: 1 },
  desert: { fog: C(0x7a2c1a), horizon: C(0xff7a38), zenith: C(0x4a1220), disc: C(0xfff0b0), ray: C(0xffa050), neon: C(0xff8a3a), tint: C(0xffc0a0), water: 0.3, rain: 0, dark: 0, size: 2.2, rays: 0.9, height: 0.12, ember: 1, land: 2 },
};
for (const m of Object.values(MOODS)) m.land ??= 0;
export const mood = Object.fromEntries(
  Object.entries(MOODS.run).map(([k, v]) => [k, v.isColor ? v.clone() : v]),
);
export const sunDirection = new THREE.Vector3();
// `rate` is how fast the new look takes over.
export function updateMood(stage, dt, rate = 1.5) {
  const target = MOODS[stage],
    k = 1 - Math.exp(-dt * rate);
  for (const key in target) {
    if (target[key].isColor) mood[key].lerp(target[key], k);
    else mood[key] += (target[key] - mood[key]) * k;
  }
  flood.level = mood.water < 0.01 ? 0 : mood.water;
  sunDirection.set(-0.125 * (1 - mood.height), mood.height, -1).normalize();
}
