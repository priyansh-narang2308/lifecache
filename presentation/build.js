// LifeCache · SNH 2026 presentation. Run: node build.js
// Writes LifeCache_SNH26_Presentation.pptx next to this file.
const path = require('path');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const sharp = require('sharp');
const pptxgen = require('pptxgenjs');
const Lu = require('react-icons/lu');
const prepare = require('./prepare');

const { applyTheme } = require('./apply_theme');
const OUT = path.join(__dirname, 'LifeCache_SNH26_Presentation.pptx');
const IMG = (f) => path.join(__dirname, 'assets/framed', f);

// ── Design system ────────────────────────────────────────────────────────────
const K = {
  bg: 'F6F2EA', // warm ivory
  surface: 'FCFAF5', // cream card
  surface2: 'EFE9DE', // deeper cream
  line: 'E0D8CA', // warm grey hairline
  ink: '1F201C', // charcoal
  ink2: '45463F',
  muted: '78756C',
  sage: '56694C', // olive-sage accent
  sageDeep: '3E4D37',
  sageL: 'E3E8DA',
  sageM: 'B4C1A7',
  violet: '6B5FB5', // "inferred" (matches the app)
  violetL: 'ECE9F7',
  amber: 'B0731A', // "conflict" (matches the app)
  amberL: 'F6EAD3',
  white: 'FFFFFF',
};
const HEAD = 'Georgia';
const BODY = 'Arial';
const THEME = {
  name: 'LifeCache Editorial',
  headFontFace: HEAD,
  bodyFontFace: BODY,
  colors: {
    dk1: K.ink, lt1: K.white, dk2: K.ink2, lt2: K.bg,
    accent1: K.sage, accent2: K.amber, accent3: K.violet,
    accent4: K.muted, accent5: K.sageM, accent6: K.sageDeep,
    hlink: K.sage, folHlink: K.sageDeep,
  },
};

const W = 13.333;
const M = 0.6; // outer margin
const CW = W - 2 * M; // content width

// ── Icons (lucide) rendered to PNG ───────────────────────────────────────────
const iconCache = new Map();
async function icon(name, color, size = 256) {
  const key = `${name}-${color}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const svg = renderToStaticMarkup(
    React.createElement(Lu[name], { color: `#${color}`, size, strokeWidth: 1.8 })
  );
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  const data = 'image/png;base64,' + buf.toString('base64');
  iconCache.set(key, data);
  return data;
}

// ── Helpers ──────────────────────────────────────────────────────────────────
let pres;
const txt = (slide, text, o) =>
  slide.addText(text, { isTextBox: true, margin: 0, fontFace: BODY, color: K.ink, valign: 'top', ...o });

function card(slide, x, y, w, h, o = {}) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x, y, w, h,
    rectRadius: o.r ?? 0.14,
    fill: { color: o.fill ?? K.surface },
    line: o.line === null ? { type: 'none' } : { color: o.line ?? K.line, width: o.lineW ?? 0.75, dashType: o.dash ?? 'solid' },
    shadow: o.shadow
      ? { type: 'outer', color: '6B5B45', opacity: 0.12, blur: 10, offset: 3, angle: 90 }
      : undefined,
    objectName: o.name,
  });
}

async function badge(slide, x, y, d, iconName, fg, bg) {
  slide.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: bg }, line: { type: 'none' } });
  const p = d * 0.25;
  slide.addImage({ data: await icon(iconName, fg), x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p });
}

function arrow(slide, x1, y1, x2, y2, o = {}) {
  slide.addShape(pres.shapes.LINE, {
    x: Math.min(x1, x2), y: Math.min(y1, y2),
    w: Math.abs(x2 - x1) || 0.0001, h: Math.abs(y2 - y1) || 0.0001,
    flipH: x2 < x1, flipV: y2 < y1,
    line: {
      color: o.color ?? K.muted, width: o.w ?? 1.5, dashType: o.dash ?? 'solid',
      endArrowType: 'triangle', beginArrowType: o.both ? 'triangle' : undefined,
    },
  });
}

/** Small caps label, e.g. "WHY IT MATTERS". */
const label = (slide, text, x, y, w, color = K.sage) =>
  txt(slide, text.toUpperCase(), { x, y, w, h: 0.25, fontSize: 10.5, bold: true, color, charSpacing: 1.5 });

/** Phone image: framed PNG is 1474 x 2890 px. */
const PHONE_RATIO = 1474 / 2890;
function phone(slide, name, x, y, h, alt) {
  slide.addImage({ path: IMG(`phone-${name}.png`), x, y, h, w: h * PHONE_RATIO, altText: alt });
  return h * PHONE_RATIO;
}

function content(section, eyebrow, title) {
  const s = pres.addSlide({ masterName: 'LC_CONTENT', sectionTitle: section });
  s.addText(eyebrow.toUpperCase(), { placeholder: 'eyebrow' });
  s.addText(title, { placeholder: 'title' });
  return s;
}

