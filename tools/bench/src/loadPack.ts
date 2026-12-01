import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { chatNameFromFile, parseWhatsAppChat, type EngineConfig, type KnownPlace, type Observation } from "@lifecache/engine";
import { PDFDocument } from "pdf-lib";
import piexif from "piexifjs";

/**
 * Load a LifeSim pack the way the app will read the same files on a phone:
 * EXIF from JPEGs, Android file-name stamps, an .ics calendar, a WhatsApp
 * chat export, PDF metadata and JSON logs. Observation ids are the pack's
 * evidence refs so results can be scored against the answer key.
 *
 * Two things come from outside the evidence, and are reported as assumptions:
 *  - the place gazetteer (the app would have the user's labelled places), and
 *  - "oracle perception": screenshot text and voice transcripts as perfect
 *    OCR / speech-to-text would read them, so this benchmark measures the
 *    reconstruction engine on its own.
 */

const ZONE_OFFSETS: Record<string, number> = { "Asia/Kolkata": 330, UTC: 0 };

/** Extra names people use for the LifeSim places. */
const ALIASES: Record<string, string[]> = {
  seminar_b: ["Seminar Hall B", "Hall B"],
  room_204: ["Room 204", "room two zero four", "204"],
  canteen: ["canteen"],
  library: ["library"],
  gate: ["campus", "main gate"],
  home: ["home"],
  metro: ["metro"],
  lab_3: ["Computer Lab 3", "Lab 3"],
  museum: ["museum", "Heritage Museum"],
  cafe: ["Riverside Cafe"],
  fort: ["Old Fort", "fort"],
};

export interface LoadedPack {
  dir: string;
  persona: string;
  config: EngineConfig;
  observations: Observation[];
}

const local = (offset: number, y: number, mo: number, d: number, h: number, mi: number, s = 0) =>
  Date.UTC(y, mo - 1, d, h, mi, s) - offset * 60_000;

/** "20261126_102107" or "20261126-102107" anywhere in a file name. */
function stampFromName(name: string, offset: number): number | undefined {
  const m = /(\d{4})(\d{2})(\d{2})[_-](\d{2})(\d{2})(\d{2})/.exec(name);
  return m ? local(offset, +m[1]!, +m[2]!, +m[3]!, +m[4]!, +m[5]!, +m[6]!) : undefined;
}

function rationalToDeg(dms: [number, number][]): number {
  const [d, m, s] = dms.map(([n, den]) => n / den);
  return (d ?? 0) + (m ?? 0) / 60 + (s ?? 0) / 3600;
}

