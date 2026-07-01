// Tiny procedural sound effects via WebAudio — no audio assets.

let ctx = null;
const VOLUME = 0.22;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Call on a user gesture (click) so the context is allowed to start.
export function unlock() {
  ac();
}

let noiseBuf = null;
function noiseBuffer(c) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 0.25, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function noiseBurst(freq, dur, vol) {
  const c = ac();
  if (!c) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 1.2;
  const gain = c.createGain();
  const t = c.currentTime;
  gain.gain.setValueAtTime(vol * VOLUME, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(gain).connect(c.destination);
  src.start(t);
  src.stop(t + dur);
}

function tone(type, freq, dur, vol, slide = 0) {
  const c = ac();
  if (!c) return;
  const osc = c.createOscillator();
  osc.type = type;
  const t = c.currentTime;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(freq + slide, t + dur);
  const gain = c.createGain();
  gain.gain.setValueAtTime(vol * VOLUME, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur);
}

export function playBreak() {
  noiseBurst(420 + Math.random() * 280, 0.14, 0.9);
}

export function playPlace() {
  tone('triangle', 170 + Math.random() * 40, 0.08, 0.8, -60);
}

export function playStep() {
  noiseBurst(240 + Math.random() * 120, 0.05, 0.25);
}

export function playSplash() {
  noiseBurst(900, 0.22, 0.5);
}