// ── Build ────────────────────────────────────────────────────────────────────
async function build() {
  await prepare();
  pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE';
  pres.theme = { headFontFace: HEAD, bodyFontFace: BODY };
  pres.title = 'LifeCache — SNH 2026';
  pres.author = 'Priyansh Narang';
  pres.subject = 'SNH-AD-05 · Personal Experience Reconstruction Engine';

  pres.defineSlideMaster({
    title: 'LC_CONTENT',
    background: { color: K.bg },
    margin: [0.5, M, 0.6, M],
    objects: [
      { text: { text: 'LifeCache   ·   SNH-AD-05   ·   App Development', options: { x: M, y: 7.0, w: 6, h: 0.25, fontFace: BODY, fontSize: 9, color: K.muted, margin: 0 } } },
      { placeholder: { options: { name: 'eyebrow', type: 'body', x: M, y: 0.48, w: CW, h: 0.3, fontFace: BODY, fontSize: 10.5, bold: true, color: K.sage, charSpacing: 1.5, margin: 0, align: 'left', valign: 'top' }, text: '' } },
      { placeholder: { options: { name: 'title', type: 'title', x: M, y: 0.82, w: CW, h: 0.95, fontFace: HEAD, fontSize: 30, color: K.ink, margin: 0, align: 'left', valign: 'top', lineSpacingMultiple: 0.95 }, text: '' } },
    ],
    slideNumber: { x: W - M - 0.6, y: 7.0, w: 0.6, h: 0.25, fontFace: BODY, fontSize: 9, color: K.muted, align: 'right' },
  });
  pres.defineSlideMaster({ title: 'LC_COVER', background: { color: K.bg } });

  await slideCover();
  await slideProblem();
  await slideSolution();
  await slideBuilt();
  await slideArchitecture();
  await slideFeatures();
  await slideDifferentiators();
  await slideImpact();
  await slideDemo();
  await slideChecklist();

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log('Wrote', path.basename(OUT));
}

// 01 ── Basic information ─────────────────────────────────────────────────────
async function slideCover() {
  pres.addSection({ title: '01 Basic Information' });
  const s = pres.addSlide({ masterName: 'LC_COVER', sectionTitle: '01 Basic Information' });

  label(s, 'SpectoV National Hackathon 2026  ·  01 Basic Information', M, 0.62, 7);
  s.addImage({ path: IMG('icon-rounded.png'), x: M, y: 1.35, w: 0.78, h: 0.78, altText: 'LifeCache app icon' });
  txt(s, 'LifeCache', { x: M, y: 2.3, w: 6.6, h: 1.05, fontFace: HEAD, fontSize: 58, color: K.ink });
  txt(s, 'Your phone remembers. LifeCache shows how.', { x: M, y: 3.35, w: 6.6, h: 0.45, fontFace: HEAD, fontSize: 20, italic: true, color: K.sage });
  txt(s, 'An on-device engine that rebuilds what happened in your day from the data already on your phone, and shows the evidence behind every step.', {
    x: M, y: 3.95, w: 6.1, h: 0.75, fontSize: 14, color: K.ink2, lineSpacingMultiple: 1.15,
  });

  const info = [
    ['Full name', 'Priyansh Narang'],
    ['Track', 'App Development'],
    ['Project ID', 'SNH-AD-05'],
    ['Project title', 'LifeCache: Personal Experience Reconstruction Engine'],
  ];
  const cw = 3.0, ch = 0.82, gx = 0.15, gy = 0.15, y0 = 5.0;
  info.forEach(([k, v], i) => {
    const x = M + (i % 2) * (cw + gx);
    const y = y0 + Math.floor(i / 2) * (ch + gy);
    card(s, x, y, cw, ch, { fill: K.surface });
    txt(s, k.toUpperCase(), { x: x + 0.2, y: y + 0.13, w: cw - 0.4, h: 0.2, fontSize: 9, bold: true, color: K.muted, charSpacing: 1.2 });
    txt(s, v, { x: x + 0.2, y: y + 0.36, w: cw - 0.4, h: 0.4, fontSize: i === 3 ? 11.5 : 14, bold: true, color: K.ink, valign: 'top', lineSpacingMultiple: 0.95 });
  });

  // Right: real app screens on a soft sage panel.
  card(s, 7.35, 0.55, W - 7.35 - M, 6.4, { fill: K.sageL, line: null, r: 0.25 });
  phone(s, 'answer', 7.62, 0.78, 5.4, 'LifeCache answer screen with cited sentences');
  phone(s, 'days', 10.15, 1.05, 5.4, 'LifeCache Days screen with map and timeline');
  txt(s, 'Real screens · iPhone 17 Pro simulator · synthetic demo day', { x: 7.6, y: 6.52, w: W - M - 7.6 - 0.25, h: 0.25, fontSize: 9.5, color: K.sageDeep, align: 'center' });

  s.addNotes('LifeCache, by Priyansh Narang. App Development track, project SNH-AD-05: a personal experience reconstruction engine. It rebuilds what happened in your day from data already on your phone, and shows its evidence for every step.');
}

