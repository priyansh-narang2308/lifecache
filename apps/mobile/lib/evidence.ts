import { distanceM, type ClockKind, type KnownPlace, type Observation } from '@lifecache/engine';

const pad = (n: number) => String(n).padStart(2, '0');

/** "10:33:29" in the user's local time; evidence screens show seconds. */
export function clockSeconds(t: number, utcOffsetMinutes: number): string {
  const d = new Date(t + utcOffsetMinutes * 60_000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/** How a timestamp is known, in plain words, and how far to trust it. */
export const CLOCK_EXPLAINED: Record<ClockKind, string> = {
  exif: 'Camera clock at the moment of capture',
  'system-event': 'Recorded by the phone when it happened',
  'message-sent': 'Message timestamp',
  'file-mtime': "The file's last-modified time (weaker evidence)",
  received: 'Arrival time on WhatsApp; when it was really taken is unknown',
  planned: 'A plan in your calendar, not proof it happened',
};

/** "Seminar Hall B, Admin Block · 18 m away", or coordinates when no known place is near. */
export function describePlace(
  geo: { lat: number; lng: number; accuracyM?: number },
  places: KnownPlace[]
): string {
  const nearest = places.map((p) => ({ p, d: distanceM(geo, p) })).sort((a, b) => a.d - b.d)[0];
  if (nearest && nearest.d <= Math.max(150, nearest.p.radiusM * 3)) {
    return `${nearest.p.name} · ${Math.round(nearest.d)} m away`;
  }
  return `${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)}`;
}

/** The chat messages around one message, for context (two before, two after). */
export function messageContext(
  message: Observation,
  all: Observation[],
  around = 2
): Observation[] {
  const chat = all
    .filter((o) => o.source === 'message' && o.meta.chat === message.meta.chat)
    .sort((a, b) => a.time.at - b.time.at);
  const i = chat.findIndex((o) => o.id === message.id);
  return chat.slice(Math.max(0, i - around), i + around + 1);
}

const firstLine = (text: string | undefined, max = 70) => {
  const line = (text ?? '').split('\n')[0]!.trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
};

/** One-line description of a record for evidence lists, e.g. `Rohan: "Yes Hall B, come fast"`. */
export function recordText(o: Observation): string {
  switch (o.source) {
    case 'message':
      if (!o.text && o.meta.attachment)
        return `${o.meta.outgoing ? 'You' : o.meta.sender} sent ${o.meta.attachment}`;
      return `${o.meta.outgoing ? 'You' : o.meta.sender}: "${firstLine(o.text)}"`;
    case 'voice':
      return `Your voice note: "${firstLine(o.text, 60)}"`;
    case 'calendar':
      return `Calendar: ${o.text}${o.meta.location ? ` · ${o.meta.location}` : ''}`;
    case 'photo':
      return o.time.clock === 'received'
        ? `Photo from ${o.meta.sender ?? 'a chat'}`
        : 'Photo taken on this phone';
    case 'screenshot':
      return `Screenshot: "${firstLine(o.text, 50)}"`;
    case 'document':
      return String(o.meta.title ?? o.meta.fileName ?? 'Document');
    case 'usage':
      return `Opened ${o.meta.app ?? 'an app'}`;
    case 'notification':
      return `${o.meta.app ?? 'An app'}: ${o.meta.title ? `"${firstLine(String(o.meta.title), 50)}"` : 'a notification'}`;
    case 'location':
      return `Location reading${o.geo?.accuracyM ? ` · ±${o.geo.accuracyM} m` : ''}`;
  }
}
