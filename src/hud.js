// The 2D layer: health, rings, chaos bar, boss bar, hints and menus.
// It is drawn with the canvas 2D API on top of the finished 3D picture.
import { STAGES, MAX_HP, COST, SPEAR, SUPER_TIME, FREE_TIME, rank, isSuper, isSlow, inCombo, level, stageId, homingTarget, inBlast, RINGS_PER_HEAL } from './rules.js';
import { strikeState, BLAST_HIT } from './fightMoves.js';
import { laserX } from './attacks.js';
import { GATES, gateX, gateY } from './course.js';
import { styleName } from './skating.js';
import { drawCredits } from './credits.js';
export const screen = document.querySelector('#screen'),
  ctx = screen.getContext('2d', { alpha: false });
const gold = '#ffcd43', cyan = '#63edff', white = '#f9fbff', navy = '#081226cc', red = '#ff644f', grey = '#8b96ae';
const IMPACT = 'Impact, "Arial Narrow Bold", sans-serif';

function text(str, x, y, size, color = white, align = 'left', face = 'Arial') {
  ctx.fillStyle = color;
  ctx.font = (face === 'Arial' ? 'bold ' : 'italic ') + size + 'px ' + face;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}
// A panel with slanted sides. `skew` moves the top edge to the right.
function panel(x, y, w, h, color = navy, skew = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + skew, y);
  ctx.lineTo(x + w + skew, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.fill();
}
const clock = (t) => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');

function attackHint(a) {
  const next = a.strikes.find((s) => !s.done);
  if (next?.wave) return 'SPACE   JUMP THE WAVE';
  if (a.kind === 'laser') return laserX(a) === null ? 'LASER   GET READY TO JUMP' : 'SPACE   JUMP THE LASER';
  if (a.safe !== undefined) return 'SAFE LANE   ' + (a.safe < 0 ? '◄ LEFT' : a.safe > 0 ? 'RIGHT ►' : 'CENTER');
  if (a.kind === 'slam') return 'SLAM   ' + (a.side > 0 ? '◄ GO LEFT' : 'GO RIGHT ►');
  return {
    bump: 'SHOULDER BUMP   DASH AWAY',
    burn: 'BURNING TRAIL   CHANGE LANE',
    spin: 'SPACE  SPACE   HIT HIM BACK',
    teleport: 'DASH WHEN HE FLASHES',
    meteors: 'METEORS   KEEP MOVING',
    barrage: 'SPEARS   KEEP MOVING',
  }[a.kind];
}
// One short instruction for what is happening right now: [text, colour].
function hint(p) {
  const fighting = p.boss && p.stageAge > 2.4;
  if (p.outro) return [p.boss.name + ' DEFEATED', gold];
  if (inCombo(p)) return ['CHAOS COMBO   ' + p.comboHits + ' / 3', gold];
  if (inBlast(p)) return ['CHAOS BLAST', gold];
  if (p.real < p.noticeUntil) return [p.notice, white];
  if (fighting && isSlow(p)) return ['F   CHAOS COMBO', gold];
  if (homingTarget(p)) return ['SPACE   HOMING ATTACK', gold];
  if (p.attack) return [attackHint(p.attack), red];
  if (fighting && p.window > p.time) return ['F   TELEPORT KICK', gold];
  if (fighting && isSuper(p)) return ['F   PUNCH RUSH        E   CHAOS BLAST', gold];
  if (p.chaos >= 100 && !isSuper(p) && !p.boss?.superUsed) return ['E   BECOME SUPER SHADOW', gold];
  if (stageId(p) === 'escape') {
    const next = p.free ? p.gate : Math.min(p.gate, GATES - 1), x = gateX(next), y = gateY(next) - p.alt;
    return ['GATE   ' + (x < -1 ? '◄ LEFT' : x > 1 ? 'RIGHT ►' : 'CENTER') + (y > 1.5 ? '   W  UP' : y < -1.5 ? '   S  DOWN' : '') + '        SPACE   BOOST', gold];
  }
  if (isSuper(p) && !p.boss) return ['W / S   FLY UP AND DOWN        SPACE   BOOST', gold];
  if (p.free && p.stageAge < 8) return ['E   BECOME SUPER SHADOW', gold];
  const o = p.objects.find((q) => !q.gone && !q.hit && q.s > p.s && q.s - p.s < p.speed * 1.5);
  if (!o) return null;
  return [{ wall: 'SPACE   JUMP', drone: 'V  OR  CLICK   CHAOS SPEAR', pad: 'BOOST PAD', laser: 'A / D   GO THROUGH THE GAP', capsule: 'HEALTH HIGH ON THE WALL' }[o.type] || 'A / D   CHANGE LANE', cyan];
}