// 02 ── Problem & context ─────────────────────────────────────────────────────
async function slideProblem() {
  pres.addSection({ title: '02 Problem & Context' });
  const s = content('02 Problem & Context', '02  ·  Problem & Context', 'Life is scattered across apps, and none can say what happened');

  const L = M, LW = 6.2;
  label(s, 'The problem', L, 2.0, LW);
  txt(s, [
    { text: 'We record our days in separate silos. When it matters, ', options: {} },
    { text: '“What actually happened at my presentation?”', options: { italic: true } },
    { text: ' nothing joins the pieces, and AI summaries can’t say what is fact and what is a guess.', options: {} },
  ], { x: L, y: 2.3, w: LW, h: 0.95, fontSize: 14.5, color: K.ink2, lineSpacingMultiple: 1.15 });

  const silos = [
    ['LuImage', 'Photos'], ['LuCalendar', 'Calendar'], ['LuMessageCircle', 'Messages'],
    ['LuMapPin', 'Location'], ['LuMic', 'Voice notes'], ['LuSmartphone', 'Screenshots'],
  ];
  const tw = 0.95, tg = (LW - 6 * tw) / 5;
  for (let i = 0; i < silos.length; i++) {
    const x = L + i * (tw + tg);
    card(s, x, 3.55, tw, 1.0, { fill: K.surface });
    await badge(s, x + (tw - 0.42) / 2, 3.68, 0.42, silos[i][0], K.ink2, K.surface2);
    txt(s, silos[i][1], { x, y: 4.18, w: tw, h: 0.25, fontSize: 10, color: K.ink2, align: 'center' });
  }
  txt(s, 'Each app holds one slice: no shared timeline, no sources, no way to check.', {
    x: L, y: 4.65, w: LW, h: 0.25, fontSize: 11, italic: true, color: K.muted,
  });

  label(s, 'Who it is for', L, 5.15, LW);
  const users = [
    ['LuGraduationCap', 'Students', 'Classes, projects, meetings'],
    ['LuHeartHandshake', 'Families & carers', 'Days as memory cues'],
    ['LuFileCheck', 'Anyone documenting', 'Dated, sourced records'],
  ];
  const uw = (LW - 0.3) / 3;
  for (let i = 0; i < users.length; i++) {
    const x = L + i * (uw + 0.15);
    card(s, x, 5.45, uw, 1.2, { fill: K.surface });
    await badge(s, x + 0.15, 5.6, 0.38, users[i][0], K.sage, K.sageL);
    txt(s, users[i][1], { x: x + 0.15, y: 6.06, w: uw - 0.3, h: 0.22, fontSize: 11, bold: true });
    txt(s, users[i][2], { x: x + 0.15, y: 6.3, w: uw - 0.3, h: 0.25, fontSize: 9.5, color: K.muted });
  }

  // Right column: why it matters + mapped challenge
  const R = 7.15, RW = W - M - R;
  label(s, 'Why it matters', R, 2.0, RW);
  const stats = [
    ['~70%', 'of smartphone photos are never looked at again: capture is not memory.', 'Popsa survey of 8,000 consumers, 2026'],
    ['8.8M', 'Indians aged 60+ live with dementia, where reviewing cues from a day helps recall.', 'LASI-DAD, 2023'],
    ['0 of 6', 'tools we reviewed join photos, places, plans and messages into one checked timeline.', 'Our review: Ask Photos, Maps Timeline, Journal, Recall, Rewind, LSC'],
  ];
  stats.forEach(([n, t, src], i) => {
    const y = 2.32 + i * 0.98;
    txt(s, n, { x: R, y, w: 1.55, h: 0.6, fontFace: HEAD, fontSize: 30, color: K.sage, valign: 'middle' });
    txt(s, t, { x: R + 1.65, y: y + 0.02, w: RW - 1.65, h: 0.52, fontSize: 12.5, color: K.ink, lineSpacingMultiple: 1.05 });
    txt(s, src, { x: R + 1.65, y: y + 0.56, w: RW - 1.65, h: 0.22, fontSize: 9, color: K.muted });
  });

  card(s, R, 5.45, RW, 1.2, { fill: K.sageDeep, line: null });
  txt(s, 'MAPPED CHALLENGE', { x: R + 0.25, y: 5.6, w: RW - 0.5, h: 0.22, fontSize: 9.5, bold: true, color: K.sageM, charSpacing: 1.5 });
  txt(s, 'SNH-AD-05 · Personal Experience Reconstruction Engine', { x: R + 0.25, y: 5.86, w: RW - 0.4, h: 0.32, fontFace: HEAD, fontSize: 13.5, color: K.white });
  txt(s, 'App Development track · rebuild past experiences from personal data, separating direct evidence from inference.', { x: R + 0.25, y: 6.2, w: RW - 0.5, h: 0.38, fontSize: 10, color: 'E4E9DE', lineSpacingMultiple: 0.95 });

  s.addNotes('Problem: life data is fragmented across apps, and AI summaries do not separate fact from guess. Users: students and young professionals first (the brief\'s own example), then families/caregivers and anyone who must document what happened. Numbers are from published surveys cited in research/lifecache-pain-points.md.');
}

