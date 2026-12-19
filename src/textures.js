import { CONFIG } from './config.js';
import * as THREE from 'three';

// Repeatable scenery makes restarts and screenshots consistent.
export function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paint(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  draw(ctx, randomSource(317));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function roadMap() {
  return paint(1024, (c, random) => {
    c.fillStyle = CONFIG.road.base;
    c.fillRect(0, 0, 1024, 1024);
    // Long, soft tyre tracks and subtle changes in paving tone. No sparkling noise.
    for (const x of [146, 266, 452, 572, 758, 878]) {
      const wear = c.createLinearGradient(x - 58, 0, x + 58, 0);
      wear.addColorStop(0, '#08132300');
      wear.addColorStop(0.5, '#08132335');
      wear.addColorStop(1, '#08132300');
      c.fillStyle = wear;
      c.fillRect(x - 58, 0, 116, 1024);
    }
    for (let i = 0; i < 490; i++) {
      c.fillStyle = random() < 0.5 ? '#0a111908' : '#becad005';
      c.fillRect(random() * 1024, random() * 1024, 1 + random() * 4, random() * 170);
    }
    for (const x of [0, 964]) {
      c.fillStyle = '#212933';
      c.fillRect(x, 0, 60, 1024);
      c.fillStyle = '#60666a';
      c.fillRect(x, 0, 52, 1024);
      c.fillStyle = '#1b2026';
      for (let y = 0; y < 112; y += 8) c.fillRect(x + 7, y + 128, 38, 5);
    }
    c.fillStyle = '#1d232b99';
    c.fillRect(0, 8, 1024, 3);
    c.fillStyle = '#a4a59b68';
    c.fillRect(0, 11, 1024, 1);
    c.fillStyle = CONFIG.road.edge;
    for (const side of [-1, 1]) c.fillRect(509 + side * 454, 0, 6, 1024);
    c.fillStyle = CONFIG.road.stripe;
    for (let j = 0; j < 4; j++) c.fillRect(507, j * 256, 10, 106);
  });
}
// One repeating curtain wall atlas, with a different phase on each building.
export function facadeMap() {
  return paint(1024, (c, random) => {
    c.fillStyle = '#151e26';
    c.fillRect(0, 0, 1024, 1024);
    for (let y = 0; y < 1024; y += 64) {
      const occupied = random() < CONFIG.city.windowChance;
      for (let x = 0; x < 1024; x += 64) {
        const lit = occupied && random() < 0.66;
        const office = lit && random() < 0.34;
        const pane = c.createLinearGradient(0, y, 0, y + 60);
        pane.addColorStop(0, office ? '#cde1f0' : lit ? '#ffe2b4' : '#445567');
        pane.addColorStop(0.28, office ? '#72879f' : lit ? '#b39878' : '#293949');
        pane.addColorStop(1, lit ? '#4d4844' : '#141e2a');
        c.fillStyle = pane;
        c.fillRect(x + 2, y + 2, 60, 52);
        c.fillStyle = lit ? '#ffe1ad' : '#556777';
        c.fillRect(x + 4, y + 6, 47, 2);
        if (lit) {
          c.fillStyle = '#0b16267a';
          for (let i = 0; i < 3; i++) c.fillRect(x + 6 + i * 17, y + 32 + random() * 8, 12, 15);
          c.fillRect(x + 4, y + 45, 54, 8);
        } else {
          c.fillStyle = '#90bfeb14';
          c.fillRect(x + 6, y + 3, 6, 47);
        }
        if (random() < 0.52) {
          c.fillStyle = '#0a142348';
          c.fillRect(x + 2, y + 2, 60, random() * 44);
        }
        c.fillStyle = '#131c29ac';
        c.fillRect(x + 30, y + 2, 2, 53);
        c.fillRect(x + 3, y + 44, random() * 33, 10);
        c.fillStyle = '#58616a';
        c.fillRect(x, y + 56, 64, 2);
        c.fillRect(x, y, 1, 56);
      }
    }
  });
}

export function glowMap() {
  return paint(128, (c) => {
    const fade = c.createRadialGradient(64, 64, 0, 64, 64, 63);
    fade.addColorStop(0, 'white');
    fade.addColorStop(0.48, '#ffffff99');
    fade.addColorStop(1, '#ffffff00');
    c.fillStyle = fade;
    c.fillRect(0, 0, 128, 128);
  });
}
