import { mkdir, rm, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type {
  CalendarEvidence,
  DayPack,
  DocumentEvidence,
  Evidence,
  LocationFix,
  MessageEvidence,
  PhotoEvidence,
  ScreenshotEvidence,
  UsageEvidence,
  VoiceEvidence,
} from "./model.js";
import { clock, isoLocal, SECOND, type Millis } from "./time.js";
import { synthesizeVoiceNote } from "./writers/audio.js";
import { toIcs, toPdf, toWhatsAppExport } from "./writers/formats.js";
import { renderPhoto, renderScreenshot } from "./writers/images.js";

export const GENERATOR = "lifesim 0.1.0";

export interface WriteOptions {
  /** Synthesize voice notes with text-to-speech (macOS only). */
  audio: boolean;
}

export interface WriteResult {
  files: number;
  audioSkipped: boolean;
}

const only = <S extends Evidence["source"]>(evidence: Evidence[], source: S) =>
  evidence.filter((e): e is Extract<Evidence, { source: S }> => e.source === source);

async function put(path: string, data: string | Uint8Array, mtime: Millis): Promise<void> {
  await writeFile(path, data);
  const when = new Date(mtime);
  await utimes(path, when, when);
}

/**
 * Write a pack to disk:
 *   evidence/  realistic files the app ingests (never contains ground truth)
 *   truth/     ground truth for the benchmark, kept separate
 */
export async function writePack(pack: DayPack, outDir: string, options: WriteOptions): Promise<WriteResult> {
  const z = pack.zone;
  const ev = join(outDir, "evidence");
  const dirs = ["photos", "screenshots", "voice", "calendar", "messages", "documents", "location", "usage"];
  await rm(outDir, { recursive: true, force: true });
  await Promise.all([...dirs.map((d) => mkdir(join(ev, d), { recursive: true })), mkdir(join(outDir, "truth"), { recursive: true })]);

  const dayEnd = Math.max(...pack.truth.map((e) => e.end));
  const links: { evidenceId: string; source: string; ref: string; truthEventId: string | null }[] = [];
  const link = (e: Evidence, ref: string) => links.push({ evidenceId: e.id, source: e.source, ref, truthEventId: e.truthEventId ?? null });
  let files = 0;
  let audioSkipped = false;

  for (const photo of only(pack.evidence, "photo") as PhotoEvidence[]) {
    await put(join(ev, "photos", photo.fileName), await renderPhoto(photo, z), photo.recordedAt);
    link(photo, `evidence/photos/${photo.fileName}`);
    files++;
  }

  for (const shot of only(pack.evidence, "screenshot") as ScreenshotEvidence[]) {
    await put(join(ev, "screenshots", shot.fileName), await renderScreenshot(shot, z), shot.t);
    link(shot, `evidence/screenshots/${shot.fileName}`);
    files++;
  }

  const transcripts: Record<string, string> = {};
  for (const note of only(pack.evidence, "voice") as VoiceEvidence[]) {
    const path = join(ev, "voice", note.fileName);
    transcripts[note.fileName] = note.transcript;
    link(note, `evidence/voice/${note.fileName}`);
    const seconds = options.audio ? await synthesizeVoiceNote(note.transcript, path) : null;
    if (seconds === null) {
      audioSkipped = true;
      continue;
    }
    // A recording's file time is when it finished.
    const when = new Date(note.t + Math.ceil(seconds) * SECOND);
    await utimes(path, when, when);
    files++;
  }

  const calendar = only(pack.evidence, "calendar") as CalendarEvidence[];
  await put(join(ev, "calendar", "calendar.ics"), toIcs(calendar), dayEnd);
  calendar.forEach((c) => link(c, `evidence/calendar/calendar.ics#${c.uid}`));
  files++;

  const messages = only(pack.evidence, "message") as MessageEvidence[];
  const chats = [...new Set(messages.map((m) => m.chat))];
  for (const chat of chats) {
    const name = `WhatsApp Chat with ${chat}.txt`;
    const inChat = messages.filter((m) => m.chat === chat);
    await put(join(ev, "messages", name), toWhatsAppExport(inChat, z), dayEnd);
    // Keyed by position in the export: exports only keep minutes, so a timestamp can't identify a message.
    [...inChat].sort((a, b) => a.t - b.t).forEach((m, i) => link(m, `evidence/messages/${name}#${i}`));
    files++;
  }

  for (const doc of only(pack.evidence, "document") as DocumentEvidence[]) {
    await put(join(ev, "documents", doc.fileName), await toPdf(doc), doc.modifiedAt);
    link(doc, `evidence/documents/${doc.fileName}`);
    files++;
  }

  const fixes = only(pack.evidence, "location") as LocationFix[];
  const locationLog = {
    format: "lifecache-location-log",
    version: 1,
    timezone: z.name,
    fixes: fixes.map((f) => ({ id: f.id, time: isoLocal(f.t, z), lat: f.lat, lng: f.lng, accuracyM: f.accuracyM })),
  };
  await put(join(ev, "location", "location-log.json"), JSON.stringify(locationLog, null, 2), dayEnd);
  fixes.forEach((f) => link(f, `evidence/location/location-log.json#${f.id}`));
  files++;

  // Same shape as Android's UsageEvents: a RESUMED/PAUSED pair per foreground session.
  const sessions = only(pack.evidence, "usage") as UsageEvidence[];
  const usageLog = {
    format: "lifecache-usage-events",
    version: 1,
    timezone: z.name,
    events: sessions
      .flatMap((u) => [
        { sessionId: u.id, packageName: u.packageName, appLabel: u.appLabel, eventType: "ACTIVITY_RESUMED", time: isoLocal(u.start, z), t: u.start },
        { sessionId: u.id, packageName: u.packageName, appLabel: u.appLabel, eventType: "ACTIVITY_PAUSED", time: isoLocal(u.end, z), t: u.end },
      ])
      .sort((a, b) => a.t - b.t)
      .map(({ t: _t, ...rest }) => rest),
  };
  await put(join(ev, "usage", "usage-events.json"), JSON.stringify(usageLog, null, 2), dayEnd);
  sessions.forEach((u) => link(u, `evidence/usage/usage-events.json#${u.id}`));
  files++;

  const counts = Object.fromEntries(
    ["photo", "screenshot", "voice", "calendar", "message", "document", "location", "usage"].map((s) => [
      s,
      pack.evidence.filter((e) => e.source === s).length,
    ]),
  );

  const truth = {
    scenario: pack.scenario,
    seed: pack.seed,
    date: pack.date,
    timezone: z.name,
    persona: pack.persona,
    places: pack.places,
    events: pack.truth.map((e) => ({ ...e, startLocal: isoLocal(e.start, z), endLocal: isoLocal(e.end, z) })),
    anomalies: pack.anomalies.map((a) => ({
      ...a,
      window: a.window && { startLocal: isoLocal(a.window.start, z), endLocal: isoLocal(a.window.end, z), ...a.window },
    })),
    // "Oracle perception": exactly what perfect OCR / speech-to-text would read.
    // Lets the benchmark measure reconstruction separately from perception quality.
    transcripts,
    screenshotText: Object.fromEntries(
      (only(pack.evidence, "screenshot") as ScreenshotEvidence[]).map((s) => [s.fileName, [s.header, ...s.lines].join("\n")]),
    ),
    photoCaptureTimes: Object.fromEntries(
      (only(pack.evidence, "photo") as PhotoEvidence[]).map((p) => [p.fileName, isoLocal(p.capturedAt, z)]),
    ),
    evidenceLinks: links,
  };
  await writeFile(join(outDir, "truth", "truth.json"), JSON.stringify(truth, null, 2));

  const manifest = {
    format: "lifecache-pack",
    version: 1,
    synthetic: true,
    generator: GENERATOR,
    scenario: pack.scenario,
    seed: pack.seed,
    date: pack.date,
    timezone: z.name,
    persona: pack.persona.name,
    evidenceDir: "evidence",
    truthFile: "truth/truth.json",
    counts,
    anomalies: pack.anomalies.map((a) => a.kind),
    notice: "SYNTHETIC DATA generated by LifeSim. Not a real person's data. Ingest evidence/ only; truth/ is for scoring.",
  };
  await writeFile(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
  await writeFile(join(outDir, "README.md"), readme(pack, counts));

  return { files, audioSkipped };
}

function readme(pack: DayPack, counts: Record<string, number>): string {
  const z = pack.zone;
  const rows = pack.truth
    .map((e) => `| ${clock(e.start, z)}${e.instant ? "" : `–${clock(e.end, z)}`} | ${e.title} |`)
    .join("\n");
  const anomalies = pack.anomalies.map((a) => `- **${a.kind}**: ${a.description}`).join("\n");
  return `# LifeSim pack — ${pack.scenario} (seed ${pack.seed})

**Synthetic data.** Generated by ${GENERATOR}; not a real person's data.

- Date: ${pack.date} (${z.name})
- Persona: ${pack.persona.name}, ${pack.persona.course}
- Evidence: ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ")}

The app should ingest \`evidence/\` only. \`truth/truth.json\` is the answer key for scoring.

## What really happened (ground truth)

| Time | Event |
|---|---|
${rows}

## Problems hidden in the evidence

${anomalies}
`;
}