// 03 ── Solution overview: workflow ──────────────────────────────────────────
async function slideSolution() {
  pres.addSection({ title: '03 Solution Overview' });
  const s = content('03 Solution Overview', '03  ·  Solution Overview', 'From scattered records to one day you can check');

  const top = 2.05, cardTop = 2.38, cardH = 3.4;
  const cols = [1.95, 1.95, 3.1, 1.88, 1.85];
  const gap = (CW - cols.reduce((a, b) => a + b, 0)) / (cols.length - 1);
  const xs = [];
  cols.reduce((x, w) => { xs.push(x); return x + w + gap; }, M);
  const stage = ['1 · Sources', '2 · Read on device', '3 · Reconstruct', '4 · Graph', '5 · Answer'];
  stage.forEach((t, i) => label(s, t, xs[i], top, cols[i], K.muted));

  // 1. Sources
  card(s, xs[0], cardTop, cols[0], cardH, { shadow: true });
  const sources = [
    ['LuImage', 'Photos & screenshots'], ['LuCalendar', 'Calendar'], ['LuMapPin', 'Location log'],
    ['LuMic', 'Voice notes'], ['LuMessageCircle', 'WhatsApp export'], ['LuMap', 'Google Timeline'],
    ['LuFileText', 'Documents'], ['LuLayoutGrid', 'App usage *'], ['LuBell', 'Notifications *'],
  ];
  for (let i = 0; i < sources.length; i++) {
    const y = cardTop + 0.17 + i * 0.33;
    await badge(s, xs[0] + 0.14, y, 0.27, sources[i][0], K.ink2, K.surface2);
    txt(s, sources[i][1], { x: xs[0] + 0.5, y, w: cols[0] - 0.55, h: 0.27, fontSize: 10, color: K.ink, valign: 'middle' });
  }
  txt(s, '* Android', { x: xs[0] + 0.14, y: cardTop + cardH - 0.27, w: 1.5, h: 0.2, fontSize: 9, color: K.muted });

  // 2. Perception
  card(s, xs[1], cardTop, cols[1], cardH, { shadow: true });
  const reads = [
    ['LuScanText', 'Text in screenshots', 'Apple Vision · ML Kit'],
    ['LuAudioLines', 'Voice transcripts', 'Apple Speech · Android'],
    ['LuFileInput', 'Importers', 'WhatsApp, Timeline, PDF, Office'],
  ];
  for (let i = 0; i < reads.length; i++) {
    const y = cardTop + 0.2 + i * 1.05;
    await badge(s, xs[1] + 0.15, y, 0.4, reads[i][0], K.sage, K.sageL);
    txt(s, reads[i][1], { x: xs[1] + 0.15, y: y + 0.47, w: cols[1] - 0.3, h: 0.24, fontSize: 11.5, bold: true });
    txt(s, reads[i][2], { x: xs[1] + 0.15, y: y + 0.71, w: cols[1] - 0.3, h: 0.32, fontSize: 9.5, color: K.muted, lineSpacingMultiple: 0.95 });
  }

  // 3. Engine
  card(s, xs[2], cardTop, cols[2], cardH, { fill: K.sageDeep, line: null, shadow: true });
  txt(s, 'Reconstruction engine', { x: xs[2] + 0.22, y: cardTop + 0.16, w: cols[2] - 0.44, h: 0.3, fontFace: HEAD, fontSize: 15, color: K.white });
  txt(s, 'packages/engine · pure TypeScript', { x: xs[2] + 0.22, y: cardTop + 0.46, w: cols[2] - 0.44, h: 0.22, fontSize: 9.5, color: K.sageM });
  const steps = [
    ['Clean', 'drop GPS jumps'], ['Segment', 'HMM: stays & moves'], ['Events', 'stays, journeys, moments'],
    ['Match plans', 'calendar vs. reality'], ['Claims', 'evidence or inference'], ['Conflicts', 'rules find disagreements'],
    ['Confidence', 'Platt-calibrated per rule'],
  ];
  steps.forEach(([a, b], i) => {
    const y = cardTop + 0.82 + i * 0.355;
    s.addShape(pres.shapes.OVAL, { x: xs[2] + 0.22, y: y + 0.02, w: 0.24, h: 0.24, fill: { color: K.sage }, line: { type: 'none' } });
    txt(s, String(i + 1), { x: xs[2] + 0.22, y: y + 0.02, w: 0.24, h: 0.24, fontSize: 9, bold: true, color: K.white, align: 'center', valign: 'middle' });
    txt(s, [
      { text: a + '  ', options: { bold: true, color: K.white } },
      { text: b, options: { color: 'D5DDCB' } },
    ], { x: xs[2] + 0.58, y, w: cols[2] - 0.7, h: 0.28, fontSize: 10.5, valign: 'middle' });
  });

  // 4. Graph
  card(s, xs[3], cardTop, cols[3], cardH, { shadow: true });
  txt(s, 'Events · claims · conflicts', { x: xs[3] + 0.15, y: cardTop + 0.18, w: cols[3] - 0.3, h: 0.22, fontSize: 9.5, color: K.muted });
  const kinds = [
    ['Evidence', 'A record says so', K.ink2, K.surface, 'solid'],
    ['Inferred', 'Worked out by a named rule', K.violet, K.violetL, 'dash'],
    ['Conflict', 'Records disagree; you settle it', K.amber, K.amberL, 'solid'],
  ];
  kinds.forEach(([k, d, c, f, dash], i) => {
    const y = cardTop + 0.52 + i * 0.93;
    card(s, xs[3] + 0.15, y, cols[3] - 0.3, 0.8, { fill: f, line: c, lineW: 1.25, dash, r: 0.1 });
    txt(s, k, { x: xs[3] + 0.3, y: y + 0.1, w: cols[3] - 0.6, h: 0.24, fontSize: 11.5, bold: true, color: c });
    txt(s, d, { x: xs[3] + 0.3, y: y + 0.36, w: cols[3] - 0.6, h: 0.38, fontSize: 9.5, color: K.ink2, lineSpacingMultiple: 0.95 });
  });

  // 5. Answer
  card(s, xs[4], cardTop, cols[4], cardH, { shadow: true });
  const flow = ['Parse question', 'Find events', 'Write account', 'Check every sentence', 'Cited answer'];
  flow.forEach((t, i) => {
    const y = cardTop + 0.18 + i * 0.54;
    const last = i === flow.length - 1;
    card(s, xs[4] + 0.15, y, cols[4] - 0.3, 0.4, { fill: last ? K.sage : K.surface2, line: null, r: 0.2 });
    txt(s, t, { x: xs[4] + 0.15, y, w: cols[4] - 0.3, h: 0.4, fontSize: 10.5, bold: last, color: last ? K.white : K.ink, align: 'center', valign: 'middle' });
    if (!last) arrow(s, xs[4] + cols[4] / 2, y + 0.41, xs[4] + cols[4] / 2, y + 0.53, { w: 1 });
  });
  txt(s, 'Apple Intelligence or templates', {
    x: xs[4] + 0.15, y: cardTop + 2.95, w: cols[4] - 0.3, h: 0.25, fontSize: 9, align: 'center', color: K.muted, lineSpacingMultiple: 0.95,
  });

  // Arrows between stages
  for (let i = 0; i < cols.length - 1; i++) {
    const x1 = xs[i] + cols[i] + 0.05, x2 = xs[i + 1] - 0.05, y = cardTop + cardH / 2;
    arrow(s, x1, y, x2, y, { color: K.sage, w: 2 });
  }

  // Storage band
  const by = 6.08;
  card(s, M, by, CW, 0.6, { fill: K.ink, line: null, r: 0.3 });
  s.addImage({ data: await icon('LuLock', K.sageM), x: M + 0.3, y: by + 0.17, w: 0.26, h: 0.26 });
  txt(s, [
    { text: 'Everything stays on the phone   ', options: { bold: true, color: K.white } },
    { text: 'SQLite encrypted with SQLCipher  ·  256-bit key in Keychain / Keystore  ·  0 network requests, counted in the app', options: { color: 'CFCBC2' } },
  ], { x: M + 0.72, y: by, w: CW - 1, h: 0.6, fontSize: 11.5, valign: 'middle' });
  arrow(s, xs[2] + cols[2] / 2, cardTop + cardH + 0.03, xs[2] + cols[2] / 2, by - 0.03, { color: K.sage, w: 1.5, both: true });

  s.addNotes('The whole pipeline runs on the phone. Sources are read on device (OCR and speech models are built into iOS and Android), the TypeScript engine turns records into an experience graph, and answers are written either by Apple Intelligence or by templates. Every sentence is checked against the claims it cites before it is shown.');
}

