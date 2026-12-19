// Numbers that control the look of the game. Game rules live in rules.js.
export const CONFIG = {
  samples: 4, // Anti-aliasing: samples per pixel.
  city: { fill: 1.28 }, // Strength of the soft light from the sky.
  bloom: { threshold: 0.72, strength: 0.27 }, // Pixels brighter than the threshold glow.
  speed: { rays: 13, edge: 0.39, blur: 0.012, intensity: 0.035 }, // Speed lines at the screen edges.
  // Shadow's model: shoe size, sole flames, outline width, edge light and shine.
  shadow: { shoe: 0.86, ankle: 0.62, flame: 0.21, outline: 0.12, rim: 0.69, gloss: 0.21, jetLife: 0.065 },
  // The skating cycle. Angles are in degrees, period is seconds for a left and a right stride.
  motion: {
    lean: 25,
    twist: 15,
    period: 1.55,
    sway: 0.62,
    bank: 0.19,
    arm: 0.66,
    spread: 0.79,
    kick: 0.68,
    crouch: 0.42,
    compression: 1.28,
    blend: 29, // How fast a joint moves to its new angle.
  },
  // Strides get quicker between these two speeds, and in water.
  cadence: { from: 16, to: 39, gain: 0.43, water: 0.22 },
  water: { spray: 530 }, // Number of water drops in the pool.
  superFx: { halo: 0.33, seconds: 12 },
};
