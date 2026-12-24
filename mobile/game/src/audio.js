// Sonido sintetizado: no pesa nada y funciona sin conexión.
let ctx, engine, gain, filter, noise;

export function start() {
  if (ctx) return ctx.resume();
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  engine = ctx.createOscillator(); engine.type = 'sawtooth';
  filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 380;
  gain = ctx.createGain(); gain.gain.value = 0;
  engine.connect(filter).connect(gain).connect(ctx.destination); engine.start();
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
}
export function motor(speed, boost, on) {
  if (!ctx) return;
  const t = ctx.currentTime;
  engine.frequency.setTargetAtTime(48 + speed * 4.4 + (boost ? 40 : 0), t, 0.06);
  filter.frequency.setTargetAtTime(260 + speed * 26 + (boost ? 500 : 0), t, 0.08);
  gain.gain.setTargetAtTime(on ? 0.045 : 0, t, 0.1);
}
function tone(freqs, len = 0.09, type = 'square', vol = 0.07) {
  if (!ctx) return;
  freqs.forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * len;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len * 1.8);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len * 2);
  });
}
function puff(freq, vol = 0.25) {
  if (!ctx) return;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(ctx.destination); s.start();
}
export const sfx = {
  count: () => tone([440], 0.18), go: () => tone([880], 0.4), coin: () => tone([988, 1319], 0.07, 'square', 0.05),
  gift: () => tone([523, 659, 784, 1047], 0.06, 'triangle', 0.12), boost: () => { puff(900, 0.35); tone([300, 450, 650], 0.05, 'sawtooth', 0.05); },
  spin: () => tone([500, 400, 300, 220], 0.09, 'triangle', 0.14), knock: () => puff(350, 0.5), wall: () => puff(220, 0.35), bump: () => puff(180, 0.4),
  use: () => puff(1400, 0.3), splash: () => puff(700, 0.5), lap: () => tone([659, 784, 988], 0.11, 'triangle', 0.14), finish: () => tone([523, 659, 784, 1047, 784, 1047], 0.14, 'triangle', 0.16),
};
