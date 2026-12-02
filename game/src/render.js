// 相机与世界渲染：静态层预渲染到离屏画布（沙地、路面、路缘、装饰、
// 绿洲、看台、龙门架），每帧只画可见区域 + 胎痕 + 粒子 + 六台车。
import { CONFIG } from './config.js';
import { SAMPLES, TRACK_LENGTH, WORLD, DECORATIONS, pointAt, mulberry32 } from './track.js';
import { drawCar } from './car.js';

const ROAD = CONFIG.roadHalfWidth;

// ---- 静态背景：世界包围盒大小的离屏画布 ----
function buildBackground() {
  const w = Math.ceil(WORLD.maxX - WORLD.minX);
  const h = Math.ceil(WORLD.maxY - WORLD.minY);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const ox = -WORLD.minX, oy = -WORLD.minY;
  ctx.translate(ox, oy);

  // 沙地
  ctx.fillStyle = '#e3c98f';
  ctx.fillRect(WORLD.minX, WORLD.minY, w, h);
  // 沙粒噪点（种子固定）
  const rng = mulberry32(CONFIG.seed + 7);
  for (let i = 0; i < 2600; i++) {
    const x = WORLD.minX + rng() * w;
    const y = WORLD.minY + rng() * h;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(120,90,40,0.16)' : 'rgba(255,240,200,0.20)';
    ctx.fillRect(x, y, 2.5, 2.5);
  }
  // 沙丘纹理：几道淡色弧线
  ctx.strokeStyle = 'rgba(160,120,60,0.18)';
  ctx.lineWidth = 26;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(WORLD.minX + rng() * w, WORLD.minY + rng() * h, 180 + rng() * 260, rng() * 3, rng() * 3 + 1.6);
    ctx.stroke();
  }

  // 绿洲水塘（内场装饰）
  const o = DECORATIONS.oasis;
  ctx.fillStyle = '#7ec8c9';
  ctx.beginPath(); ctx.ellipse(o.x, o.y, o.r, o.r * 0.72, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a8dfe0';
  ctx.beginPath(); ctx.ellipse(o.x - 18, o.y - 12, o.r * 0.62, o.r * 0.42, 0.3, 0, Math.PI * 2); ctx.fill();

  // 路面多边形（左右边缘点列围成）
  const left = [], right = [];
  for (const s of SAMPLES) {
    const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
    left.push([s.x + nx * ROAD, s.y + ny * ROAD]);
    right.push([s.x - nx * ROAD, s.y - ny * ROAD]);
  }
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  for (const p of left) ctx.lineTo(p[0], p[1]);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath();
  ctx.fillStyle = '#3d3a38';
  ctx.fill();

  // 路面中心虚线（每 90 单位一段）
  ctx.strokeStyle = 'rgba(240,230,200,0.75)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  ctx.moveTo(SAMPLES[0].x, SAMPLES[0].y);
  for (const s of SAMPLES) ctx.lineTo(s.x, s.y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // 红白路缘：沿两侧边缘每 70 单位交替
  for (let side = 0; side < 2; side++) {
    const edge = side === 0 ? left : right;
    for (let i = 0; i < edge.length; i += 8) {
      const a = edge[i], b = edge[(i + 8) % edge.length];
      ctx.strokeStyle = (Math.floor(i / 8) % 2 === 0) ? '#d8442c' : '#f5f0e6';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
  }

  // 起点黑白格终点线
  const sp = pointAt(0);
  const fx = Math.cos(sp.angle), fy = Math.sin(sp.angle);
  const px = -fy, py = fx;
  const cell = 15;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 10; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f5f5';
      const cx = sp.x + px * (-ROAD + c * cell) + fx * (r * 12 - 12);
      const cy = sp.y + py * (-ROAD + c * cell) + fy * (r * 12 - 12);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(sp.angle + Math.PI / 2);
      ctx.fillRect(-cell / 2, -6, cell, 12);
      ctx.restore();
    }
  }

  // 看台：起点直道西侧色块 + 观众点（西移，避免在 S 弯/发夹镜头边缘被裁）
  ctx.fillStyle = '#8c6fb8';
  ctx.fillRect(100, 700, 130, 560);
  ctx.fillStyle = '#6d4f9e';
  ctx.fillRect(100, 700, 130, 28);
  const rng2 = mulberry32(CONFIG.seed + 21);
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = ['#ff5a4e', '#ffd23e', '#4ecdc4', '#f5f0e6', '#2f6fe3'][i % 5];
    ctx.fillRect(112 + rng2() * 106, 740 + rng2() * 500, 5, 5);
  }

  // 装饰：仙人掌 / 岩石 / 棕榈
  for (const d of DECORATIONS.items) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(d.s, d.s);
    if (d.kind === 'cactus') {
      ctx.fillStyle = '#3f8f4f';
      ctx.fillRect(-5, -26, 10, 34);
      ctx.fillRect(-14, -14, 9, 6);
      ctx.fillRect(-14, -14, 6, 16);
      ctx.fillRect(5, -18, 9, 6);
      ctx.fillRect(8, -18, 6, 18);
    } else if (d.kind === 'rock') {
      ctx.fillStyle = '#9a8a74';
      ctx.beginPath();
      ctx.moveTo(-14, 6); ctx.lineTo(-8, -10); ctx.lineTo(8, -12); ctx.lineTo(15, 4); ctx.lineTo(6, 9);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b5a48a';
      ctx.beginPath();
      ctx.moveTo(-8, -10); ctx.lineTo(8, -12); ctx.lineTo(4, -2); ctx.lineTo(-6, 0);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = '#7a5a34';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -30); ctx.stroke();
      ctx.fillStyle = '#2f9e4f';
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + d.r;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 16, -30 + Math.sin(a) * 8, 18, 5, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 龙门架：起点线上方横杆 + APEX DUNES 字
  ctx.save();
  ctx.translate(sp.x, sp.y);
  ctx.rotate(sp.angle + Math.PI / 2);
  ctx.fillStyle = '#1c1c22';
  ctx.fillRect(-ROAD - 14, -86, 18, 172);
  ctx.fillRect(ROAD - 4, -86, 18, 172);
  ctx.fillRect(-ROAD - 14, -86, 2 * ROAD + 28, 20);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('APEX DUNES', 0, -76);
  ctx.restore();

  return { canvas: cv, w, h };
}

