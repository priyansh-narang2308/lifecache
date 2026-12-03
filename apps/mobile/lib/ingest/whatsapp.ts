import { chatNameFromFile, parseWhatsAppChat, type Observation } from '@lifecache/engine';
import { File } from 'expo-file-system';
import { strFromU8, unzipSync } from 'fflate';
import type { Adapter } from './types';

/** An import keeps this much history; older messages would slow every rebuild for little gain. */
const IMPORT_DAYS = 90;
const DAY = 86_400_000;
/** Larger files are refused: a real chat export is a few MB, and everything is read into memory. */
const MAX_FILE_BYTES = 200 * 1024 * 1024;
const MAX_CHAT_BYTES = 50 * 1024 * 1024;

/** The chat text: the file itself, or the .txt inside a zipped export (with or without media). */
async function chatText(file: File, name: string): Promise<string> {
  if ((file.size ?? 0) > MAX_FILE_BYTES) throw new Error(`${name} is too large to import.`);
  if (!/\.zip$/i.test(name)) {
    if ((file.size ?? 0) > MAX_CHAT_BYTES) throw new Error(`${name} is too large to import.`);
    return file.text();
  }
  let tooBig = false;
  const entries = unzipSync(await file.bytes(), {
    filter: (f) => {
      if (!/\.txt$/i.test(f.name)) return false;
      if (f.originalSize <= MAX_CHAT_BYTES) return true;
      tooBig = true;
      return false;
    },
  });
  if (tooBig && !Object.keys(entries).length)
    throw new Error(`The chat in ${name} is too large to import.`);
  const text = Object.values(entries)[0];
  if (!text) throw new Error(`${name} has no chat in it. Export the chat again from WhatsApp.`);
  return strFromU8(text);
}

/**
 * Ids from what a message is (its time and sender), not its line number, so importing
 * a newer export of the same chat replaces messages instead of duplicating them.
 */
function stableIds(observations: Observation[], chat: string): Observation[] {
  const slug =
    chat
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'chat';
  const seen = new Map<string, number>();
  return observations.map((o) => {
    const key = `${o.time.at}-${String(o.meta.sender)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return { ...o, id: `whatsapp/${slug}/${key}-${n}` };
  });
}

/** WhatsApp chats you export and bring in: who said what, and when. */
export const whatsapp: Adapter = {
  kind: 'import',
  label: 'WhatsApp chats',
  untouched: 'Your chats in WhatsApp are not touched.',
  importFile: {
    label: 'Import a WhatsApp chat',
    howTo:
      'In WhatsApp, open the chat, tap its name → Export chat (Without media is enough) and save the file. Then pick it here: the last 90 days are read, on this phone.',
    types: ['text/plain', 'application/zip', 'public.zip-archive', 'public.plain-text'],
    async parse(picked, ask) {
      const text = await chatText(new File(picked.uri), picked.name);
      const chat = chatNameFromFile(picked.name);
      const options = {
        chat,
        utcOffsetMinutes: -new Date().getTimezoneOffset(),
        since: Date.now() - IMPORT_DAYS * DAY,
        idPrefix: 'messages',
      };
      const first = parseWhatsAppChat(text, options);
      if (!first.format) throw new Error(`${picked.name} isn't a WhatsApp chat export.`);

      // Which messages are yours: in a chat with one other person, whoever isn't them;
      // otherwise ask.
      const others = first.senders.filter((s) => s.toLowerCase() !== chat.toLowerCase());
      const you =
        first.senders.length === 2 && others.length === 1
          ? others[0]
          : await ask('Which of these is you?', first.senders.slice(0, 8));
      const { observations } = parseWhatsAppChat(text, { ...options, you });
      const days = new Set(observations.map((o) => new Date(o.time.at).toDateString())).size;
      return {
        observations: stableIds(observations, chat),
        summary: observations.length
          ? `${observations.length.toLocaleString()} messages over ${days} ${days === 1 ? 'day' : 'days'} from ${chat}.`
          : `${chat} has no messages from the last 90 days.`,
      };
    },
  },
};
