import type { Millis, Observation } from "../types";

/**
 * WhatsApp "Export chat" text → message observations.
 *
 * Handles both platforms and the usual locale variations:
 *   Android  "26/11/26, 9:42 am - Arjun: Leaving home now"
 *   iPhone   "[26/11/26, 9:42:15 AM] Arjun: Leaving home now"
 * 12- or 24-hour clocks, 2- or 4-digit years, day-first or month-first dates
 * (worked out from the file itself), invisible direction marks and narrow
 * spaces, multi-line messages, and attachments in either platform's style.
 * Lines without a sender ("Messages are end-to-end encrypted") are skipped.
 */

export interface ChatImport {
  observations: Observation[];
  /** Everyone who wrote in the chat, most messages first (to ask which one is you). */
  senders: string[];
  format?: "android" | "ios";
  /** Messages before `since` that were left out. */
  skipped: number;
}

export interface ChatOptions {
  /** The chat's name: the other person, or the group ("WhatsApp Chat with CSE Project Team"). */
  chat: string;
  /** Your name as it appears in the chat, to mark your own messages. */
  you?: string;
  /** Minutes the phone's clock was ahead of UTC when the chat was exported (IST = 330). */
  utcOffsetMinutes: number;
  /** Leave out older messages. */
  since?: Millis;
  /** Record ids are `<idPrefix>#<n>`. */
  idPrefix: string;
  /** When every date could be either way (all parts ≤ 12): day first? Default true. */
  dayFirst?: boolean;
}

// Invisible characters WhatsApp scatters through exports.
const INVISIBLE = /[‎‏‪-‮⁦-⁩﻿]/g;

const LINE =
  /^\[?(\d{1,4})[./-](\d{1,2})[./-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([ap]\.?\s?m\.?)?\]?\s*(?:-\s+)?(.*)$/i;

/** Android: "IMG-20261126-WA0007.jpg (file attached)". iPhone: "<attached: 00000012-PHOTO-2026-11-26-10-21-07.jpg>". */
const ATTACHED = /^(?:(.+?) \(file attached\)|<attached: (.+?)>)$/;
/** Media left out of a text-only export. */
const OMITTED = /^(?:<Media omitted>|(?:image|video|audio|sticker|GIF|document) omitted)$/i;

type Raw = {
  a: number;
  b: number;
  c: number;
  hour: number;
  minute: number;
  second: number;
  meridiem?: string;
  rest: string;
  ios: boolean;
  /** iPhone marks system notices ("Group: ‎Messages are end-to-end encrypted") and media with a hidden mark after the colon. */
  marked: boolean;
};

/** Which date part is the day, month and year, judged from every date in the file. */
function dateOrder(rows: Raw[], dayFirst: boolean): (r: Raw) => { y: number; m: number; d: number } {
  const year = (n: number) => (n < 100 ? 2000 + n : n);
  if (rows.some((r) => r.a > 31)) return (r) => ({ y: year(r.a), m: r.b, d: r.c }); // 2026-11-26
  const df = rows.some((r) => r.a > 12) ? true : rows.some((r) => r.b > 12) ? false : dayFirst;
  return df ? (r) => ({ y: year(r.c), m: r.b, d: r.a }) : (r) => ({ y: year(r.c), m: r.a, d: r.b });
}

export function parseWhatsAppChat(text: string, options: ChatOptions): ChatImport {
  // 1. Split into message starts and their continuation lines.
  const rows: (Raw & { more: string[] })[] = [];
  for (const rawLine of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = rawLine.replace(INVISIBLE, "").replace(/[  ]/g, " ");
    const m = LINE.exec(line);
    if (m) {
      rows.push({
        a: Number(m[1]),
        b: Number(m[2]),
        c: Number(m[3]),
        hour: Number(m[4]),
        minute: Number(m[5]),
        second: Number(m[6] ?? 0),
        meridiem: m[7]?.replace(/[.\s]/g, "").toLowerCase(),
        rest: m[8]!,
        ios: line.startsWith("["),
        marked: /:\s\u200e/.test(rawLine),
        more: [],
      });
    } else if (rows.length && line.trim()) {
      rows[rows.length - 1]!.more.push(line);
    }
  }

  // 2. Dates, times and senders.
  const order = dateOrder(rows, options.dayFirst ?? true);
  const since = options.since ?? -Infinity;
  const counts = new Map<string, number>();
  const observations: Observation[] = [];
  let skipped = 0;
  let index = 0;
  for (const row of rows) {
    const colon = row.rest.indexOf(": ");
    if (colon < 0) continue; // a system line: no sender
    const sender = row.rest.slice(0, colon).trim();
    const body = [row.rest.slice(colon + 2), ...row.more].join("\n").trim();
    const attached = ATTACHED.exec(body);
    const omitted = OMITTED.test(body);
    if (row.marked && !attached && !omitted) continue; // an iPhone system notice under the group's name
    let hour = row.hour % (row.meridiem ? 12 : 24);
    if (row.meridiem === "pm") hour += 12;
    const { y, m, d } = order(row);
    const at = Date.UTC(y, m - 1, d, hour, row.minute, row.second) - options.utcOffsetMinutes * 60_000;
    const id = `${options.idPrefix}#${index++}`;
    counts.set(sender, (counts.get(sender) ?? 0) + 1);
    if (at < since) {
      skipped++;
      continue;
    }
    observations.push({
      id,
      source: "message",
      time: { at, clock: "message-sent" },
      ...(attached || omitted ? {} : { text: body }),
      label: `Message from ${sender}`,
      meta: {
        chat: options.chat,
        sender,
        outgoing: options.you !== undefined && sender === options.you,
        attachment: attached ? (attached[1] ?? attached[2]) : omitted ? "a file (not in the export)" : undefined,
      },
    });
  }

  return {
    observations,
    senders: [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name),
    format: rows.length ? (rows.some((r) => r.ios) ? "ios" : "android") : undefined,
    skipped,
  };
}

/** "WhatsApp Chat with CSE Project Team.txt" → "CSE Project Team"; "WhatsApp Chat - Mum.zip" → "Mum". */
export function chatNameFromFile(fileName: string): string {
  return fileName
    .replace(/\.(txt|zip)$/i, "")
    .replace(/^WhatsApp Chat (?:with|-)\s*/i, "")
    .replace(/^_chat$/i, "Chat")
    .trim();
}
