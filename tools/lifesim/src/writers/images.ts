import piexif from "piexifjs";
import sharp from "sharp";
import type { PhotoEvidence, ScreenshotEvidence } from "../model.js";
import { clock, exifDateTime, type Zone } from "../time.js";

const FONT = "Helvetica, Arial, sans-serif";

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Greedy word wrap by an approximate character budget. */
function wrap(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if (line && (line + " " + word).length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const PALETTES: Record<PhotoEvidence["scene"]["palette"], [string, string, string]> = {
  food: ["#f6c177", "#c9733d", "#5a2e14"],
  stage: ["#1d2540", "#3b4a7a", "#e8ecff"],
  people: ["#f2b8a0", "#8a5a83", "#2b1d33"],
  campus: ["#a8d5ba", "#4f8a6b", "#1b3326"],
  indoor: ["#d9d4c7", "#8c8574", "#2e2a22"],
};

/** A clearly synthetic "photo": an illustrated scene, labelled, never mistakable for a real picture. */
function photoSvg(photo: PhotoEvidence): string {
  const [a, b, ink] = PALETTES[photo.scene.palette];
  const W = 1600;
  const H = 1200;
  let motif = "";
  switch (photo.scene.palette) {
    case "stage":
      motif = `
        <rect x="300" y="170" width="1000" height="560" rx="10" fill="#f4f6ff" opacity="0.95"/>
        <text x="800" y="420" font-family="${FONT}" font-size="64" font-weight="700" fill="#1d2540" text-anchor="middle">${escapeXml(photo.scene.title)}</text>
        <rect x="380" y="480" width="840" height="18" rx="9" fill="#c5cbe8"/>
        <rect x="380" y="530" width="640" height="18" rx="9" fill="#c5cbe8"/>
        ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle cx="${180 + i * 210}" cy="${1010 + (i % 2) * 30}" r="70" fill="#0b1022"/>`).join("")}`;
      break;
    case "food":
      motif = `
        <ellipse cx="800" cy="640" rx="480" ry="300" fill="#fff8ee"/>
        <ellipse cx="700" cy="620" rx="230" ry="150" fill="#f0c94a"/>
        <rect x="1030" y="470" width="150" height="230" rx="24" fill="#c98a4b" opacity="0.9"/>`;
      break;
    case "people":
      motif = [0, 1, 2]
        .map((i) => `<circle cx="${520 + i * 280}" cy="520" r="120" fill="${ink}" opacity="0.85"/><rect x="${410 + i * 280}" y="660" width="220" height="380" rx="100" fill="${ink}" opacity="0.7"/>`)
        .join("");
      break;
    default:
      motif = `<rect x="260" y="300" width="1080" height="600" fill="${ink}" opacity="0.5"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/>
    ${motif}
    <rect x="0" y="${H - 120}" width="${W}" height="120" fill="#000" opacity="0.45"/>
    <text x="40" y="${H - 50}" font-family="${FONT}" font-size="40" fill="#fff">${escapeXml(photo.scene.caption)}</text>
    <text x="${W - 40}" y="60" font-family="${FONT}" font-size="30" font-weight="700" fill="#fff" text-anchor="end" opacity="0.85">SYNTHETIC · LifeSim</text>
  </svg>`;
}

function exifFor(photo: PhotoEvidence, zone: Zone): string {
  const stamp = exifDateTime(photo.recordedAt, zone);
  const zeroth = {
    [piexif.ImageIFD.Make!]: "LifeSim",
    [piexif.ImageIFD.Model!]: "Synthetic Camera",
    [piexif.ImageIFD.Software!]: "lifesim 0.1",
    [piexif.ImageIFD.DateTime!]: stamp,
  };
  const exif = {
    [piexif.ExifIFD.DateTimeOriginal!]: stamp,
    [piexif.ExifIFD.DateTimeDigitized!]: stamp,
  };
  const gps: Record<number, unknown> = {};
  if (photo.gps) {
    const utc = new Date(photo.recordedAt);
    gps[piexif.GPSIFD.GPSLatitudeRef!] = photo.gps.lat >= 0 ? "N" : "S";
    gps[piexif.GPSIFD.GPSLatitude!] = piexif.GPSHelper.degToDmsRational(Math.abs(photo.gps.lat));
    gps[piexif.GPSIFD.GPSLongitudeRef!] = photo.gps.lng >= 0 ? "E" : "W";
    gps[piexif.GPSIFD.GPSLongitude!] = piexif.GPSHelper.degToDmsRational(Math.abs(photo.gps.lng));
    gps[piexif.GPSIFD.GPSDateStamp!] = utc.toISOString().slice(0, 10).replace(/-/g, ":");
    gps[piexif.GPSIFD.GPSTimeStamp!] = [
      [utc.getUTCHours(), 1],
      [utc.getUTCMinutes(), 1],
      [utc.getUTCSeconds(), 1],
    ];
  }
  return piexif.dump({ "0th": zeroth, Exif: exif, GPS: gps });
}

/** Render a photo as JPEG. Camera photos get EXIF (time, optional GPS); WhatsApp copies get none, like the real app. */
export async function renderPhoto(photo: PhotoEvidence, zone: Zone): Promise<Buffer> {
  const jpeg = await sharp(Buffer.from(photoSvg(photo))).jpeg({ quality: 82 }).toBuffer();
  if (!photo.hasExif) return jpeg;
  const withExif = piexif.insert(exifFor(photo, zone), jpeg.toString("binary"));
  return Buffer.from(withExif, "binary");
}

const APP_THEMES: Record<string, { bar: string; text: string; bg: string }> = {
  WhatsApp: { bar: "#075E54", text: "#ffffff", bg: "#ECE5DD" },
  Gmail: { bar: "#ffffff", text: "#202124", bg: "#ffffff" },
  PowerPoint: { bar: "#B7472A", text: "#ffffff", bg: "#f7f3f2" },
};

/** Render a phone screenshot (1080×2400) as PNG, the way Android saves them. */
export async function renderScreenshot(shot: ScreenshotEvidence, zone: Zone): Promise<Buffer> {
  const theme = APP_THEMES[shot.app] ?? { bar: "#333333", text: "#ffffff", bg: "#fafafa" };
  const W = 1080;
  const H = 2400;
  let y = 420;
  const body: string[] = [];
  for (const line of shot.lines) {
    const isChat = shot.app === "WhatsApp";
    const mine = isChat && line.startsWith("You:");
    const wrapped = wrap(line, isChat ? 30 : 36);
    const blockH = wrapped.length * 58 + 50;
    if (isChat) {
      const x = mine ? 300 : 60;
      body.push(`<rect x="${x}" y="${y}" width="720" height="${blockH}" rx="28" fill="${mine ? "#DCF8C6" : "#ffffff"}"/>`);
    }
    wrapped.forEach((text, i) => {
      const x = isChat ? (mine ? 340 : 100) : 80;
      body.push(`<text x="${x}" y="${y + 70 + i * 58}" font-family="${FONT}" font-size="44" fill="#1f1f1f">${escapeXml(text)}</text>`);
    });
    y += blockH + 36;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect width="${W}" height="${H}" fill="${theme.bg}"/>
    <rect width="${W}" height="110" fill="${theme.bar}"/>
    <text x="60" y="76" font-family="${FONT}" font-size="40" fill="${theme.text}">${clock(shot.t, zone)}</text>
    <rect y="110" width="${W}" height="220" fill="${theme.bar}"/>
    <text x="60" y="${110 + 140}" font-family="${FONT}" font-size="52" font-weight="700" fill="${theme.text}">${escapeXml(shot.header)}</text>
    ${body.join("\n")}
    <text x="${W / 2}" y="${H - 60}" font-family="${FONT}" font-size="30" fill="#888" text-anchor="middle">SYNTHETIC · LifeSim</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
