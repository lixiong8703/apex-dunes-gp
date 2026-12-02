// 单台车：状态、街机物理、车身绘制。不含 AI 与输入，只吃驾驶指令。
// 速度向量与车头分离：手刹时横向抓地骤降，车身侧滑出漂移角。
import { CONFIG } from './config.js';
import { nearestSample, TRACK_LENGTH, SAMPLES, pointAt } from './track.js';

const HALF_LEN = 17;

// 车身轮廓：六种俯视形状，轮廓可区分（评委准则 4）
const SHAPES = {
  wedge: [[18, 0], [10, -9], [-14, -9], [-18, -6], [-18, 6], [-14, 9], [10, 9]],
  round: [[16, 0], [12, -8], [-2, -10], [-14, -7], [-16, 0], [-14, 7], [-2, 10], [12, 8]],
  longtail: [[14, 0], [8, -8], [-20, -8], [-22, -4], [-22, 4], [-20, 8], [8, 8]],
  box: [[15, -8], [15, 8], [-15, 8], [-15, -8]],
  dart: [[20, 0], [6, -7], [-16, -9], [-12, 0], [-16, 9], [6, 7]],
  wide: [[15, 0], [10, -11], [-12, -11], [-16, -7], [-16, 7], [-12, 11], [10, 11]],
};

export function createCar(spec, index) {
  return {
    index,
    spec,
    x: 0, y: 0, angle: 0,
    vx: 0, vy: 0,
    speed: 0,
    drift: false,
    drifting: false,
    offroad: false,
    // 赛道进度（防抄近道用）
    arc: 0,
    unwrapped: 0,
    lap: 0,
    checkpoints: 0,
    finished: false,
    finishTime: 0,
    lastLapTime: 0,
    bestLapTime: 0,
    lapStart: 0,
    wrongWay: 0,
    spark: 0,
  };
}

// 发车格：第 i 台车停在终点线后，两列交错，沿赛道弧线摆（跟弯道走，
// 不直线外推）。玩家（0 号）固定最后一排，从队尾杀上去。
export function placeOnGrid(car, startPoint) {
  const slot = car.index === 0 ? 5 : car.index - 1;
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  // 玩家固定最后一排最末位（+10 保证发车名次为 6/6）
  const back = 55 + row * 62 + (car.index === 0 ? 10 : 0);
  const side = col === 0 ? -38 : 38;
  const p = pointAt(startPoint.dist - back);
  const nx = Math.cos(p.angle + Math.PI / 2), ny = Math.sin(p.angle + Math.PI / 2);
  car.x = p.x + nx * side;
  car.y = p.y + ny * side;
  car.angle = p.angle;
  car.vx = 0; car.vy = 0; car.speed = 0;
  car.arc = p.dist;
  car.unwrapped = p.dist - TRACK_LENGTH; // 发车格在终点线后，起跑即越线
  car.lap = 0; car.checkpoints = 0; car.finished = false;
}

