import { grade, isSuper } from './race.js';
import { gates } from './course.js';
export const screen = document.querySelector('#screen'),
  ctx = screen.getContext('2d', { alpha: false });
const gold = '#ffcd43',
  cyan = '#63edff',
  white = '#f9fbff',
  navy = '#081226de',
  red = '#ff644f';
function text(str, x, y, size, c = white, align = 'left', face = 'Arial') {
  ctx.fillStyle = c;
  ctx.font = (face === 'Arial' ? 'bold ' : '') + size + 'px ' + face;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}
function panel(x, y, w, h, c = navy) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}
export function hud(p, mode, muted, fps) {
  const t = p.time;
  if (mode === 'finish') {
    text('FINISH', 960, 151, 55, gold, 'center', 'Impact, sans-serif');
    return;
  }
  if (mode !== 'race') {
    const menu = mode === 'menu',
      paused = mode === 'paused',
      win = p.result === 'Stage clear';
    const g = ctx.createLinearGradient(0, 0, 1300, 0);
    g.addColorStop(0, '#020719fb');
    g.addColorStop(0.53, '#040a1dda');
    g.addColorStop(1, '#02081400');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1920, 1080);
    text('B R E A K A W A Y     /     6 0   S E C', 110, 136, 26, cyan);
    ctx.save();
    ctx.translate(117, 334);
    ctx.transform(1, 0, -0.17, 1, 0, 0);
    text(
      menu ? 'NIGHT' : paused ? 'PIT' : win ? 'STAGE' : 'RUN',
      0,
      0,
      190,
      white,
      'left',
      'Impact, sans-serif',
    );
    text(
      menu ? 'SKATE' : paused ? 'STOP' : win ? 'CLEAR' : 'OVER',
      0,
      157,
      190,
      gold,
      'left',
      'Impact, sans-serif',
    );
    ctx.restore();
    if (menu || paused) {
      text('Break both shields. Clear 3 of 4 exit gates.', 110, 583, 34);
      text('A / D   Steer      W / S   Pace      Space   Jump', 110, 658, 28);
      text('A/D ×2 dodge   •   Evade then F   −20', 110, 710, 28);
      text('Super 50   •   X → F combo    B blast    V spear', 110, 762, 28);
    } else {
      text(
        win ? 'RANK   ' + grade(p) + '     /     ' + p.dodges + ' EVADES' : p.result,
        110,
        598,
        44,
        win ? cyan : red,
      );
      text(
        p.score + '  PTS      ' + p.broken + '/2  SHIELDS      ' + p.exit + '/4  GATES',
        110,
        691,
        32,
      );
    }
    panel(110, 839, 475, 96, gold);
    text(
      (menu ? 'START' : paused ? 'RESUME' : 'RETRY') + '    /    ENTER',
      347,
      902,
      34,
      '#081025',
      'center',
    );
    text('C  Camera    •    Drag to orbit    •    M  Audio    •    Esc  Pause', 110, 1001, 24);
    return;
  }
  panel(55, 45, 300, 126);
  ctx.lineWidth = 7;
  ctx.strokeStyle = gold;
  ctx.beginPath();
  ctx.arc(99, 92, 19, 0, Math.PI * 2);
  ctx.stroke();
  text(p.rings, 139, 110, 49);
  text('RINGS', 329, 104, 22, gold, 'right');
  for (let i = 0; i < 5; i++)
    panel(82 + i * 50, 134, 44, 11, i < p.hp ? (p.hp < 3 ? red : cyan) : '#424960');
  panel(1585, 45, 280, 126);
  text((60 - t).toFixed(1) + ' s', 1836, 106, 48, white, 'right');
  text(p.score + ' PTS', 1836, 146, 25, cyan, 'right');
  text(
    ['01   /   GATHER', '02   /   ECLIPSE', '03   /   OVERDRIVE', '04   /   BREAKAWAY'][p.phase],
    960,
    82,
    30,
    white,
    'center',
  );
  for (let i = 0; i < 4; i++) {
    panel(745 + i * 110, 104, 101, 6, '#53647d');
    panel(
      745 + i * 110,
      104,
      101 * Math.min(1, Math.max(0, (t - [0, 20, 40, 55][i]) / [20, 20, 15, 5][i])),
      6,
      gold,
    );
  }
  let msg = 'Rings +1   •   Large rings +5',
    c = cyan;
  if (p.lock) {
    msg = 'MISSILE    /    SIDESTEP';
    c = red;
  } else if (t > 9.35 && t < 11) msg = t < 10.46 ? 'BARRIER AHEAD' : 'SPACE    /    JUMP';
  else if (t >= 12.4 && t < 14 && p.ball < 0) msg = 'SPACE ×2   /   CHAOS BALL';
  else if (t >= 14 && t < 15 && p.spinHit) msg = 'DRONE DOWN   +10';
  else if (t >= 16 && t < 18) msg = 'Eclipse inbound';
  if (t - p.ball < 0.72) msg = p.spinHit ? 'DRONE DOWN   +10' : 'CHAOS BALL';
  if (t >= 35 && t < 40) msg = 'Save 50 rings for Super';
  if (p.active) {
    if (p.guard > 0) {
      const w = p.warn;
      if (w) {
        msg =
          w.kind === 'wave'
            ? 'SPACE    /    JUMP'
            : w.kind === 'rush'
              ? 'TACKLE    /    SIDESTEP'
              : w.kind === 'split'
                ? 'SAFE    /    ' + (w.safe === 0 ? 'CENTER' : w.safe < 0 ? 'LEFT' : 'RIGHT')
                : w.kind === 'barrage'
                  ? 'BARRAGE   /   DODGE OR BLAST'
                  : 'DODGE THE RED LANE';
        c = red;
      } else if (p.window > t) {
        msg = 'F    /    SNAP KICK   −20';
        c = gold;
      } else msg = isSuper(p) && !p.used ? 'V    /    CHAOS SPEAR' : 'Watch Eclipse';
      panel(820, 127, 280, 12, '#485273');
      panel(820, 127, (280 * p.guard) / (p.phase === 1 ? 50 : 75), 12, red);
      text('ECLIPSE   ' + (p.guard + (p.phase === 1 ? 75 : 0)) + ' HP', 960, 168, 20, white, 'center');
    } else
      msg =
        p.phase === 1
          ? 'Shield down   •   Save 50 for Super'
          : 'Shield down   •   Get ready for the gates';
    if (p.phase === 2 && !isSuper(p)) msg += '   /   Need 50 for Super';
  }
  if (p.phase === 3) {
    msg =
      'GATES   ' +
      p.exit +
      ' / 3     •     ' +
      (p.gate === 3 ? 'CENTER' : gates[p.gate]?.x < 0 ? 'LEFT' : 'RIGHT');
    c = gold;
  }
  if (p.active && p.guard && isSuper(p)) {
    if (p.real < p.slowUntil) msg = 'CHAOS CONTROL    /    F   COMBO  −20';
    else if (!p.warn && p.window <= t) msg = '';
    const slots = [
      ['X', 'CONTROL', p.controlUsed],
      ['B', 'BLAST', p.blast >= 0],
      ['V', 'SPEAR', p.used],
    ];
    slots.forEach(([key, name, spent], i) => {
      const x = 57 + i * 160;
      panel(x, 955, 150, 56);
      text(key, x + 14, 992, 26, spent ? '#8790a3' : gold);
      text(name, x + 47, 991, 18, spent ? '#8790a3' : white);
      if (spent) panel(x + 12, 1000, 126, 3, '#8790a3');
    });
  }
  if (p.real - p.combo < 2.3) msg = 'CHAOS COMBO    ' + p.comboHits + ' / 4';
  if (t < p.until) msg = p.notice;
  if (!msg) msg = ' ';
  ctx.font = 'bold 27px Arial';
  const w = ctx.measureText(msg).width + 74;
  if (msg.trim()) panel(960 - w / 2, 935, w, 68);
  text(msg, 960, 980, 27, c, 'center');
  if (muted || fps)
    text([muted ? 'MUTED' : '', fps ? fps + ' FPS' : ''].join('  '), 1840, 1025, 22, white, 'right');
}