function chaosBar(p) {
  const x = 60, y = 985, w = 520, golden = isSuper(p);
  const full = golden ? Math.min(1, p.superLeft / SUPER_TIME) : p.chaos / 100;
  panel(x - 15, y - 62, w + 50, 110, navy, 20);
  text(golden ? 'SUPER SHADOW' : 'CHAOS LEVEL ' + level(p), x + 20, y - 18, 34, golden ? gold : level(p) > 2 ? red : white, 'left', IMPACT);
  text(Math.round(p.speed * 3.6) + ' km/h', x + w, y - 18, 28, cyan, 'right');
  panel(x, y, w, 26, '#33405e', 8);
  const fill = ctx.createLinearGradient(x, 0, x + w, 0);
  fill.addColorStop(0, golden ? '#ff9d1e' : '#b3140a');
  fill.addColorStop(1, golden ? '#fff1a8' : '#ff8a3c');
  panel(x, y, w * full, 26, fill, 8);
  if (!golden) for (const mark of [0.34, 0.67]) panel(x + w * mark, y, 4, 26, '#0a1020', 8);
}
function abilities(p) {
  const golden = isSuper(p);
  const slots = [
    ['V', golden ? 'SPEARS' : 'SPEAR', golden ? (p.loads ? p.loads + ' / ' + SPEAR.loads : 'reload ' + Math.ceil(p.reload)) : COST.spear + ' rings', golden ? p.loads > 0 : p.rings >= COST.spear],
    ['F', golden ? 'RUSH' : 'KICK', golden ? 'free' : 'after dodge', p.boss && (golden || p.window > p.time || isSlow(p))],
    ['X', 'CONTROL', COST.control + ' chaos', golden || p.chaos >= COST.control],
    ['E', golden ? 'BLAST' : 'SUPER', golden ? 'ends Super' : p.boss?.superUsed ? 'used' : p.free ? 'any time' : 'full bar', golden || p.free || (p.chaos >= 100 && !p.boss?.superUsed)],
  ];
  slots.forEach(([key, name, cost, ready], i) => {
    const x = 1262 + i * 152;
    panel(x, 923, 140, 110, ready ? '#12233fee' : '#08122699', 12);
    if (ready) panel(x, 1028, 140, 6, gold);
    text(key, x + 74, 968, 42, ready ? gold : grey, 'center', IMPACT);
    text(name, x + 72, 996, 19, ready ? white : grey, 'center');
    text(cost, x + 70, 1018, 15, grey, 'center');
  });
}
function status(p) {
  panel(45, 42, 330, 148, navy, 20);
  // Thin bar: rings collected towards the next point of health.
  panel(72, 164, 268, 8, '#33405e', 3);
  panel(72, 164, (268 * p.healRings) / RINGS_PER_HEAL, 8, '#59f08a', 3);
  const glow = p.real - p.healed < 0.8;
  ctx.lineWidth = 8;
  ctx.strokeStyle = gold;
  ctx.beginPath();
  ctx.arc(108, 92, 20, 0, Math.PI * 2);
  ctx.stroke();
  text(p.rings, 148, 112, 54, white, 'left', IMPACT);
  text('RINGS', 345, 106, 22, gold, 'right');
  for (let i = 0; i < MAX_HP; i++)
    panel(72 + i * 55, 138, 48, 14, i < p.hp ? (glow ? '#59f08a' : p.hp < 3 ? red : cyan) : '#424960', 5);
}
function score(p) {
  panel(1560, 42, 300, 130, navy, 20);
  text(clock(p.free ? Math.max(0, FREE_TIME - p.real) : p.real), 1850, 104, 50, white, 'right', IMPACT);
  text(p.score + ' PTS', 1845, 148, 26, cyan, 'right');
}
function topBar(p) {
  const b = p.boss;
  if (b) {
    const w = 760, x = 580;
    text(b.name, 960, 78, 44, white, 'center', IMPACT);
    panel(x - 5, 95, w + 10, 28, navy, 8);
    panel(x, 99, w, 20, '#4a2230', 6);
    // A pale bar follows slowly, so you can see how much the last hit took.
    b.shown = Math.max(b.hp, (b.shown ?? b.max) - b.max * 0.006);
    panel(x, 99, (w * b.shown) / b.max, 20, '#ffe0b0', 6);
    panel(x, 99, (w * b.hp) / b.max, 20, b.hp <= b.max / 2 ? '#ff3a20' : b.id === 'doom' ? '#ff7a30' : '#c04dff', 6);
    panel(x + w / 2, 99, 4, 20, '#0a1020', 6);
    return;
  }
  text(STAGES[p.stage].name, 960, 78, 30, white, 'center', IMPACT);
  if (!p.objects.length) return;
  const end = p.objects.at(-1).s + 60;
  panel(745, 92, 430, 8, '#33405e');
  panel(745, 92, 430 * Math.min(1, (p.s - p.stageStart) / (end - p.stageStart)), 8, gold);
}
function screenEffects(p) {
  // Red edges when hurt, blue edges during Chaos Control, a flash for Super and Blast.
  const pain = p.real - p.superAt < 0.7 ? 0 : Math.max(0, 1 - (p.real - p.hurt) / 0.6);
  if (pain || isSlow(p)) {
    const c = pain ? '255,30,10' : '40,130,255';
    const g = ctx.createRadialGradient(960, 540, 380, 960, 540, 1150);
    g.addColorStop(0, `rgba(${c},0)`);
    g.addColorStop(1, `rgba(${c},${pain ? 0.75 * pain : 0.5})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1920, 1080);
  }
  const flash = Math.max(0, 1 - Math.min(p.real - p.superAt, p.real < p.blast + BLAST_HIT ? 9 : 2.5 * (p.real - p.blast - BLAST_HIT)) / 0.35);
  if (!flash) return;
  ctx.fillStyle = `rgba(255,238,190,${0.85 * flash})`;
  ctx.fillRect(0, 0, 1920, 1080);
}

function menu(p, mode) {
  const first = mode === 'menu', paused = mode === 'paused', win = p.result === 'win';
  const shade = ctx.createLinearGradient(0, 0, 1350, 0);
  shade.addColorStop(0, '#020719f5');
  shade.addColorStop(0.5, '#040a1dc0');
  shade.addColorStop(1, '#02081400');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 1920, 1080);
  const top = win ? (p.free ? 'TWO MINUTES ARE OVER' : 'THE SUN RISES') : first ? 'A CHAOS PURSUIT' : (p.free ? 'FREE RUN' : `STAGE ${p.stage + 1} / 5`) + '   ' + STAGES[p.stage].name;
  text(top, 112, 150, 30, cyan);
  const [a, b] = first ? ['NIGHT', 'SKATE'] : paused ? ['PIT', 'STOP'] : win ? (p.free ? ['FREE', 'RUN'] : ['STAGE', 'CLEAR']) : ['SHADOW', 'DOWN'];
  text(a, 108, 335, 190, white, 'left', IMPACT);
  text(b, 92, 500, 190, gold, 'left', IMPACT);
  if (first || paused) {
    const rows = [
      ['A  D', 'Steer.  Double-tap to dash'],
      ['SPACE', 'Jump.  Again in the air: homing attack'],
      ['V / CLICK', 'Chaos Spear, 5 rings'],
      ['F', 'Teleport kick after a clean dodge'],
      ['X', 'Chaos Control: slow time, then F for a combo'],
      ['E', 'Super Shadow when the chaos bar is full'],
      ['W  S', 'Faster, slower.  Super Shadow: fly up and down'],
    ];
    rows.forEach(([key, action], i) => {
      text(key, 112, 570 + i * 43, 27, gold);
      text(action, 300, 570 + i * 43, 27);
    });
  } else if (win && p.free) {
    text(p.score + ' PTS', 112, 645, 110, gold, 'left', IMPACT);
    text(`Rings ${p.pickups}     Perfect lines ${p.patterns}     Top speed ${Math.round(p.best * 3.6)} km/h`, 112, 730, 32, cyan);
  } else if (win) {
    text('RANK', 112, 625, 44);
    text(rank(p), 260, 645, 130, gold, 'left', IMPACT);
    text(`TIME  ${clock(p.total)}      SCORE  ${p.score}`, 112, 715, 34);
    text(`Dodges ${p.dodges}/${p.attacks}     Rings ${p.pickups}     Smashed ${p.smashed}     Retries ${p.deaths}`, 112, 770, 28, cyan);
  } else text(p.boss ? 'The boss gets weaker every time you try again.' : 'Try this stage again.', 112, 600, 32);
  panel(112, 876, 470, 92, gold, 22);
  const action = first ? 'START' : paused ? 'RESUME' : win ? 'PLAY AGAIN' : 'TRY AGAIN';
  text(action + '   /   ENTER', 358, 936, 34, '#081025', 'center');
  if (first) {
    panel(612, 876, 470, 92, cyan, 22);
    text('FREE RUN   /   F', 858, 936, 34, '#081025', 'center');
    text('2 minutes, no enemies', 858, 1000, 24, cyan, 'center');
  }
  text('T   SKATING STYLE:  ' + styleName(), 112, 1000, 24, gold);
  text('Drag  look around     C  camera     M  mute     Esc  pause     R  restart' + (first ? '' : '     Q  main menu'), 112, 1045, 24, grey);
}

let shown = 1;
// Draw panels scaled towards a point of the screen: the left one, then the right one.
function inCorner(x, y, left, right, rightX) {
  for (const [at, draw] of [[x, left], [rightX, right]]) {
    if (!draw) continue;
    ctx.save();
    ctx.globalAlpha = shown;
    ctx.translate(at, y);
    ctx.scale(0.64, 0.64);
    ctx.translate(-at, -y);
    draw();
    ctx.restore();
  }
}
export function hud(p, mode, options) {
  if (mode === 'finish') {
    drawCredits(ctx, (str, x, y, size) => text(str, x, y, size, size > 60 ? gold : size === 26 ? cyan : white, 'center', size > 45 ? IMPACT : 'Arial'), options.finish);
    ctx.globalAlpha = Math.max(0, Math.min(1, 4 - options.finish));
    text('FREEDOM', 960, 190, 120, gold, 'center', IMPACT);
    ctx.globalAlpha = 1;
    return text('ENTER   SKIP', 60, 1040, 22, grey);
  }
  if (mode !== 'play') return menu(p, mode);
  screenEffects(p);
  // Panels are drawn at 64% size around their corner. They fade out during kicks.
  const busy = strikeState(p) || inBlast(p);
  shown += ((busy ? 0.15 : 1) - shown) * 0.15;
  inCorner(20, 20, () => status(p), () => score(p), 1900);
  inCorner(960, 20, () => topBar(p));
  inCorner(20, 1060, () => chaosBar(p), () => abilities(p), 1900);
  if (p.stageAge < 2.2) {
    // Stage name card
    const k = Math.min(1, p.stageAge * 5, (2.2 - p.stageAge) * 4);
    ctx.globalAlpha = k;
    panel(0, 640, 1920, 150, '#050a1ab0');
    text(p.free ? 'FREE RUN' : 'STAGE ' + (p.stage + 1), 960, 683, 30, cyan, 'center');
    text(STAGES[p.stage].name, 960 + 60 * (1 - k), 765, 92, gold, 'center', IMPACT);
    ctx.globalAlpha = 1;
  } else {
    const h = hint(p);
    if (h) {
      ctx.font = 'italic 40px ' + IMPACT;
      const w = ctx.measureText(h[0]).width + 90;
      ctx.save();
      ctx.translate(960, 1040);
      ctx.scale(0.66, 0.66);
      panel(-w / 2, -70, w, 70, navy, 18);
      text(h[0], 6, -20, 40, h[1], 'center', IMPACT);
      ctx.restore();
    }
  }
  const up = p.real - p.levelUp;
  if (up < 0.9 && !isSuper(p) && !inCombo(p)) {
    ctx.globalAlpha = 1 - up / 0.9;
    text('CHAOS LEVEL ' + level(p), 960, 330 - up * 60, 84, '#ff7a3c', 'center', IMPACT);
    ctx.globalAlpha = 1;
  }
  const corner = [options.muted ? 'MUSIC OFF' : '', options.fps ? options.fps + ' FPS' : ''].join('  ');
  if (corner.trim()) text(corner, 1850, 205, 22, white, 'right');
}