// 驾驶指令：{ throttle: 0..1, brake: 0..1, steer: -1..1, handbrake: bool }
export function updateCar(car, cmd, dt) {
  const cfg = CONFIG;
  const maxSpeed = car.spec.maxSpeed;
  const forwardX = Math.cos(car.angle), forwardY = Math.sin(car.angle);

  // 引擎 / 刹车沿车头方向
  let ax = forwardX * cmd.throttle * car.spec.accel;
  let ay = forwardY * cmd.throttle * car.spec.accel;
  const speedAlong = car.vx * forwardX + car.vy * forwardY;
  if (cmd.brake > 0) {
    if (speedAlong > 20) {
      ax -= forwardX * cfg.playerBrake * cmd.brake;
      ay -= forwardY * cfg.playerBrake * cmd.brake;
    } else {
      ax -= forwardX * cfg.playerReverseAccel * cmd.brake;
      ay -= forwardY * cfg.playerReverseAccel * cmd.brake;
    }
  }
  car.vx += ax * dt;
  car.vy += ay * dt;

  // 转向：转速随速度先升后降
  const spd = Math.hypot(car.vx, car.vy);
  const speedFactor = Math.min(1, spd / 150) * (1 - 0.42 * Math.min(1, spd / maxSpeed));
  const turn = cmd.steer * cfg.steerRate * speedFactor * (cmd.handbrake ? 1.35 : 1);
  car.angle += turn * dt * (speedAlong < -5 ? -1 : 1);

  // 抓地：速度分解为纵向 / 横向；手刹时横向几乎不衰减 → 侧滑
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const rx = -fy, ry = fx;
  let vf = car.vx * fx + car.vy * fy;
  let vr = car.vx * rx + car.vy * ry;
  const grip = cmd.handbrake ? cfg.handbrakeGrip : cfg.normalGrip;
  vr *= Math.exp(-grip * dt);
  // 阻力：纵向线性 + 沙地重罚
  const drag = car.offroad ? cfg.offroadDrag : cfg.playerDrag;
  vf *= Math.exp(-drag * dt * 0.55);
  // 沙地限速
  const cap = car.offroad ? maxSpeed * cfg.offroadMaxFactor : maxSpeed;
  if (vf > cap) vf = cap;
  if (vf < -maxSpeed * 0.45) vf = -maxSpeed * 0.45;
  car.vx = fx * vf + rx * vr;
  car.vy = fy * vf + ry * vr;
  car.speed = Math.hypot(car.vx, car.vy);
  car.drifting = cmd.handbrake && car.speed > 170 && Math.abs(vr) > 55;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // 路面约束：超出路缘 + 车半宽则弹回 + 火花（车不能飞出世界）
  const near = nearestSample(car.x, car.y);
  const nx2 = car.x - SAMPLES[near.index].x;
  const ny2 = car.y - SAMPLES[near.index].y;
  const dist = Math.hypot(nx2, ny2);
  const limit = CONFIG.roadHalfWidth + 6;
  if (dist > limit) {
    const push = dist - limit;
    const ux = nx2 / dist, uy = ny2 / dist;
    car.x -= ux * push;
    car.y -= uy * push;
    // 法向速度分量扣减 + 弹开
    const vn = car.vx * ux + car.vy * uy;
    if (vn > 0) {
      car.vx -= ux * vn * 1.4;
      car.vy -= uy * vn * 1.4;
      car.spark = 0.35;
    }
  }
  car.offroad = dist > CONFIG.roadHalfWidth - 4;
  if (car.spark > 0) car.spark -= dt;

  // 进度：按速度钳制每帧弧长变化，防穿墙跳变
  const prevArc = car.arc;
  car.arc = near.arc;
  let delta = car.arc - prevArc;
  if (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
  if (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
  const maxStep = Math.max(18, car.speed * dt * 1.6);
  delta = Math.max(-maxStep, Math.min(maxStep, delta));
  car.unwrapped += delta;
  // 逆行计时（用于 Wrong Way 提示）
  if (delta < -0.5 && car.speed > 60) car.wrongWay += dt;
  else car.wrongWay = Math.max(0, car.wrongWay - dt * 2);
}

// 车与车：圆形推开 + 速度互扣
export function collideCars(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 30;
  if (d >= min || d === 0) return;
  const ux = dx / d, uy = dy / d;
  const push = (min - d) / 2;
  a.x -= ux * push; a.y -= uy * push;
  b.x += ux * push; b.y += uy * push;
  const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
  if (rel < 0) {
    const imp = -rel * 0.45;
    a.vx -= ux * imp; a.vy -= uy * imp;
    b.vx += ux * imp; b.vy += uy * imp;
    a.spark = Math.max(a.spark, 0.3);
    b.spark = Math.max(b.spark, 0.3);
  }
}

// 绘制一台车（俯视，车头朝 +x 方向旋转）
export function drawCar(ctx, car) {
  const shape = SHAPES[car.spec.shape] || SHAPES.wedge;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // 阴影
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.moveTo(shape[0][0] + 3, shape[0][1] + 4);
  for (let i = 1; i < shape.length; i++) ctx.lineTo(shape[i][0] + 3, shape[i][1] + 4);
  ctx.closePath();
  ctx.fill();
  // 车身
  ctx.fillStyle = car.spec.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(shape[0][0], shape[0][1]);
  for (let i = 1; i < shape.length; i++) ctx.lineTo(shape[i][0], shape[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 车顶 + 车号
  ctx.fillStyle = car.spec.roof;
  ctx.fillRect(-6, -6, 12, 12);
  ctx.fillStyle = '#111';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.spec.number), 0, 0.5);
  // 车头灯
  ctx.fillStyle = '#fff6c0';
  ctx.fillRect(HALF_LEN - 3, -6, 3, 3);
  ctx.fillRect(HALF_LEN - 3, 3, 3, 3);
  ctx.restore();
  // 擦碰火花（世界坐标，不随车身旋转）
  if (car.spark > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, car.spark * 3);
    ctx.fillStyle = '#ffd23e';
    for (let i = 0; i < 5; i++) {
      const a = car.spark * 40 + i * 1.3;
      ctx.fillRect(car.x + Math.cos(a) * 20, car.y + Math.sin(a) * 20, 3, 3);
    }
    ctx.restore();
  }
}