// 03b ── Technologies & what was built ───────────────────────────────────────
async function slideBuilt() {
  const s = content('03 Solution Overview', '03  ·  Solution Overview', 'Built on a modern mobile stack, verified by 141 automated tests');

  const LW = 6.35;
  label(s, 'Key technologies & frameworks', M, 2.0, LW);
  const tech = [
    ['LuSmartphone', 'App', 'React Native 0.86 · Expo SDK 57 · Expo Router · NativeWind · Reanimated'],
    ['LuCpu', 'Engine', 'TypeScript · hidden Markov model segmentation · rule-based conflicts · Platt calibration'],
    ['LuSparkles', 'On-device models', 'Apple Vision, Speech, NaturalLanguage, Foundation Models · Google ML Kit · Android SpeechRecognizer'],
    ['LuShieldCheck', 'Data & security', 'expo-sqlite with SQLCipher · Keychain / Keystore via expo-secure-store'],
    ['LuFlaskConical', 'Quality', 'Vitest · LifeSim synthetic days with known truth · accuracy benchmark'],
  ];
  for (let i = 0; i < tech.length; i++) {
    const y = 2.32 + i * 0.86;
    card(s, M, y, LW, 0.74, { fill: K.surface });
    await badge(s, M + 0.15, y + 0.15, 0.44, tech[i][0], K.sage, K.sageL);
    txt(s, tech[i][1], { x: M + 0.75, y: y + 0.1, w: 1.6, h: 0.25, fontSize: 12, bold: true });
    txt(s, tech[i][2], { x: M + 0.75, y: y + 0.34, w: LW - 0.95, h: 0.36, fontSize: 10.5, color: K.ink2, lineSpacingMultiple: 0.95 });
  }

  const R = 7.3, RW = W - M - R;
  label(s, 'What we built', R, 2.0, RW);
  const tiles = [
    ['4', 'tabs', 'Ask · Days · Sources · Privacy, plus answer, evidence and conflict screens'],
    ['9', 'data sources', 'read and joined on the phone'],
    ['3', 'native modules', 'Swift and Kotlin: OCR, AI, Android usage & notifications'],
    ['141', 'tests', '96 engine · 22 LifeSim · 23 benchmark'],
    ['60', 'simulated days', 'scored against two baselines'],
    ['1', 'Android APK', 'built with EAS, installs on Android 7.0+'],
  ];
  const tw = (RW - 0.15) / 2, th = 1.22;
  tiles.forEach(([n, u, d], i) => {
    const x = R + (i % 2) * (tw + 0.15);
    const y = 2.32 + Math.floor(i / 2) * (th + 0.12);
    card(s, x, y, tw, th, { fill: i === 3 ? K.sageL : K.surface });
    txt(s, [
      { text: n, options: { fontFace: HEAD, fontSize: 26, color: K.sage } },
      { text: '  ' + u, options: { fontSize: 11.5, bold: true, color: K.ink } },
    ], { x: x + 0.18, y: y + 0.12, w: tw - 0.3, h: 0.5, valign: 'middle' });
    txt(s, d, { x: x + 0.18, y: y + 0.64, w: tw - 0.3, h: 0.5, fontSize: 9.5, color: K.ink2, lineSpacingMultiple: 0.95 });
  });

  txt(s, 'Development began on 12 Oct 2026 with the organisers’ approval; the full history and AI-assistance disclosure are in docs/disclosure.md.', {
    x: M, y: 6.68, w: CW, h: 0.22, fontSize: 9, color: K.muted,
  });
  s.addNotes('Stack and deliverables. Test counts come from running pnpm test: 96 engine, 22 LifeSim and 23 benchmark tests, all passing.');
}

