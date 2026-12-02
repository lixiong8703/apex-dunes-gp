// 比赛状态机与规则：发车格 → 倒计时 → 比赛 → 冲线 → 结算。
// 圈判定 = 依次过完 8 个检查点并越过终点线；名次按（圈数，赛道进度）实时算。
import { CONFIG, CARS } from './config.js';
import { createCar, placeOnGrid, updateCar, collideCars } from './car.js';
import { createAiState, aiDrive, setAiOthers } from './ai.js';
import { pointAt, CHECKPOINTS, TRACK_LENGTH } from './track.js';

export const PHASES = ['title', 'intro', 'grid', 'countdown', 'racing', 'finished', 'results'];

export function createRace() {
  const cars = CARS.map((spec, i) => createCar(spec, i));
  const aiStates = cars.slice(1).map((car, i) => createAiState(car, i));
  setAiOthers(aiStates, cars);
  return {
    phase: 'title',
    time: 0,            // 比赛总计时（发车后）
    phaseT: 0,          // 当前阶段计时
    lights: 0,          // 亮起的红灯数（0–5）
    go: false,
    cars,
    aiStates,
    player: cars[0],
    positions: [0, 1, 2, 3, 4, 5],
    results: null,
    paused: false,
    muted: false,
    message: '',
    messageT: 0,
    raceStartTime: 0,
    introSeen: false,
  };
}

export function resetToGrid(race) {
  const start = pointAt(0);
  race.cars.forEach((car) => placeOnGrid(car, start));
  race.phase = 'grid';
  race.phaseT = 0;
  race.lights = 0;
  race.go = false;
  race.time = 0;
  race.results = null;
  race.message = '';
  race.messageT = 0;
  for (const car of race.cars) {
    car.lapStart = 0;
    car.lastLapTime = 0;
    car.bestLapTime = 0;
  }
  updatePositions(race);
}

// 名次：已完成圈数优先，其次赛道展开进度
export function updatePositions(race) {
  const order = [...race.cars].sort((a, b) => {
    const la = a.finished ? 99 : a.lap;
    const lb = b.finished ? 99 : b.lap;
    if (la !== lb) return lb - la;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.unwrapped - a.unwrapped;
  });
  race.positions = order.map((c) => c.index);
  return order;
}

export function playerPosition(race) {
  return race.positions.indexOf(0) + 1;
}

function fmtTime(t) {
  if (!t || t <= 0) return '0:00.000';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
export { fmtTime };

// 检查点推进 + 越线计圈（prevArc 为本帧更新前的弧长）。
// 只认「向前」的一小步：前进距离 fwd = (arc - prevArc) mod L；
// 倒车、原地抖动或采样跳变（fwd 极大）时不计任何检查点——
// 旧版 crossed() 的绕回分支会把倒退一步误判为扫过近整圈。
function updateLap(car, race, prevArc) {
  if (car.finished) return;
  const arc = car.arc;
  const L = TRACK_LENGTH;
  const fwd = (((arc - prevArc) % L) + L) % L;
  if (fwd <= 0 || fwd >= L / 2) return;
  // 检查点必须按顺序过：只接受「下一个」检查点，抄近道跳过的补不回来
  for (let i = 0; i < CHECKPOINTS.length; i++) {
    if (car.checkpoints === i) {
      const rel = (((CHECKPOINTS[i].dist - prevArc) % L) + L) % L;
      if (rel < fwd) car.checkpoints = i + 1;
    }
  }
  // 越线：本帧前进区间跨过终点线
  if (prevArc + fwd >= L) {
    if (car.checkpoints >= CHECKPOINTS.length) {
      const lapTime = race.time - car.lapStart;
      car.lastLapTime = lapTime;
      if (!car.bestLapTime || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
      car.lap++;
      car.checkpoints = 0;
      car.lapStart = race.time;
      if (car.lap >= CONFIG.laps) {
        car.finished = true;
        car.finishTime = race.time;
      }
    }
    // 未集齐检查点越线：不计圈，继续等顺序检查点
  }
}

function buildResults(race) {
  const order = updatePositions(race);
  const rows = order.map((car, i) => ({
    pos: i + 1,
    index: car.index,
    name: car.spec.name,
    color: car.spec.color,
    number: car.spec.number,
    total: car.finished ? car.finishTime : race.time,
    best: car.bestLapTime,
    finished: car.finished,
  }));
  return rows;
}

// 驱动一帧（dt 固定 1/60）。playerCmd 为玩家指令；menuAction 处理菜单按键。
export function updateRace(race, playerCmd, dt) {
  race.phaseT += dt;
  if (race.phase === 'grid') {
    if (race.phaseT >= CONFIG.gridHold) {
      race.phase = 'countdown';
      race.phaseT = 0;
    }
    return;
  }
  if (race.phase === 'countdown') {
    const lit = Math.min(5, Math.floor(race.phaseT / CONFIG.lightInterval) + 1);
    race.lights = lit;
    if (race.phaseT >= CONFIG.lightInterval * 5 + 0.35) {
      race.phase = 'racing';
      race.phaseT = 0;
      race.lights = 0;
      race.go = true;
      race.raceStartTime = race.time;
      race.message = 'GO!';
      race.messageT = 1.2;
    }
    return;
  }
  if (race.phase !== 'racing' && race.phase !== 'finished') return;

  race.time += dt;
  const player = race.player;
  const prevArcs = race.cars.map((c) => c.arc);
  if (!player.finished) updateCar(player, playerCmd, dt);
  else updateCar(player, { throttle: 0.35, brake: 0, steer: 0, handbrake: false }, dt);
  for (let i = 0; i < race.aiStates.length; i++) {
    const st = race.aiStates[i];
    const car = st.car;
    if (car.finished) {
      updateCar(car, { throttle: 0.3, brake: 0, steer: 0, handbrake: false }, dt);
    } else {
      updateCar(car, aiDrive(st, player, dt), dt);
    }
  }
  // 车车碰撞
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) collideCars(race.cars[i], race.cars[j]);
  }
  for (let i = 0; i < race.cars.length; i++) updateLap(race.cars[i], race, prevArcs[i]);
  updatePositions(race);

  // 中央提示
  if (race.messageT > 0) race.messageT -= dt;
  if (player.wrongWay > 1) { race.message = 'WRONG WAY'; race.messageT = 0.5; }
  else if (player.lap === CONFIG.laps - 1 && player.checkpoints > 0 && race.messageT <= 0) {
    race.message = 'FINAL LAP'; race.messageT = 1.5;
  }

  // 玩家冲线 → finished，2.2 秒后出结算表
  if (player.finished && race.phase === 'racing') {
    race.phase = 'finished';
    race.phaseT = 0;
    race.message = 'FINISH';
    race.messageT = 2.0;
  }
  if (race.phase === 'finished' && race.phaseT > 2.2) {
    race.results = buildResults(race);
    race.phase = 'results';
    race.phaseT = 0;
  }
}
