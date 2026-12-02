// Apex Dunes — 沙丘大奖赛：全部可调常量集中于此。
// 一处改数，全局生效；比赛规则、物理手感、画面尺寸都在这里定死。
export const CONFIG = {
  // 画面
  canvasWidth: 1280,
  canvasHeight: 800,
  // 确定性：装饰、AI 微差、截图场景都由此种子派生
  seed: 1337,

  // 比赛规则
  laps: 3,
  carCount: 6,
  checkpointCount: 8,
  roadHalfWidth: 75,
  fixedDt: 1 / 60,

  // 玩家物理（世界单位：1 单位 ≈ 0.35 km/h 显示换算见 hud.js）
  playerAccel: 430,
  playerBrake: 820,
  playerReverseAccel: 330,
  playerMaxSpeed: 560,
  playerDrag: 0.72,
  offroadDrag: 2.6,
  offroadMaxFactor: 0.45,
  steerRate: 2.7,
  handbrakeGrip: 1.1,
  normalGrip: 9.0,

  // 速度表换算：世界速度 × 该系数 = 显示 km/h（极速约 196）
  kmhFactor: 0.35,

  // AI 橡皮筋（相对玩家位置）
  rubberBandBehind: 1.06,
  rubberBandAhead: 0.965,

  // 发车灯节奏（秒）
  lightInterval: 0.55,
  gridHold: 0.9,

  // 赛道名与弯道名（写进介绍屏与小地图旁）
  trackName: 'APEX DUNES',
  trackSubtitle: '沙丘大奖赛 · 蝎尾赛道',
  corners: [
    { id: 'T1', name: '蝎尾钩', note: '180° 发夹弯 · 最奖励早刹' },
    { id: 'T2–T3', name: '双蛇', note: '连续 S 弯 · 奖励走线' },
    { id: 'T4', name: '新月', note: '高速长弯 · 切出即罚沙地' },
  ],
};

// 六台车：颜色、车身轮廓、性能微差。玩家固定 0 号亮橙。
export const CARS = [
  { name: 'YOU', color: '#ff7a1a', roof: '#ffd23e', shape: 'wedge', number: 7, maxSpeed: 560, accel: 430 },
  { name: 'RAY', color: '#e33b2f', roof: '#ff8a7a', shape: 'round', number: 11, maxSpeed: 566, accel: 424 },
  { name: 'KAI', color: '#2f6fe3', roof: '#7ab5ff', shape: 'longtail', number: 23, maxSpeed: 552, accel: 438 },
  { name: 'MIA', color: '#27a35c', roof: '#7be3a8', shape: 'box', number: 5, maxSpeed: 558, accel: 432 },
  { name: 'ZED', color: '#7b4fd0', roof: '#c2a5f5', shape: 'dart', number: 88, maxSpeed: 548, accel: 442 },
  { name: 'LEO', color: '#f2f2ee', roof: '#9aa0a8', shape: 'wide', number: 44, maxSpeed: 562, accel: 428 },
];

// 键位（写进标题屏与 README）
export const KEYS_HELP = [
  ['↑ / W', '油门'],
  ['↓ / S', '刹车 / 倒车'],
  ['← → / A D', '转向'],
  ['空格', '手刹漂移'],
  ['P', '暂停'],
  ['M', '静音'],
  ['R', '重开'],
  ['Enter', '开始 / 继续'],
];