// 04 ── App development: architecture ───────────────────────────────────────
async function slideArchitecture() {
  pres.addSection({ title: '04 App Development' });
  const s = content('04 App Development', '04  ·  App Development', 'A fully on-device architecture: no server, no account, nothing uploaded');

  const X = M, DW = 8.25, Y = 2.0, DH = 4.75;
  card(s, X, Y, DW, DH, { fill: K.surface, r: 0.22, shadow: true });
  s.addImage({ data: await icon('LuSmartphone', K.muted), x: X + 0.25, y: Y + 0.17, w: 0.22, h: 0.22 });
  txt(s, 'ON THE PHONE  ·  ONE REACT NATIVE APP', { x: X + 0.55, y: Y + 0.17, w: 5, h: 0.22, fontSize: 9.5, bold: true, color: K.muted, charSpacing: 1.2, valign: 'middle' });

  const layers = [
    { name: 'Screens', sub: 'app/ · Expo Router', chips: ['Ask', 'Days', 'Sources', 'Privacy', 'Answer', 'Evidence', 'Conflict', 'Settings'], fill: K.sageL, ink: K.ink, chip: K.white },
    { name: 'App services', sub: 'lib/', chips: ['9 source importers', 'Database repository', 'Narration adapter', 'Preferences'], fill: K.surface2, ink: K.ink, chip: K.white },
    { name: 'Engine', sub: 'packages/engine', chips: ['reconstruct', 'parseQuestion', 'answerQuestion', 'narrate', 'validateNarration'], fill: K.sageDeep, ink: K.white, chip: '4E5F46' },
    { name: 'Native', sub: 'modules/ · Expo modules', chips: ['lifecache-ocr', 'lifecache-ai', 'lifecache-android', 'Location', 'Media', 'Calendar'], fill: K.surface2, ink: K.ink, chip: K.white },
    { name: 'Storage', sub: 'encrypted', chips: ['SQLite + SQLCipher', 'Key in Keychain / Keystore', 'Cached graphs'], fill: K.ink, ink: K.white, chip: '34352F' },
  ];
  const lx = X + 0.55, lw = DW - 0.8, lh = 0.7, lg = 0.13;
  layers.forEach((L, i) => {
    const y = Y + 0.55 + i * (lh + lg);
    card(s, lx, y, lw, lh, { fill: L.fill, line: null, r: 0.12 });
    txt(s, L.name, { x: lx + 0.2, y: y + 0.12, w: 1.6, h: 0.26, fontSize: 12.5, bold: true, color: L.ink });
    txt(s, L.sub, { x: lx + 0.2, y: y + 0.39, w: 1.7, h: 0.22, fontSize: 9, color: L.ink === K.white ? 'C9CFC0' : K.muted });
    // chips, laid out left to right
    let cx = lx + 1.95;
    const cy = y + 0.2;
    for (const c of L.chips) {
      const w = Math.max(0.5, c.length * 0.06 + 0.22);
      if (cx + w > lx + lw - 0.12) break;
      card(s, cx, cy, w, 0.3, { fill: L.chip, line: null, r: 0.15 });
      txt(s, c, { x: cx, y: cy, w, h: 0.3, fontSize: 9.5, color: L.ink, align: 'center', valign: 'middle' });
      cx += w + 0.08;
    }
  });
  // request / result arrows down the left gutter
  arrow(s, X + 0.3, Y + 0.65, X + 0.3, Y + DH - 0.25, { color: K.sageM, w: 1.5, both: true });

  // Right: the format's App → Backend/API → Database, as it is in LifeCache
  const R = X + DW + 0.4, RW = W - M - R;
  label(s, 'App → Backend / API → Database', R, 2.0, RW);
  const nodes = [
    ['LuSmartphone', 'App', 'Expo Router screens and state', K.surface, K.line],
    ['LuCpu', 'Backend / API: in-process', 'The TypeScript engine and native modules, called through the Expo Modules API. No server, no cloud API.', K.sageL, K.sageM],
    ['LuDatabase', 'Database', 'SQLite on the phone, encrypted with SQLCipher', K.surface, K.line],
  ];
  const nh = [0.78, 1.08, 0.78];
  let ny = 2.32;
  for (let i = 0; i < nodes.length; i++) {
    const [ic, t, d, f, l] = nodes[i];
    card(s, R, ny, RW, nh[i], { fill: f, line: l });
    await badge(s, R + 0.15, ny + 0.17, 0.42, ic, K.sage, i === 1 ? K.white : K.sageL);
    txt(s, t, { x: R + 0.7, y: ny + 0.14, w: RW - 0.85, h: 0.25, fontSize: 12, bold: true });
    txt(s, d, { x: R + 0.7, y: ny + 0.4, w: RW - 0.85, h: nh[i] - 0.48, fontSize: 10, color: K.ink2, lineSpacingMultiple: 0.95 });
    if (i < nodes.length - 1) arrow(s, R + RW / 2, ny + nh[i] + 0.03, R + RW / 2, ny + nh[i] + 0.22, { color: K.sage, w: 1.75 });
    ny += nh[i] + 0.25;
  }
  card(s, R, 5.66, RW, 1.09, { fill: K.ink, line: null });
  txt(s, '0 bytes', { x: R + 0.2, y: 5.8, w: RW - 0.4, h: 0.4, fontFace: HEAD, fontSize: 20, color: K.white });
  txt(s, 'left the phone: every request is counted on the Privacy tab', { x: R + 0.2, y: 6.22, w: RW - 0.4, h: 0.4, fontSize: 10, color: 'CFCBC2' });

  s.addNotes('Mobile architecture. One React Native app with five layers. There is no backend by design: the "API" layer is in-process, the engine and native modules, and the database is SQLite encrypted with SQLCipher. The Privacy tab counts every network request the app makes.');
}

// 04b ── Key mobile functionalities ─────────────────────────────────────────
async function slideFeatures() {
  const s = content('04 App Development', '04  ·  App Development', 'Key mobile functionalities, shown in the real app');
  const items = [
    ['ask', 'Ask in plain words', 'Questions like “my presentation last Thursday” become a time, people, places and a topic.'],
    ['answer', 'Answers that cite', 'Every sentence links to the records behind it. Tap a number to open one.'],
    ['conflict', 'Conflicts you can settle', 'Calendar says Room 204, the phone says Seminar Hall B, 340 m away. Pick one.'],
    ['privacy', 'Privacy you can check', 'Network requests counted, storage listed, delete everything in one tap.'],
  ];
  const colW = CW / 4;
  items.forEach(([img, t, d], i) => {
    const cx = M + i * colW;
    const ph = 4.05;
    const pw = ph * PHONE_RATIO;
    phone(s, img, cx + (colW - pw) / 2, 1.82, ph, t);
    txt(s, t, { x: cx + 0.2, y: 5.85, w: colW - 0.4, h: 0.28, fontSize: 13, bold: true, align: 'center' });
    txt(s, d, { x: cx + 0.2, y: 6.15, w: colW - 0.4, h: 0.62, fontSize: 10.5, color: K.ink2, align: 'center', lineSpacingMultiple: 1.0 });
  });
  s.addNotes('Four core functions, each a real screen from the app running the synthetic demo day: Ask, cited answers, conflict resolution, and the Privacy tab. Also built: Days (timeline and map), Sources with per-source permissions, evidence and record detail screens, and settings.');
}

