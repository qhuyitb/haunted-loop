// Fully synthesized audio (no asset files): sfx + a looping procedural track.
let ctx, master, sfxBus, musicBus, noiseBuf;
let muted = localStorage.getItem('muted') === '1';
const last = {};

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp); comp.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.32; musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function toggleMute() {
  muted = !muted;
  localStorage.setItem('muted', muted ? '1' : '0');
  if (master) master.gain.value = muted ? 0 : 0.8;
  return muted;
}
export const isMuted = () => muted;

function tone(f, dur, type = 'sine', vol = 0.1, f2 = null, bus = sfxBus, t = ctx.currentTime) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.1, freq = 1000, type = 'lowpass', bus = sfxBus, t = ctx.currentTime) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

const SFX = {
  shoot: () => tone(1200, 0.06, 'square', 0.025, 500),
  hit: () => noise(0.05, 0.12, 3000, 'highpass'),
  die: () => { noise(0.16, 0.16, 900); tone(320, 0.14, 'triangle', 0.08, 70); },
  gem: (p = 0) => tone(660 * Math.pow(2, Math.min(p, 24) / 12), 0.08, 'sine', 0.07),
  level: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.18, 'triangle', 0.09, null, sfxBus, ctx.currentTime + i * 0.06)),
  hurt: () => { tone(260, 0.22, 'sawtooth', 0.09, 90); noise(0.12, 0.1, 600); },
  nova: () => { tone(160, 0.35, 'sine', 0.2, 40); noise(0.25, 0.08, 500); },
  zap: () => { noise(0.12, 0.09, 2500, 'bandpass'); tone(1800, 0.08, 'sawtooth', 0.03, 300); },
  heal: () => [660, 880].forEach((f, i) => tone(f, 0.15, 'sine', 0.08, null, sfxBus, ctx.currentTime + i * 0.07)),
  boss: () => { tone(90, 1.2, 'sawtooth', 0.18, 35); noise(1.0, 0.12, 300); },
  bigboom: () => { noise(1.2, 0.3, 700); tone(120, 1.0, 'sine', 0.3, 25); },
  spit: () => tone(300, 0.12, 'square', 0.04, 600),
  cut: () => { noise(0.15, 0.12, 4000, 'highpass'); tone(900, 0.15, 'sawtooth', 0.04, 200); },
  boom: () => { noise(0.3, 0.2, 800); tone(140, 0.3, 'sine', 0.18, 40); },
  throw: () => tone(500, 0.12, 'triangle', 0.04, 900),
  click: () => tone(900, 0.05, 'square', 0.04, 1300),
  loop: (n = 1) => {
    const steps = Math.min(2 + Math.floor(n / 3), 8);
    for (let i = 0; i < steps; i++) tone(523 * Math.pow(2, (i * 4) / 12), 0.14, 'triangle', 0.08, null, sfxBus, ctx.currentTime + i * 0.045);
    noise(0.25, Math.min(0.06 + n * 0.01, 0.3), 1200);
    if (n >= 12) tone(110, 0.6, 'sine', 0.25, 40);
  },
  warn: () => tone(440, 0.25, 'square', 0.05, 220),
};
const gap = { spit: 0.08, cut: 0.1, boom: 0.05, throw: 0.08, shoot: 0.05, hit: 0.03, die: 0.04, gem: 0.025, zap: 0.06 };

export function sfx(name, arg) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  if (gap[name] && last[name] && t - last[name] < gap[name]) return;
  last[name] = t;
  SFX[name](arg);
}

// ---- music: 16-step sequencer, A minor progression ----
let musicOn = false, step = 0, nextT = 0, timer = null, intense = false;
const BPM = 128, STEP = 60 / BPM / 4;
const prog = [[45, 57, 60, 64], [41, 53, 57, 60], [48, 60, 64, 67], [43, 55, 59, 62]]; // Am F C G (midi)
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function schedule() {
  while (nextT < ctx.currentTime + 0.12) {
    const bar = Math.floor(step / 16) % 4, s = step % 16, ch = prog[bar];
    if (s % 4 === 0) tone(150, 0.18, 'sine', 0.5, 40, musicBus, nextT);                       // kick
    if (s % 4 === 2) noise(0.04, 0.12, 7000, 'highpass', musicBus, nextT);                      // hat
    if (s === 4 || s === 12) noise(0.12, 0.18, 1800, 'bandpass', musicBus, nextT);              // snare
    if (s % 2 === 0) tone(mtof(ch[0] - 12 + (s % 8 === 6 ? 12 : 0)), 0.16, 'sawtooth', 0.07, null, musicBus, nextT); // bass
    const arp = ch[1 + (s % 3)] + 12;
    if (intense || s % 2 === 0) tone(mtof(arp), 0.1, 'triangle', 0.045, null, musicBus, nextT);
    nextT += STEP; step++;
  }
}
export function startMusic() {
  if (!ctx || musicOn) return;
  musicOn = true; nextT = ctx.currentTime + 0.05;
  timer = setInterval(schedule, 25);
}
export function stopMusic() { musicOn = false; clearInterval(timer); }
export function setIntense(v) { intense = v; }
