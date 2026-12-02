// 启动与主循环：固定步长 1/60 累加，状态机驱动，截图模式单帧渲染。
import { CONFIG } from './config.js';
import { createRace, resetToGrid, updateRace, playerPosition } from './race.js';
import { render, createEffects, spawnSmoke, updateEffects } from './render.js';
import { drawHud, drawTitle, drawIntro, drawResults } from './hud.js';
import { createAudio } from './audio.js';
import { createInput, readDrive, setButtons, takeActions } from './input.js';
import { setupShot } from './shots.js';
import { pointAt, TRACK_LENGTH } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.canvasWidth;
canvas.height = CONFIG.canvasHeight;

const race = createRace();
const input = createInput(canvas);
const audio = createAudio();
let fx = createEffects();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const isShot = ['grid', 'race', 'drift', 'finish'].includes(shotName);

// 截图模式：摆好场景、渲染一帧、停住（无头 Chrome 截屏用）
if (isShot) {
  fx = setupShot(race, shotName) || fx;
  render(ctx, race, fx);
  if (race.phase === 'racing' || race.phase === 'countdown') drawHud(ctx, race);
  if (race.phase === 'results') drawResults(ctx, race);
  document.title = `Apex Dunes — shot ${shotName}`;
} else {
  requestAnimationFrame(loop);
}

let last = performance.now();
let acc = 0;
const STEP = CONFIG.fixedDt;

function loop(now) {
  requestAnimationFrame(loop);
  let frame = (now - last) / 1000;
  last = now;
  if (frame > 0.25) frame = 0.25;
  acc += frame;

  // 菜单动作
  for (const action of takeActions(input)) handleAction(action);

  // 固定步长更新
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    if (!race.paused) tick(STEP);
    acc -= STEP;
    steps++;
  }
  if (steps === 5) acc = 0;

  // 渲染
  ctx.clearRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
  if (race.phase === 'title') {
    drawTitle(ctx, race);
    setButtons(input, [{ x: 0, y: 0, w: CONFIG.canvasWidth, h: CONFIG.canvasHeight, action: 'confirm' }]);
  } else if (race.phase === 'intro') {
    drawIntro(ctx, race);
    setButtons(input, [{ x: 0, y: 0, w: CONFIG.canvasWidth, h: CONFIG.canvasHeight, action: 'confirm' }]);
  } else {
    render(ctx, race, fx);
    if (race.phase === 'results') drawResults(ctx, race);
    else drawHud(ctx, race);
    setButtons(input, race.phase === 'results'
      ? [{ x: 0, y: 0, w: CONFIG.canvasWidth, h: CONFIG.canvasHeight, action: 'confirm' }]
      : []);
  }
}

function tick(dt) {
  const player = race.player;
  const prevSpark = player.spark;
  if (race.phase === 'racing' || race.phase === 'finished' || race.phase === 'countdown' || race.phase === 'grid') {
    updateRace(race, readDrive(input), dt);
    // 音效
    audio.update(player);
    if (player.spark > 0 && prevSpark <= 0) audio.thud();
    if (race.phase === 'racing' && race.go && race.phaseT < dt * 2) audio.beep(880, 0.3, 0.22);
    // 粒子
    for (const car of race.cars) spawnSmoke(fx, car, dt);
    updateEffects(fx, dt);
  }
  // 发车灯蜂鸣
  if (race.phase === 'countdown') {
    const lit = Math.min(5, Math.floor(race.phaseT / CONFIG.lightInterval) + 1);
    if (lit !== tick.lastLit) {
      tick.lastLit = lit;
      audio.beep(440, 0.12, 0.15);
    }
  }
}
tick.lastLit = 0;

function handleAction(action) {
  audio.ensure();
  if (action === 'mute') {
    race.muted = !race.muted;
    audio.setMuted(race.muted);
    return;
  }
  if (action === 'pause') {
    if (race.phase === 'racing' || race.phase === 'finished') race.paused = !race.paused;
    return;
  }
  if (action === 'restart') {
    if (race.phase !== 'title' && race.phase !== 'intro') {
      race.paused = false;
      resetToGrid(race);
    }
    return;
  }
  if (action === 'confirm') {
    if (race.phase === 'title') {
      race.phase = 'intro';
      race.phaseT = 0;
      race.introSeen = true;
    } else if (race.phase === 'intro') {
      resetToGrid(race);
    } else if (race.phase === 'results') {
      resetToGrid(race);
    }
  }
}

// 对外暴露一点调试信息（控制台可查，不影响游戏）
window.__apex = { race, pointAt, TRACK_LENGTH, get pos() { return playerPosition(race); } };