// 05 ── Differentiators ───────────────────────────────────────────────────────
async function slideDifferentiators() {
  pres.addSection({ title: '05 Impact & Demo Summary' });
  const s = content('05 Impact & Demo Summary', '05  ·  Key Differentiators', 'It shows its work: every step is evidence, an inference, or a conflict');

  const ih = 4.55, iw = ih * (654 / 900);
  card(s, M, 1.9, iw + 0.3, ih + 0.3, { fill: K.ink, line: null, r: 0.2 });
  s.addImage({ path: IMG('detail-moments.png'), x: M + 0.15, y: 2.05, w: iw, h: ih, altText: 'Answer timeline with inferred, conflict and evidence cards' });

  const R = M + iw + 0.75, RW = W - M - R;
  const diffs = [
    ['LuFileSearch', 'Evidence-graded, not just summarised', 'Solid cards come straight from a record. Dashed violet cards are worked out by a named rule and say so.'],
    ['LuShuffle', 'Conflicts are surfaced, not hidden', 'Rules catch wrong rooms, late starts and plans that never happened. You settle them; records stay intact.'],
    ['LuListChecks', 'Every sentence is verified', 'Times, places, people and quotes are checked against the cited claims. Any failure falls back to a template.'],
    ['LuLock', 'Private by construction', 'No server and no account. Encrypted on the phone, with on-device OCR, speech and Apple Intelligence.'],
  ];
  const dw = (RW - 0.2) / 2, dh = 2.17;
  for (let i = 0; i < diffs.length; i++) {
    const x = R + (i % 2) * (dw + 0.2);
    const y = 1.9 + Math.floor(i / 2) * (dh + 0.2);
    card(s, x, y, dw, dh, { fill: K.surface });
    await badge(s, x + 0.25, y + 0.25, 0.5, diffs[i][0], K.sage, K.sageL);
    txt(s, diffs[i][1], { x: x + 0.25, y: y + 0.9, w: dw - 0.5, h: 0.55, fontFace: HEAD, fontSize: 14.5, color: K.ink, lineSpacingMultiple: 0.95 });
    txt(s, diffs[i][2], { x: x + 0.25, y: y + 1.32, w: dw - 0.5, h: 0.8, fontSize: 10.5, color: K.ink2, lineSpacingMultiple: 1.05 });
  }
  s.addNotes('The core innovation from the brief, direct evidence versus inference, is the product. Show the three card styles, the conflict rules, the citation validator and the privacy model.');
}

// 05b ── Impact ───────────────────────────────────────────────────────────────
async function slideImpact() {
  const s = content('05 Impact & Demo Summary', '05  ·  Impact', 'Measured against a known truth, it beats both common baselines');

  const CWd = 7.0;
  label(s, 'Accuracy on 60 simulated days (LifeSim)', M, 2.0, CWd);
  s.addChart(pres.charts.BAR, [
    { name: 'LifeCache', labels: ['Events found (F1)', 'Right place', 'Evidence on right event', 'Conflicts caught'], values: [97, 100, 97, 100] },
    { name: 'Stay-point baseline', labels: ['Events found (F1)', 'Right place', 'Evidence on right event', 'Conflicts caught'], values: [75, 97, 81, 0] },
    { name: 'Trusting the calendar', labels: ['Events found (F1)', 'Right place', 'Evidence on right event', 'Conflicts caught'], values: [33, 46, 30, 0] },
  ], {
    x: M - 0.1, y: 2.3, w: CWd + 0.1, h: 3.85,
    barDir: 'col', barGrouping: 'clustered', barGapWidthPct: 55, barOverlapPct: -8,
    chartColors: [K.sage, K.sageM, 'D9D1C3'],
    showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 9, dataLabelColor: K.ink2, dataLabelFontFace: BODY, dataLabelFormatCode: '0"%"',
    showLegend: true, legendPos: 't', legendFontSize: 10, legendFontFace: BODY, legendColor: K.ink2,
    catAxisLabelColor: K.ink2, catAxisLabelFontSize: 10, catAxisLabelFontFace: BODY, catAxisLineShow: false,
    valAxisHidden: true, valAxisMaxVal: 110, valAxisMinVal: 0, valGridLine: { style: 'none' }, catGridLine: { style: 'none' },
  });
  txt(s, 'Synthetic days with a known truth, perfect text reading and named places; real-phone accuracy will be lower. Confidence is calibrated: Brier 0.010 vs 0.026 for a constant guess. All 2,604 answer sentences passed the citation check.', {
    x: M, y: 6.2, w: CWd, h: 0.55, fontSize: 9.5, color: K.muted, lineSpacingMultiple: 1.05,
  });

  const R = 8.05, RW = W - M - R;
  label(s, 'Expected impact & value', R, 2.0, RW);
  const imp = [
    ['LuClock', 'Answers in seconds', 'What happened at a class, meeting or trip, rebuilt from data the phone already has. The demo day rebuilds in about 30 ms.'],
    ['LuBadgeCheck', 'Answers you can trust', 'Facts and guesses are labelled, so a reconstruction can back a complaint, an attendance dispute or a report.'],
    ['LuBrain', 'A memory aid', 'Cue-rich timelines for reviewing a day, useful to families and people with memory concerns.'],
    ['LuShieldCheck', 'Privacy as a feature', 'Personal history stays encrypted on the device, with no account to breach.'],
  ];
  for (let i = 0; i < imp.length; i++) {
    const y = 2.32 + i * 1.1;
    await badge(s, R, y, 0.44, imp[i][0], K.sage, K.sageL);
    txt(s, imp[i][1], { x: R + 0.6, y: y - 0.01, w: RW - 0.6, h: 0.26, fontSize: 12.5, bold: true });
    txt(s, imp[i][2], { x: R + 0.6, y: y + 0.27, w: RW - 0.6, h: 0.75, fontSize: 10.5, color: K.ink2, lineSpacingMultiple: 1.0 });
  }
  s.addNotes('Benchmark numbers from docs/benchmark.md: 60 LifeSim days (presentation, class and trip days with injected problems), scored against a stay-point baseline (Li et al. 2008) and a calendar-trusting baseline. These are simulated days; real-phone validation is still to come.');
}

