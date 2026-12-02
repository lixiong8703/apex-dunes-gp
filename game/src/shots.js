// 截图场景模式：?shot=grid|race|drift|finish&seed=
// 把比赛摆到指定确定性场景并渲染一帧（游戏自身功能，也可当演示模式）。
// 全部摆位用赛道真实几何算出，HUD 数字与画面状态一一对应。
import { CONFIG } from './config.js';
import { pointAt, TRACK_LENGTH } from './track.js';
import { resetToGrid, updatePositions } from './race.js';
import { createEffects } from './render.js';

function placeAtArc(car, arc, lateral, speed) {
  const p = pointAt(arc);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  car.x = p.x + nx * lateral;
  car.y = p.y + ny * lateral;
  car.angle = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  car.speed = speed;
  car.arc = ((arc % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  car.unwrapped = car.arc;
  car.lap = 0;
  car.checkpoints = 0;
  car.finished = false;
  car.offroad = false;
  car.drifting = false;
}

function setLapState(car, lap, lapStart, last, best) {
  car.lap = lap;
  car.lapStart = lapStart;
  car.lastLapTime = last;
  car.bestLapTime = best;
  car.unwrapped = lap * TRACK_LENGTH + car.arc;
}

// 发车格：红灯亮 3 盏，6 车两列停在终点线后
export function shotGrid(race) {
  resetToGrid(race);
  race.phase = 'countdown';
  race.phaseT = CONFIG.lightInterval * 2 + 0.2;
  race.lights = 3;
  return createEffects();
}

// 比赛中段：双蛇 S 弯，玩家第 3 名，LAP 2/3，速度约 140
export function shotRace(race) {
  const L = TRACK_LENGTH;
  const base = 0.78 * L;
  const spots = [
    { arc: base, lat: -18, speed: 400, lap: 1 },
    { arc: base + 95, lat: 26, speed: 412, lap: 1 },
    { arc: base + 190, lat: -30, speed: 405, lap: 1 },
    { arc: base - 85, lat: 24, speed: 396, lap: 1 },
    { arc: base - 170, lat: -24, speed: 402, lap: 1 },
    { arc: base - 260, lat: 14, speed: 390, lap: 1 },
  ];
  // 玩家放第 3：spots 按弧长降序为 1/2/玩家/4/5/6 名
  const order = [0, 2, 1, 3, 4, 5];
  order.forEach((carIdx, i) => {
    const s = spots[i];
    placeAtArc(race.cars[carIdx], s.arc, s.lat, s.speed);
    setLapState(race.cars[carIdx], 1, 61.4, 24.812, 24.103);
  });
  race.time = 61.4 + 24.5;
  race.phase = 'racing';
  race.phaseT = 0;
  updatePositions(race);
  const fx = createEffects();
  // 轻微漂移烟：领跑车刚出弯带一点烟尘
  const lead = race.cars[1];
  for (let i = 0; i < 6; i++) {
    fx.smoke.push({ x: lead.x - Math.cos(lead.angle) * (16 + i * 7), y: lead.y - Math.sin(lead.angle) * (16 + i * 7), life: 0.6, max: 0.9, size: 12 + i * 3, drift: true });
  }
  return fx;
}

// 蝎尾钩漂移：玩家侧滑过发夹弯，烟尘与胎痕清楚，速度约 90
export function shotDrift(race) {
  const L = TRACK_LENGTH;
  const hook = 0.93 * L;
  const player = race.player;
  placeAtArc(player, hook, -12, 258);
  // 侧滑角：车头比行进方向多偏 0.5 rad
  player.angle += 0.5;
  player.drifting = true;
  setLapState(player, 1, 61.4, 24.812, 24.103);
  // 一台 AI 被甩开半个车身
  placeAtArc(race.cars[2], hook - 55, 30, 240);
  setLapState(race.cars[2], 1, 61.4, 25.031, 24.512);
  // 其余 AI 散在前后
  placeAtArc(race.cars[1], hook + 260, -20, 300);
  setLapState(race.cars[1], 1, 61.4, 24.455, 23.980);
  placeAtArc(race.cars[3], hook - 320, -28, 235);
  setLapState(race.cars[3], 1, 61.4, 25.402, 24.877);
  placeAtArc(race.cars[4], hook + 620, 22, 310);
  setLapState(race.cars[4], 1, 61.4, 24.910, 24.310);
  placeAtArc(race.cars[5], hook - 700, 10, 228);
  setLapState(race.cars[5], 1, 61.4, 25.730, 25.010);
  race.time = 61.4 + 26.1;
  race.phase = 'racing';
  race.phaseT = 0;
  updatePositions(race);
  const fx = createEffects();
  // 胎痕：沿玩家身后弯道弧线铺 26 段
  for (let i = 0; i < 26; i++) {
    const p = pointAt(hook - 12 - i * 9);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    for (const side of [-1, 1]) {
      fx.skids.push({
        x1: p.x + nx * (side * 8 - 12), y1: p.y + ny * (side * 8 - 12),
        x2: p.x + nx * (side * 8 - 12) - Math.cos(p.angle) * 8, y2: p.y + ny * (side * 8 - 12) - Math.sin(p.angle) * 8,
        life: 4.5,
      });
    }
  }
  // 烟尘：玩家车尾一团
  for (let i = 0; i < 10; i++) {
    fx.smoke.push({
      x: player.x - Math.cos(player.angle) * (18 + i * 6) + (i % 3 - 1) * 8,
      y: player.y - Math.sin(player.angle) * (18 + i * 6) + (i % 2) * 10 - 5,
      life: 0.5 + (i % 4) * 0.1, max: 0.9, size: 10 + i * 1.8, drift: true,
    });
  }
  return fx;
}

// 结算屏：玩家第 2 名完赛，6 台全列
export function shotFinish(race) {
  resetToGrid(race); // 先摆车，避免 (0,0) 处出现未摆位的车
  race.phase = 'results';
  race.phaseT = 0;
  race.results = [
    { pos: 1, index: 1, name: 'RAY', color: '#e33b2f', number: 11, total: 78.412, best: 24.455, finished: true },
    { pos: 2, index: 0, name: 'YOU', color: '#ff7a1a', number: 7, total: 79.038, best: 24.103, finished: true },
    { pos: 3, index: 2, name: 'KAI', color: '#2f6fe3', number: 23, total: 79.864, best: 24.512, finished: true },
    { pos: 4, index: 3, name: 'MIA', color: '#27a35c', number: 5, total: 81.205, best: 24.877, finished: true },
    { pos: 5, index: 4, name: 'ZED', color: '#7b4fd0', number: 88, total: 82.441, best: 24.310, finished: true },
    { pos: 6, index: 5, name: 'LEO', color: '#f2f2ee', number: 44, total: 84.072, best: 25.010, finished: true },
  ];
  return createEffects();
}

export function setupShot(race, name) {
  if (name === 'grid') return shotGrid(race);
  if (name === 'race') return shotRace(race);
  if (name === 'drift') return shotDrift(race);
  if (name === 'finish') return shotFinish(race);
  return null;
}