let background = null;
export function getBackground() {
  if (!background) background = buildBackground();
  return background;
}

// ---- 粒子与胎痕（每局重置） ----
export function createEffects() {
  return { smoke: [], sparks: [], skids: [] };
}

export function spawnSmoke(fx, car, dt) {
  if (car.drifting || car.offroad) {
    const bx = car.x - Math.cos(car.angle) * 14;
    const by = car.y - Math.sin(car.angle) * 14;
    fx.smoke.push({ x: bx, y: by, life: 0.9, max: 0.9, size: 10 + Math.random() * 6, drift: car.drifting });
    if (fx.smoke.length > 220) fx.smoke.shift();
  }
  if (car.drifting) {
    const fx2 = Math.cos(car.angle), fy2 = Math.sin(car.angle);
    const rx = -fy2, ry = fx2;
    for (const side of [-1, 1]) {
      const px = car.x - fx2 * 14 + rx * side * 8;
      const py = car.y - fy2 * 14 + ry * side * 8;
      fx.skids.push({ x1: px, y1: py, x2: px - car.vx * dt, y2: py - car.vy * dt, life: 5 });
    }
    if (fx.skids.length > 600) fx.skids.splice(0, fx.skids.length - 600);
  }
}

export function updateEffects(fx, dt) {
  for (const s of fx.smoke) { s.life -= dt; s.size += dt * 26; }
  fx.smoke = fx.smoke.filter((s) => s.life > 0);
  for (const k of fx.skids) k.life -= dt;
  fx.skids = fx.skids.filter((k) => k.life > 0);
}

// ---- 主渲染 ----
export function render(ctx, race, fx) {
  const W = CONFIG.canvasWidth, H = CONFIG.canvasHeight;
  const player = race.player;
  const bg = getBackground();

  // 相机：玩家前方略偏，带速度前视；钳制在世界内
  const look = Math.min(130, player.speed * 0.22);
  const cx = player.x + Math.cos(player.angle) * look;
  const cy = player.y + Math.sin(player.angle) * look;
  const camX = Math.max(W / 2 - 40, Math.min(WORLD.maxX - W / 2 + 40, cx)) - W / 2;
  const camY = Math.max(H / 2 - 40, Math.min(WORLD.maxY - H / 2 + 40, cy)) - H / 2;

  ctx.save();
  ctx.translate(-Math.round(camX), -Math.round(camY));
  // 静态层
  ctx.drawImage(bg.canvas, WORLD.minX, WORLD.minY);
  // 胎痕
  ctx.strokeStyle = 'rgba(20,16,12,0.5)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const k of fx.skids) {
    ctx.globalAlpha = Math.min(0.55, k.life / 5);
    ctx.beginPath();
    ctx.moveTo(k.x1, k.y1);
    ctx.lineTo(k.x2, k.y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // 烟尘
  for (const s of fx.smoke) {
    ctx.globalAlpha = (s.life / s.max) * (s.drift ? 0.5 : 0.35);
    ctx.fillStyle = s.drift ? '#e8e2d4' : '#d9c08a';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 六台车（按 y 排序无所谓，俯视无遮挡，按名次后画玩家置顶）
  const order = [...race.cars].sort((a, b) => (a.index === 0 ? 1 : 0) - (b.index === 0 ? 1 : 0));
  for (const car of order) drawCar(ctx, car);
  ctx.restore();

  return { camX, camY };
}