// 05c ── Demo flow ────────────────────────────────────────────────────────────
async function slideDemo() {
  const s = content('05 Impact & Demo Summary', '05  ·  Demo Flow', 'Two minutes, five screens: what to notice');
  const steps = [
    ['ask', 'Ask', 'Tap “My presentation last Thursday”. The question becomes a date and a topic.'],
    ['answer', 'Read the account', 'Each sentence ends in numbered citations. Tap one to see its record.'],
    ['conflict', 'Settle a conflict', 'Calendar and phone disagree on the room. Choose, and the timeline follows.'],
    ['days', 'See the day', 'Map and timeline: 8 events from 37 records and 76 location readings.'],
    ['privacy', 'Check privacy', '0 bytes left the phone. Encrypted with SQLCipher; delete all in one tap.'],
  ];
  const colW = CW / steps.length;
  const ph = 3.25, pw = ph * PHONE_RATIO;
  steps.forEach(([img, t, d], i) => {
    const cx = M + i * colW;
    s.addShape(pres.shapes.OVAL, { x: cx + 0.15, y: 1.98, w: 0.36, h: 0.36, fill: { color: K.sage }, line: { type: 'none' } });
    txt(s, String(i + 1), { x: cx + 0.15, y: 1.98, w: 0.36, h: 0.36, fontSize: 12, bold: true, color: K.white, align: 'center', valign: 'middle' });
    txt(s, t, { x: cx + 0.62, y: 1.98, w: colW - 0.7, h: 0.36, fontSize: 13, bold: true, valign: 'middle' });
    phone(s, img, cx + (colW - pw) / 2, 2.48, ph, t);
    txt(s, d, { x: cx + 0.15, y: 5.85, w: colW - 0.3, h: 0.85, fontSize: 10.5, color: K.ink2, lineSpacingMultiple: 1.05 });
    if (i < steps.length - 1) {
      const y = 2.48 + ph / 2;
      arrow(s, cx + colW - 0.22, y, cx + colW + 0.22, y, { color: K.sage, w: 1.75 });
    }
  });
  s.addNotes('Demo script: open the app with the synthetic demo day loaded, ask the presentation question, open citations, settle the wrong-room conflict, show the Days map and timeline, finish on the Privacy tab. Point out the three card styles and the 0-bytes counter.');
}

// Checklist ───────────────────────────────────────────────────────────────────
async function slideChecklist() {
  pres.addSection({ title: 'App Development Checklist' });
  const s = content('App Development Checklist', 'App Development Checklist', 'One codebase for Android and iOS, with no server to run');
  const items = [
    ['LuSmartphone', 'Platform', 'Cross-platform: Android (APK, Android 7.0+) and iOS (development build)'],
    ['LuCode', 'Framework', 'React Native 0.86 with Expo SDK 57, Expo Router, TypeScript, NativeWind'],
    ['LuServerOff', 'Backend & APIs', 'No backend by design. In-process TypeScript engine; native modules via the Expo Modules API; no cloud APIs'],
    ['LuDatabase', 'Database', 'SQLite (expo-sqlite) encrypted with SQLCipher; WAL mode; versioned migrations'],
    ['LuKeyRound', 'Authentication', 'No accounts: data is bound to the device. A random 256-bit database key lives in the Keychain / Keystore'],
    ['LuRadar', 'Device capabilities', 'Location (incl. background), photos & media location, calendar, microphone, on-device OCR and speech, Apple Intelligence, haptics; Android usage & notification access'],
    ['LuNetwork', 'Architecture', 'pnpm monorepo: apps/mobile, packages/engine (pure TS), tools/lifesim, tools/bench. Offline-first, layered app'],
    ['LuPackage', 'Deployment / build', 'EAS Build: Android APK for arm64 and armv7, internal distribution. Native projects from expo prebuild; iOS built with Xcode'],
  ];
  const cw = (CW - 0.2) / 2, ch = 1.08;
  for (let i = 0; i < items.length; i++) {
    const x = M + (i % 2) * (cw + 0.2);
    const y = 1.95 + Math.floor(i / 2) * (ch + 0.14);
    card(s, x, y, cw, ch, { fill: K.surface });
    await badge(s, x + 0.2, y + 0.2, 0.48, items[i][0], K.sage, K.sageL);
    txt(s, items[i][1].toUpperCase(), { x: x + 0.85, y: y + 0.15, w: cw - 1.05, h: 0.22, fontSize: 9.5, bold: true, color: K.sage, charSpacing: 1.2 });
    txt(s, items[i][2], { x: x + 0.85, y: y + 0.4, w: cw - 1.05, h: 0.62, fontSize: 11.5, color: K.ink, lineSpacingMultiple: 1.0 });
  }
  s.addNotes('Checklist for the App Development track, as required by the submission format.');
}

build().catch((e) => {
  console.error(e);
  process.exit(1);
});
