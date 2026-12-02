// HUD 与各状态画面：贴边信息、左下小地图、标题 / 介绍 / 结算屏。
// 全部用系统字体、深色描边，保证在沙地上可读。
import { CONFIG, KEYS_HELP } from './config.js';
import { SAMPLES, WORLD, TRACK_LENGTH, pointAt, cornerPoints } from './track.js';
import { fmtTime, playerPosition } from './race.js';
import { getBackground } from './render.js';

const W = CONFIG.canvasWidth;
const H = CONFIG.canvasHeight;

function text(ctx, s, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(10,10,12,0.85)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

// ---- 小地图：整条赛道轮廓 + 6 个车点（玩家白圈） ----
export function drawMinimap(ctx, race) {
  const mw = 236, mh = 158, mx = 18, my = H - mh - 30;
  ctx.save();
  ctx.fillStyle = 'rgba(12,12,16,0.72)';
  ctx.fillRect(mx - 8, my - 8, mw + 16, mh + 26);
  const sx = mw / (WORLD.maxX - WORLD.minX);
  const sy = mh / (WORLD.maxY - WORLD.minY);
  const sc = Math.min(sx, sy);
  const ox = mx + (mw - (WORLD.maxX - WORLD.minX) * sc) / 2;
  const oy = my + (mh - (WORLD.maxY - WORLD.minY) * sc) / 2;
  const X = (x) => ox + (x - WORLD.minX) * sc;
  const Y = (y) => oy + (y - WORLD.minY) * sc;
  ctx.strokeStyle = '#f5f0e6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(X(SAMPLES[0].x), Y(SAMPLES[0].y));
  for (const s of SAMPLES) ctx.lineTo(X(s.x), Y(s.y));
  ctx.closePath();
  ctx.stroke();
  // 弯道名（钳制在小地图框内）
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  for (const c of cornerPoints()) {
    const lx = Math.max(mx + 14, Math.min(mx + mw - 14, X(c.x)));
    ctx.fillText(c.id, lx, Y(c.y) - 6);
  }
  // 终点线标记
  const sp = pointAt(0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(X(sp.x) - 3, Y(sp.y) - 3, 6, 6);
  // 车点
  for (const car of race.cars) {
    ctx.fillStyle = car.spec.color;
    ctx.beginPath();
    ctx.arc(X(car.x), Y(car.y), car.index === 0 ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.index === 0) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  text(ctx, 'APEX DUNES', mx + mw / 2, my + mh + 14, 11, '#f5f0e6', 'center');
  ctx.restore();
}

// ---- 比赛 HUD ----
export function drawHud(ctx, race) {
  const player = race.player;
  const pos = playerPosition(race);
  const lap = Math.min(CONFIG.laps, player.lap + 1);
  // 左上 LAP / POS
  text(ctx, `LAP ${lap}/${CONFIG.laps}`, 24, 52, 30, '#fff');
  text(ctx, `POS ${pos}/6`, 24, 92, 30, pos <= 2 ? '#ffd23e' : '#fff');
  // 右上圈速
  const times = [
    ['TIME', fmtTime(race.time - player.lapStart)],
    ['LAST', fmtTime(player.lastLapTime)],
    ['BEST', fmtTime(player.bestLapTime)],
  ];
  let ty = 44;
  for (const [k, v] of times) {
    text(ctx, k, W - 218, ty, 15, '#cfd2d8', 'left');
    text(ctx, v, W - 24, ty, 17, '#fff', 'right');
    ty += 26;
  }
  // 右下速度
  const kmh = Math.round(player.speed * CONFIG.kmhFactor);
  text(ctx, String(kmh), W - 30, H - 44, 54, '#fff', 'right');
  text(ctx, 'km/h', W - 30, H - 20, 14, '#cfd2d8', 'right');
  const barW = 190;
  ctx.fillStyle = 'rgba(12,12,16,0.7)';
  ctx.fillRect(W - 30 - barW, H - 86, barW, 10);
  ctx.fillStyle = kmh > 165 ? '#e33b2f' : '#ffd23e';
  ctx.fillRect(W - 30 - barW, H - 86, barW * Math.min(1, kmh / 200), 10);
  // 左下小地图
  drawMinimap(ctx, race);
  // 中央提示
  if (race.messageT > 0 && race.message) {
    const big = race.message === 'GO!' || race.message === 'FINISH';
    text(ctx, race.message, W / 2, 190, big ? 64 : 34, race.message === 'WRONG WAY' ? '#ff5a4e' : '#ffd23e', 'center');
  }
  // 发车灯
  if (race.phase === 'countdown' || race.phase === 'grid') {
    const cw = 46, gap = 12, total = 5 * cw + 4 * gap;
    const x0 = (W - total) / 2, y0 = 118;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = 'rgba(12,12,16,0.8)';
      ctx.fillRect(x0 + i * (cw + gap), y0, cw, cw);
      ctx.fillStyle = i < race.lights ? '#ff2e1f' : '#3a1512';
      ctx.beginPath();
      ctx.arc(x0 + i * (cw + gap) + cw / 2, y0 + cw / 2, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    text(ctx, race.phase === 'grid' ? 'GET READY' : 'LIGHTS OUT…', W / 2, y0 + 92, 22, '#fff', 'center');
  }
  // 暂停
  if (race.paused) {
    ctx.fillStyle = 'rgba(10,10,14,0.55)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED', W / 2, H / 2 - 10, 56, '#fff', 'center');
    text(ctx, 'P  继续 · R  重开', W / 2, H / 2 + 40, 20, '#cfd2d8', 'center');
  }
}

// ---- 标题屏 ----
export function drawTitle(ctx, race) {
  const bg = getBackground();
  ctx.save();
  ctx.globalAlpha = 0.35;
  const sc = Math.max(W / bg.w, H / bg.h);
  ctx.translate(W / 2, H / 2);
  ctx.scale(sc, sc);
  ctx.drawImage(bg.canvas, -bg.w / 2, -bg.h / 2);
  ctx.restore();
  ctx.fillStyle = 'rgba(10,10,14,0.62)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'APEX DUNES', W / 2, 190, 84, '#ffd23e', 'center');
  text(ctx, '沙丘大奖赛 · SCORPION TAIL CIRCUIT', W / 2, 238, 26, '#fff', 'center');
  text(ctx, '6 台车 · 3 圈 · 蝎尾钩发夹弯 · 双蛇 S 弯 · 新月长弯', W / 2, 282, 19, '#cfd2d8', 'center');
  // 操作说明
  let y = 350;
  ctx.fillStyle = 'rgba(12,12,16,0.72)';
  ctx.fillRect(W / 2 - 250, y - 28, 500, 30 + KEYS_HELP.length * 30);
  y += 6;
  for (const [k, v] of KEYS_HELP) {
    text(ctx, k, W / 2 - 226, y, 17, '#ffd23e', 'left');
    text(ctx, v, W / 2 - 120, y, 17, '#fff', 'left');
    y += 30;
  }
  text(ctx, '▶  点击 或 按 Enter 开始', W / 2, 690, 26, '#fff', 'center');
  text(ctx, '零网络 · 纯手写 Canvas 2D · 无第三方库', W / 2, 730, 14, '#9aa0a8', 'center');
}

// ---- 赛道介绍屏：全景赛道 + 弯道名 ----
export function drawIntro(ctx, race) {
  const bg = getBackground();
  ctx.save();
  const sc = Math.min((W - 360) / bg.w, (H - 190) / bg.h);
  ctx.translate(30, 96);
  ctx.scale(sc, sc);
  ctx.drawImage(bg.canvas, 0, 0);
  ctx.restore();
  // 右侧信息栏
  const bx = W - 300;
  ctx.fillStyle = 'rgba(12,12,16,0.8)';
  ctx.fillRect(bx, 96, 270, H - 190);
  text(ctx, 'APEX DUNES', bx + 20, 140, 24, '#ffd23e');
  text(ctx, '沙丘大奖赛', bx + 20, 170, 17, '#fff');
  text(ctx, `全长 ${(TRACK_LENGTH / 1000).toFixed(1)} km · 3 圈`, bx + 20, 204, 16, '#cfd2d8');
  text(ctx, '6 台车同场', bx + 20, 230, 16, '#cfd2d8');
  let y = 290;
  for (const c of CONFIG.corners) {
    text(ctx, `${c.id} ${c.name}`, bx + 20, y, 19, '#fff');
    text(ctx, c.note, bx + 20, y + 22, 14, '#cfd2d8');
    y += 56;
  }
  text(ctx, '出赛道 = 沙地减速', bx + 20, y + 8, 15, '#ff9d7a');
  text(ctx, '空格手刹漂移留胎痕', bx + 20, y + 34, 15, '#ff9d7a');
  text(ctx, '▶  点击 或 按 Enter 发车', W / 2, H - 52, 24, '#fff', 'center');
}

// ---- 结算屏 ----
export function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(10,10,14,0.78)';
  ctx.fillRect(0, 0, W, H);
  // 黑白格旗带
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#111' : '#f5f5f5';
    ctx.fillRect(i * 40, 64, 40, 22);
  }
  text(ctx, 'RACE COMPLETE', W / 2, 150, 52, '#ffd23e', 'center');
  const rows = race.results || [];
  const tableW = 760, x0 = (W - tableW) / 2, y0 = 210;
  ctx.fillStyle = 'rgba(20,20,26,0.9)';
  ctx.fillRect(x0, y0, tableW, 56 + rows.length * 44);
  text(ctx, 'POS', x0 + 24, y0 + 38, 16, '#9aa0a8');
  text(ctx, '车手', x0 + 110, y0 + 38, 16, '#9aa0a8');
  text(ctx, '总时间', x0 + 430, y0 + 38, 16, '#9aa0a8');
  text(ctx, '最快圈', x0 + 590, y0 + 38, 16, '#9aa0a8');
  rows.forEach((r, i) => {
    const y = y0 + 56 + i * 44 + 30;
    const isPlayer = r.index === 0;
    if (isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,0.18)';
      ctx.fillRect(x0, y - 30, tableW, 44);
    }
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(x0 + 96, y - 8, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(r.number), x0 + 96, y - 4);
    text(ctx, `${r.pos}`, x0 + 24, y, 19, isPlayer ? '#ffd23e' : '#fff');
    text(ctx, `${r.name}${isPlayer ? '  ★' : ''}`, x0 + 130, y, 19, isPlayer ? '#ffd23e' : '#fff');
    text(ctx, fmtTime(r.total), x0 + 430, y, 18, '#fff');
    text(ctx, fmtTime(r.best), x0 + 590, y, 18, '#fff');
  });
  const playerRow = rows.find((r) => r.index === 0);
  if (playerRow) {
    text(ctx, playerRow.pos === 1 ? '冠军！沙漠属于你。' : `第 ${playerRow.pos} 名完赛。`, W / 2, y0 + 56 + rows.length * 44 + 44, 22, '#fff', 'center');
  }
  text(ctx, '▶  Enter / 点击 再来一局', W / 2, y0 + 56 + rows.length * 44 + 84, 20, '#cfd2d8', 'center');
}
