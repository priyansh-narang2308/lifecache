// Turns the raw simulator screenshots in assets/screens into presentation-ready images:
// phones in a device frame with a soft shadow, and rounded detail crops.
// Run: node prepare.js   (build.js runs it automatically)
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const SCREENS = path.join(__dirname, 'assets/screens');
const OUT = path.join(__dirname, 'assets/framed');

// iPhone 17 Pro screenshot: 1206 x 2622 px.
const SCREEN_RADIUS = 150;
const BEZEL = 44;
const PAD = 90; // room for the shadow

function roundedMask(w, h, r) {
  return Buffer.from(
    `<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" ry="${r}"/></svg>`
  );
}

async function rounded(input, r) {
  const { width, height } = await sharp(input).metadata();
  return sharp(input)
    .composite([{ input: roundedMask(width, height, r), blend: 'dest-in' }])
    .png()
    .toBuffer();
}

/** A phone: screenshot inside a dark bezel, with a warm soft shadow. */
async function phone(name) {
  const shot = await rounded(path.join(SCREENS, `${name}.png`), SCREEN_RADIUS);
  const { width: sw, height: sh } = await sharp(shot).metadata();
  const fw = sw + BEZEL * 2;
  const fh = sh + BEZEL * 2;
  const W = fw + PAD * 2;
  const H = fh + PAD * 2;
  const R = SCREEN_RADIUS + BEZEL;

  const shadow = await sharp(
    Buffer.from(
      `<svg width="${W}" height="${H}"><rect x="${PAD + 10}" y="${PAD + 36}" width="${fw - 20}" height="${fh - 20}" rx="${R}" fill="#3B3226" fill-opacity="0.30"/></svg>`
    )
  )
    .blur(34)
    .png()
    .toBuffer();

  const body = Buffer.from(
    `<svg width="${W}" height="${H}">
      <rect x="${PAD}" y="${PAD}" width="${fw}" height="${fh}" rx="${R}" fill="#1B1B1D"/>
      <rect x="${PAD + 4}" y="${PAD + 4}" width="${fw - 8}" height="${fh - 8}" rx="${R - 4}" fill="none" stroke="#4A4A4E" stroke-width="5"/>
    </svg>`
  );

  await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: shadow, left: 0, top: 0 },
      { input: body, left: 0, top: 0 },
      { input: shot, left: PAD + BEZEL, top: PAD + BEZEL },
    ])
    .png()
    .toFile(path.join(OUT, `phone-${name}.png`));
}

/** A rounded crop of part of a screen, for close-ups. Box in screenshot pixels. */
async function detail(name, out, box, radius = 48) {
  const cut = await sharp(path.join(SCREENS, `${name}.png`)).extract(box).png().toBuffer();
  await sharp(await rounded(cut, radius)).toFile(path.join(OUT, `${out}.png`));
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const name of ['ask', 'answer', 'moments', 'conflict', 'days', 'privacy', 'sources']) {
    await phone(name);
  }
  // Evidence / inferred / conflict cards from the answer screen.
  await detail('moments', 'detail-moments', { left: 0, top: 410, width: 1206, height: 1660 });
  // App icon with iOS-style rounded corners.
  const iconPath = path.join(__dirname, '../apps/mobile/assets/images/icon.png');
  const { width } = await sharp(iconPath).metadata();
  await sharp(await rounded(iconPath, Math.round(width * 0.225))).toFile(path.join(OUT, 'icon-rounded.png'));
  console.log('Prepared images in', path.relative(process.cwd(), OUT));
}

module.exports = main;
if (require.main === module) main();
