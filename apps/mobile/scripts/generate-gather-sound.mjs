// Synthesises the launch "gather" chime: a short airy rise, then a soft bell chord
// as the four cards meet. Original sound, no samples. Writes assets/sounds/gather.wav.
// Run from apps/mobile: node scripts/generate-gather-sound.mjs
import { writeFile } from 'node:fs/promises';

const RATE = 44_100;
const DURATION = 0.55; // seconds
const n = Math.round(RATE * DURATION);
const out = new Float32Array(n);

// Seeded noise so the file is identical every time.
let seed = 0x5eed;
const noise = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 31 - 1;
};

// 1) Airy rise (0–0.14 s): noise through a low-pass filter whose cutoff sweeps up.
let lp = 0;
for (let i = 0; i < n; i++) {
  const t = i / RATE;
  if (t > 0.16) break;
  const cutoff = 400 + 5000 * (t / 0.16) ** 2;
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / RATE);
  lp += a * (noise() - lp);
  const env = Math.sin(Math.PI * Math.min(t / 0.16, 1)) ** 2;
  out[i] += lp * env * 0.22;
}

// 2) Bell chord at the moment of contact (0.12 s): C6, G6, C7 + a soft E7 shimmer.
const START = 0.12;
const partials = [
  { f: 1046.5, a: 0.42, decay: 0.26 },
  { f: 1568.0, a: 0.26, decay: 0.2 },
  { f: 2093.0, a: 0.16, decay: 0.15 },
  { f: 2637.0, a: 0.08, decay: 0.1 },
];
for (let i = 0; i < n; i++) {
  const t = i / RATE - START;
  if (t < 0) continue;
  const attack = Math.min(t / 0.006, 1);
  for (const p of partials) {
    // A tiny upward glide makes it feel like things "settling into place".
    const f = p.f * (1 + 0.004 * Math.exp(-t / 0.05));
    out[i] += p.a * attack * Math.exp(-t / p.decay) * Math.sin(2 * Math.PI * f * t);
  }
}

// Fade the tail and normalise to -6 dBFS.
for (let i = 0; i < n; i++) {
  const t = i / RATE;
  if (t > DURATION - 0.06) out[i] *= (DURATION - t) / 0.06;
}
const peak = out.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const gain = 0.5 / peak;

// 16-bit PCM mono WAV.
const data = Buffer.alloc(n * 2);
for (let i = 0; i < n; i++)
  data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, out[i] * gain)) * 32767), i * 2);
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + data.length, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(1, 22); // mono
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(data.length, 40);
await writeFile('assets/sounds/gather.wav', Buffer.concat([header, data]));
console.log(`✔ assets/sounds/gather.wav (${DURATION}s, ${RATE} Hz)`);
