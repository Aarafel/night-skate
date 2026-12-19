import * as THREE from 'three';

import { randomSource } from './random.js';
export { randomSource };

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

export function glowMap() {
  return paint(128, (c) => {
    const fade = c.createRadialGradient(64, 64, 0, 64, 64, 63);
    fade.addColorStop(0, 'white');
    fade.addColorStop(0.18, '#ffffff88');
    fade.addColorStop(0.5, '#ffffff22');
    fade.addColorStop(1, '#ffffff00');
    c.fillStyle = fade;
    c.fillRect(0, 0, 128, 128);
  });
}
