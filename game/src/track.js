// 赛道：控制点 + Catmull-Rom 样条 → 密集点列 → 路面几何、检查点、装饰布点。
// 形状：一圈顺时针环线，西侧长直道起步，西南角 T1「蝎尾钩」发夹弯，
// 南侧 T2–T3「双蛇」S 弯，东侧 T4「新月」高速长弯，北侧直道回终点。
import { CONFIG } from './config.js';

// 控制点（世界坐标，y 向下；按行进顺序闭合）
export const CONTROL_POINTS = [
  [400, 1400], // 起点 / 终点线
  [400, 500], // 西侧长直道
  [700, 380],
  [1200, 350],
  [1700, 380], // 北侧直道
  [2050, 450],
  [2300, 700],
  [2350, 1000],
  [2200, 1250], // T4 新月长弯
  [1900, 1400],
  [1600, 1500],
  [1350, 1600],
  [1150, 1450],
  [950, 1600],
  [750, 1500], // T2–T3 双蛇 S 弯
  [500, 1680],
  [340, 1840],
  [200, 1700],
  [240, 1470], // T1 蝎尾钩发夹弯（西移，与直道拉开）
];

// 弯道在赛道上的大致弧长位置（分数），供介绍屏与小地图标注
export const CORNER_ARCS = [
  { id: 'T1', frac: 0.93 },
  { id: 'T2–T3', frac: 0.78 },
  { id: 'T4', frac: 0.55 },
];

// 固定种子伪随机（mulberry32），装饰与 AI 微差同源
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// 采样：每段 48 点；附切线角、累积弧长
function buildSamples() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  const per = 48;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) raw.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % raw.length];
    if (i > 0) total += Math.hypot(x - raw[i - 1][0], y - raw[i - 1][1]);
    samples.push({ x, y, dist: total, angle: Math.atan2(ny - y, nx - x) });
  }
  // 闭合段长度补进总长
  total += Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]);
  return { samples, total };
}

const built = buildSamples();
export const SAMPLES = built.samples;
export const TRACK_LENGTH = built.total;

// 世界包围盒（相机与小地图用）
export const WORLD = (() => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of SAMPLES) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  const m = 260;
  return { minX: minX - m, minY: minY - m, maxX: maxX + m, maxY: maxY + m };
})();

// 检查点：沿弧长等距
export const CHECKPOINTS = Array.from({ length: CONFIG.checkpointCount }, (_, i) => ({
  index: i,
  dist: (i / CONFIG.checkpointCount) * TRACK_LENGTH,
}));

// 弧长 → 采样点（插值）
export function pointAt(dist) {
  const d = ((dist % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const arr = SAMPLES;
  let lo = 0, hi = arr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (arr[mid].dist <= d) lo = mid; else hi = mid - 1;
  }
  const a = arr[lo];
  const b = arr[(lo + 1) % arr.length];
  const seg = (b.dist - a.dist + TRACK_LENGTH) % TRACK_LENGTH || 1;
  const t = Math.min(1, Math.max(0, (d - a.dist + TRACK_LENGTH) % TRACK_LENGTH / seg));
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: a.angle,
    index: lo,
    dist: d,
  };
}

// 最近采样点：全扫描（912 点 × 6 车，每帧可忽略）
export function nearestSample(x, y, hint = 0) {
  let best = hint, bestD = Infinity;
  for (let i = 0; i < SAMPLES.length; i++) {
    const dx = SAMPLES[i].x - x, dy = SAMPLES[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD), arc: SAMPLES[best].dist };
}

// 该点前方弧长处的曲率（1/半径），AI 预刹用
export function curvatureAt(dist, ahead = 120) {
  const a = pointAt(dist + ahead * 0.4);
  const b = pointAt(dist + ahead);
  let d = b.angle - a.angle;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d) / (ahead * 0.6);
}

// 装饰布点：种子随机，离路面 ≥150，内场一处绿洲水塘
export function buildDecorations() {
  const rng = mulberry32(CONFIG.seed);
  const items = [];
  const kinds = ['cactus', 'rock', 'palm', 'cactus', 'rock'];
  let tries = 0;
  while (items.length < 46 && tries < 600) {
    tries++;
    const x = WORLD.minX + 60 + rng() * (WORLD.maxX - WORLD.minX - 120);
    const y = WORLD.minY + 60 + rng() * (WORLD.maxY - WORLD.minY - 120);
    const near = nearestSample(x, y);
    if (near.dist < 150) continue;
    // 避开绿洲
    if (Math.hypot(x - 1400, y - 900) < 190) continue;
    items.push({ kind: kinds[Math.floor(rng() * kinds.length)], x, y, s: 0.7 + rng() * 0.7, r: rng() * Math.PI * 2 });
  }
  return { items, oasis: { x: 1400, y: 900, r: 120 } };
}

export const DECORATIONS = buildDecorations();

// 弯道标注点（介绍屏 / 小地图用）
export function cornerPoints() {
  return CORNER_ARCS.map((c) => ({ ...c, ...pointAt(c.frac * TRACK_LENGTH) }));
}