export async function loadPack(dir: string): Promise<LoadedPack> {
  const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8"));
  const truth = JSON.parse(await readFile(join(dir, "truth", "truth.json"), "utf8"));
  const offset = ZONE_OFFSETS[manifest.timezone] ?? 0;
  const persona: string = manifest.persona;
  const ev = join(dir, "evidence");
  const observations: Observation[] = [];

  const places: KnownPlace[] = truth.places.map((p: KnownPlace) => ({
    id: p.id,
    name: p.name,
    lat: p.lat,
    lng: p.lng,
    radiusM: p.radiusM,
    aliases: ALIASES[p.id] ?? [],
  }));
  const transcripts: Record<string, string> = truth.transcripts ?? {};
  const screenshotText: Record<string, string> = truth.screenshotText ?? {};

  // Messages first: received photos are identified through chat attachments.
  const attachmentSender = new Map<string, string>();
  for (const file of await readdir(join(ev, "messages"))) {
    const chat = parseWhatsAppChat(await readFile(join(ev, "messages", file), "utf8"), {
      chat: chatNameFromFile(file),
      you: persona,
      utcOffsetMinutes: offset,
      idPrefix: `evidence/messages/${file}`,
    });
    for (const o of chat.observations) {
      if (typeof o.meta.attachment === "string") attachmentSender.set(o.meta.attachment, String(o.meta.sender));
      observations.push(o);
    }
  }

  for (const file of await readdir(join(ev, "photos"))) {
    const path = join(ev, "photos", file);
    const bytes = (await readFile(path)).toString("binary");
    let exif: ReturnType<typeof piexif.load> | undefined;
    try {
      exif = piexif.load(bytes);
    } catch {
      exif = undefined;
    }
    const original = exif?.Exif?.[piexif.ExifIFD.DateTimeOriginal!] as string | undefined;
    const gps = exif?.GPS ?? {};
    const lat = gps[piexif.GPSIFD.GPSLatitude!] as [number, number][] | undefined;
    const lng = gps[piexif.GPSIFD.GPSLongitude!] as [number, number][] | undefined;
    const isWhatsApp = /^IMG-\d{8}-WA\d+/.test(file);
    let at: number;
    let clock: Observation["time"]["clock"];
    if (original) {
      const [date, time] = original.split(" ");
      const [y, mo, d] = date!.split(":").map(Number);
      const [h, mi, s] = time!.split(":").map(Number);
      at = local(offset, y!, mo!, d!, h!, mi!, s!);
      clock = "exif";
    } else {
      at = (await stat(path)).mtimeMs;
      clock = isWhatsApp ? "received" : "file-mtime";
    }
    observations.push({
      id: `evidence/photos/${file}`,
      source: "photo",
      time: { at, clock },
      geo:
        lat && lng
          ? {
              lat: rationalToDeg(lat) * (gps[piexif.GPSIFD.GPSLatitudeRef!] === "S" ? -1 : 1),
              lng: rationalToDeg(lng) * (gps[piexif.GPSIFD.GPSLongitudeRef!] === "W" ? -1 : 1),
            }
          : undefined,
      label: `Photo ${file}`,
      meta: { fileName: file, sender: attachmentSender.get(file) },
    });
  }

  for (const file of await readdir(join(ev, "screenshots"))) {
    const at = stampFromName(file, offset) ?? (await stat(join(ev, "screenshots", file))).mtimeMs;
    observations.push({
      id: `evidence/screenshots/${file}`,
      source: "screenshot",
      time: { at, clock: "system-event" },
      text: screenshotText[file],
      label: `Screenshot ${file}`,
      meta: { fileName: file },
    });
  }

  for (const file of await readdir(join(ev, "voice"))) {
    const at = stampFromName(file, offset);
    if (at === undefined) continue;
    observations.push({
      id: `evidence/voice/${file}`,
      source: "voice",
      time: { at, clock: "system-event" },
      text: transcripts[file],
      label: `Voice note ${file}`,
      meta: { fileName: file },
    });
  }

  const ics = await readFile(join(ev, "calendar", "calendar.ics"), "utf8");
  for (const block of ics.split("BEGIN:VEVENT").slice(1)) {
    const field = (name: string) =>
      new RegExp(`^${name}:(.*)$`, "m").exec(block)?.[1]?.trim().replace(/\\([,;\\])/g, "$1").replace(/\\n/g, "\n");
    const utc = (v?: string) => {
      const m = v && /(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/.exec(v);
      return m ? Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!) : NaN;
    };
    const uid = field("UID")!;
    observations.push({
      id: `evidence/calendar/calendar.ics#${uid}`,
      source: "calendar",
      time: { at: utc(field("DTSTART")), end: utc(field("DTEND")), clock: "planned" },
      text: field("SUMMARY"),
      label: `Calendar: ${field("SUMMARY")}`,
      meta: { location: field("LOCATION"), uid },
    });
  }

  for (const file of await readdir(join(ev, "documents"))) {
    const pdf = await PDFDocument.load(await readFile(join(ev, "documents", file)), { updateMetadata: false });
    const modified = pdf.getModificationDate() ?? (await stat(join(ev, "documents", file))).mtime;
    observations.push({
      id: `evidence/documents/${file}`,
      source: "document",
      time: { at: modified.getTime(), clock: "file-mtime" },
      text: pdf.getTitle(),
      label: file,
      meta: { fileName: file, title: pdf.getTitle() },
    });
  }

  const locationLog = JSON.parse(await readFile(join(ev, "location", "location-log.json"), "utf8"));
  for (const fix of locationLog.fixes) {
    observations.push({
      id: `evidence/location/location-log.json#${fix.id}`,
      source: "location",
      time: { at: Date.parse(fix.time), clock: "system-event" },
      geo: { lat: fix.lat, lng: fix.lng, accuracyM: fix.accuracyM },
      label: "Location reading",
      meta: {},
    });
  }

  const usage = JSON.parse(await readFile(join(ev, "usage", "usage-events.json"), "utf8"));
  const open = new Map<string, { at: number; app: string; pkg: string }>();
  for (const e of usage.events) {
    if (e.eventType === "ACTIVITY_RESUMED") open.set(e.sessionId, { at: Date.parse(e.time), app: e.appLabel, pkg: e.packageName });
    else {
      const start = open.get(e.sessionId);
      if (!start) continue;
      observations.push({
        id: `evidence/usage/usage-events.json#${e.sessionId}`,
        source: "usage",
        time: { at: start.at, end: Date.parse(e.time), clock: "system-event" },
        label: `${start.app} in use`,
        meta: { app: start.app, packageName: start.pkg },
      });
    }
  }

  return { dir, persona, config: { utcOffsetMinutes: offset, places }, observations };
}
