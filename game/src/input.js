// 键盘 + 鼠标：产出玩家驾驶指令与菜单动作。
// 菜单按钮热区由主循环按当前阶段注册，点击即触发。
import { CONFIG } from './config.js';

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    // 菜单动作队列（主循环消费）：'start' | 'again' | 'pause' | 'mute' | 'restart'
    actions: [],
    buttons: [], // { x, y, w, h, action }
    pointer: { x: 0, y: 0 },
  };

  const down = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'Enter') input.actions.push('confirm');
      if (e.code === 'KeyP') input.actions.push('pause');
      if (e.code === 'KeyM') input.actions.push('mute');
      if (e.code === 'KeyR') input.actions.push('restart');
    }
    input.keys.add(e.code);
  };
  const up = (e) => input.keys.delete(e.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    input.pointer = { x, y };
    for (const b of input.buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        input.actions.push(b.action);
        return;
      }
    }
    // 标题 / 介绍 / 结算屏任意点击都算确认
    input.actions.push('confirm');
  });

  return input;
}

// 当前帧的玩家驾驶指令
export function readDrive(input) {
  const k = input.keys;
  const throttle = (k.has('ArrowUp') || k.has('KeyW')) ? 1 : 0;
  const brake = (k.has('ArrowDown') || k.has('KeyS')) ? 1 : 0;
  let steer = 0;
  if (k.has('ArrowLeft') || k.has('KeyA')) steer -= 1;
  if (k.has('ArrowRight') || k.has('KeyD')) steer += 1;
  return {
    throttle,
    brake,
    steer,
    handbrake: k.has('Space'),
  };
}

// 注册一帧的菜单按钮（每帧重建，按钮只在对应阶段有效）
export function setButtons(input, buttons) {
  input.buttons = buttons;
}

export function takeActions(input) {
  const a = input.actions;
  input.actions = [];
  return a;
}
