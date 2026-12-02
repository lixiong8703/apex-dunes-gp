// AI 对手：沿中心线走线、弯前按曲率预刹、橡皮筋、简单避让。
// 产出与玩家同格式的驾驶指令 { throttle, brake, steer, handbrake }。
import { CONFIG } from './config.js';
import { pointAt, curvatureAt, TRACK_LENGTH } from './track.js';

// 每台 AI 一份驾驶状态（目标点推进、走线横向偏移）
export function createAiState(car, index) {
  return {
    car,
    // 走线横向偏移：每台固定一个偏好，车队拉开横向间距
    laneOffset: [-28, 22, -8, 34, -42][index % 5],
    targetSpeed: 0,
    steerSmooth: 0,
  };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function aiDrive(state, playerCar, dt) {
  const car = state.car;
  const cfg = CONFIG;
  const maxSpeed = car.spec.maxSpeed;

  // 目标点：前方 90–160 单位的中心线点 + 横向走线偏移
  const lookAhead = 95 + car.speed * 0.22;
  const target = pointAt(car.arc + lookAhead);
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const tx = target.x + nx * state.laneOffset;
  const ty = target.y + ny * state.laneOffset;

  // 转向：朝向目标点的角度差，限幅 + 平滑
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  let steer = angleDiff(wantAngle, car.angle) * 2.4;
  steer = Math.max(-1, Math.min(1, steer));
  state.steerSmooth += (steer - state.steerSmooth) * Math.min(1, dt * 10);
  steer = state.steerSmooth;

  // 目标速度：前方曲率决定（弯越急越慢），发夹弯底速约 200
  const curve = curvatureAt(car.arc, 170);
  let targetSpeed = Math.sqrt(760 / Math.max(curve, 0.0004));
  targetSpeed = Math.min(targetSpeed, maxSpeed);

  // 橡皮筋：相对玩家落后则加速、领先则微收，全场咬得紧
  const playerAhead = playerCar.unwrapped - car.unwrapped;
  if (playerAhead > 120) targetSpeed *= cfg.rubberBandBehind;
  else if (playerAhead < -120) targetSpeed *= cfg.rubberBandAhead;
  // 完赛冲刺：最后一圈不收
  if (car.lap >= cfg.laps - 1) targetSpeed = Math.min(targetSpeed * 1.03, maxSpeed);
  state.targetSpeed = targetSpeed;

  // 简单避让：前方 55 单位内有车且更慢则松油
  let blocked = false;
  if (state.others) {
    for (const other of state.others) {
      if (other === car || other.finished) continue;
      const dx = other.x - car.x, dy = other.y - car.y;
      const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      const side = Math.abs(-dx * Math.sin(car.angle) + dy * Math.cos(car.angle));
      if (ahead > 0 && ahead < 58 && side < 26 && other.speed < car.speed + 20) { blocked = true; break; }
    }
  }

  const throttle = car.speed < targetSpeed && !blocked ? 1 : 0;
  const brake = car.speed > targetSpeed + 12 ? 1 : 0;
  // AI 不用手刹：靠预刹过弯，保持走线干净
  return { throttle, brake, steer, handbrake: false };
}

// 每帧给 AI 注入「其他车」视野（避让用）
export function setAiOthers(states, cars) {
  for (const s of states) s.others = cars;
}
