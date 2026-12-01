// Renders the LifeCache "Evidence Spark" into every icon and splash asset.
// Run from apps/mobile: node scripts/generate-brand-assets.mjs
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const BG = '#0E0E10';
// One petal, pointing up from the centre (0,0). Same path as docs/design/logo-concepts.html.
const PETAL = 'M0 0 C 14 -9, 15 -27, 0 -41 C -15 -27, -14 -9, 0 0 Z';
const COLOURS = ['#FF7A70', '#8B7CFF', '#3DD6B0', '#FFB45C']; // photo, voice, place, plan

function spark({ mono = false, dot = true } = {}) {
  const petals = COLOURS.map(
    (c, i) => `<path d="${PETAL}" fill="${mono ? '#FFFFFF' : c}" transform="rotate(${i * 90})"/>`
  ).join('');
  return `${petals}${dot && !mono ? '<circle r="4.2" fill="#FFFFFF"/>' : ''}`;
}

/** size: canvas px; scale: spark diameter as a fraction of the canvas. */
function svg({ size, scale, background, glow = false, mono = false }) {
  const s = (size * scale) / 88; // spark viewBox is 88 units wide
  const glowLayer = glow
    ? `<defs><radialGradient id="g" cx="50%" cy="50%" r="50%">
         <stop offset="0" stop-color="#8B7CFF" stop-opacity=".28"/>
         <stop offset=".55" stop-color="#FF7A90" stop-opacity=".08"/>
         <stop offset="1" stop-color="#0E0E10" stop-opacity="0"/></radialGradient></defs>
       <rect width="${size}" height="${size}" fill="url(#g)"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    ${background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : ''}
    ${glowLayer}
    <g transform="translate(${size / 2} ${size / 2}) scale(${s})">${spark({ mono })}</g>
  </svg>`;
}

const out = 'assets/images';
await mkdir(out, { recursive: true });
const jobs = [
  ['icon.png', { size: 1024, scale: 0.56, background: BG, glow: true }],
  // Android adaptive icon: content must sit inside the central 66% safe zone.
  ['adaptive-icon.png', { size: 1024, scale: 0.42 }],
  ['adaptive-icon-monochrome.png', { size: 1024, scale: 0.42, mono: true }],
  ['splash-icon.png', { size: 512, scale: 0.9 }],
  ['favicon.png', { size: 96, scale: 0.8, background: BG }],
];
for (const [name, opts] of jobs) {
  await sharp(Buffer.from(svg(opts)))
    .png()
    .toFile(`${out}/${name}`);
  console.log(`✔ ${out}/${name}`);
}
