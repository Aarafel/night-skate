// The credits that roll over the last picture while Super Shadow keeps flying.
// Each line is [text, size]. An empty line leaves a gap.
const LINES = [
  ['NIGHT SKATE', 92], ['CSC-317 Computer Graphics', 34], [],
  ['GAME DESIGN AND DIRECTION', 26], ['Ghazy', 48], [],
  ['CODE AND TESTING', 26], ['Ghazy', 48], ['with the AI assistants Gemini, Codex and Claude', 30], [],
  ['GRAPHICS LIBRARY', 26], ['Three.js', 48], [],
  ['3D MODELS', 26], ['Shadow and Super Shadow', 40], ['HiddenMatrixYT', 30], ['Eclipse', 40], ['DetexkiModels', 30],
  ['Black Doom', 40], ['Guilherme Navarro', 30], ['Sketchfab, CC BY 4.0', 26], [],
  ['FIGHT ANIMATIONS', 26], ['Adobe Mixamo', 48], [],
  ['SKATING STUDIED FROM', 26], ['a skate cycle by A.08', 40], [],
  ['SOUND', 26], ['Teleport: soundinstants.com', 32], ['Chaos Blast: SkittishSaiko, EaseUS', 32], ['Music and other sounds belong to their owners', 30], [],
  ['CHARACTERS', 26], ['SEGA', 48], ['A student project, not for sale', 30], [], [],
  ['THANK YOU FOR PLAYING', 64],
];
const START = 3.2, // seconds after the finish line
  SPEED = 92; // pixels per second
const heightOf = ([, size]) => (size ? size * 1.45 : 70);
const total = LINES.reduce((sum, line) => sum + heightOf(line), 0);
export const CREDITS_TIME = START + (1080 + total) / SPEED;

export function drawCredits(ctx, text, time) {
  // Dark shade on the right, so the words are easy to read.
  const shade = ctx.createLinearGradient(850, 0, 1920, 0);
  const k = Math.min(1, Math.max(0, time - 2) / 1.5);
  shade.addColorStop(0, 'rgba(2,6,20,0)');
  shade.addColorStop(0.45, `rgba(2,6,20,${0.62 * k})`);
  ctx.fillStyle = shade;
  ctx.fillRect(850, 0, 1070, 1080);
  let y = 1080 - (time - START) * SPEED;
  for (const line of LINES) {
    y += heightOf(line);
    if (line[1] && y > -20 && y < 1150) text(line[0], 1430, y, line[1]);
  }
}
