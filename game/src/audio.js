// WebAudio 合成音效：引擎声、漂移摩擦、倒计时蜂鸣、冲线、擦碰。
// 不加载任何音频文件；首次交互后才创建 AudioContext。
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    noiseSrc: null,
    noiseGain: null,
    muted: false,
    enabled: false,
  };

  audio.ensure = function () {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      audio.ctx = ctx;
      audio.master = ctx.createGain();
      audio.master.gain.value = audio.muted ? 0 : 0.5;
      audio.master.connect(ctx.destination);
      // 引擎：锯齿波 + 低通
      audio.engineOsc = ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      audio.engineOsc.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      audio.engineGain = ctx.createGain();
      audio.engineGain.gain.value = 0;
      audio.engineOsc.connect(filter);
      filter.connect(audio.engineGain);
      audio.engineGain.connect(audio.master);
      audio.engineOsc.start();
      // 漂移噪声：白噪声 + 带通
      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      audio.noiseSrc = ctx.createBufferSource();
      audio.noiseSrc.buffer = buf;
      audio.noiseSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 0.8;
      audio.noiseGain = ctx.createGain();
      audio.noiseGain.gain.value = 0;
      audio.noiseSrc.connect(bp);
      bp.connect(audio.noiseGain);
      audio.noiseGain.connect(audio.master);
      audio.noiseSrc.start();
      audio.enabled = true;
    } catch {
      audio.enabled = false;
    }
  };

  audio.setMuted = function (m) {
    audio.muted = m;
    if (audio.master && audio.ctx) audio.master.gain.value = m ? 0 : 0.5;
  };

  // 每帧按玩家车速 / 漂移更新引擎与摩擦声
  audio.update = function (player) {
    if (!audio.enabled || !audio.ctx) return;
    const t = audio.ctx.currentTime;
    const rpm = 55 + Math.min(1, player.speed / 560) * 165;
    audio.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
    audio.engineGain.gain.setTargetAtTime(player.speed > 30 ? 0.05 + Math.min(1, player.speed / 560) * 0.05 : 0, t, 0.08);
    audio.noiseGain.gain.setTargetAtTime(player.drifting ? 0.09 : 0, t, 0.06);
  };

  audio.beep = function (freq, dur, vol = 0.18) {
    if (!audio.enabled || !audio.ctx) return;
    const t = audio.ctx.currentTime;
    const o = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(audio.master);
    o.start(t);
    o.stop(t + dur);
  };

  audio.thud = function () {
    if (!audio.enabled || !audio.ctx) return;
    const t = audio.ctx.currentTime;
    const o = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.12);
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g);
    g.connect(audio.master);
    o.start(t);
    o.stop(t + 0.15);
  };

  return audio;
}
