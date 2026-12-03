import type { Observation } from '@lifecache/engine';
import { File } from 'expo-file-system';
import { strFromU8, unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import type { Adapter, PickedFile } from './types';

/** How much of a text file is kept for search. */
const TEXT_CHARS = 2_000;
/** Files above this are kept by name and date only, never read into memory. */
const MAX_READ_BYTES = 50 * 1024 * 1024;
/** docProps/core.xml is a few KB; anything bigger is not a real Office file. */
const MAX_CORE_BYTES = 1024 * 1024;

type Facts = { title?: string; modified?: number; text?: string };

const time = (value: string | undefined) => {
  const t = value ? Date.parse(value) : NaN;
  return Number.isFinite(t) ? t : undefined;
};

/** A PDF's own title and dates, from its metadata. */
async function pdfFacts(bytes: Uint8Array): Promise<Facts> {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  return {
    title: pdf.getTitle()?.trim() || undefined,
    modified: (pdf.getModificationDate() ?? pdf.getCreationDate())?.getTime(),
  };
}

/** Word, PowerPoint and Excel files keep their title and dates in docProps/core.xml. */
function officeFacts(bytes: Uint8Array): Facts {
  const core = unzipSync(bytes, {
    filter: (f) => f.name === 'docProps/core.xml' && f.originalSize <= MAX_CORE_BYTES,
  })['docProps/core.xml'];
  if (!core) return {};
  const xml = strFromU8(core);
  const tag = (name: string) =>
    new RegExp(`<${name}[^>]*>([^<]*)</${name}>`).exec(xml)?.[1]?.trim();
  return {
    title: tag('dc:title') || undefined,
    modified: time(tag('dcterms:modified') ?? tag('dcterms:created')),
  };
}

/** A plain-text note: its first line is the title, and some of it is kept for search. */
function textFacts(text: string): Facts {
  const title = text
    .split('\n')
    .map((l) => l.replace(/^#+\s*/, '').trim())
    .find(Boolean);
  return { title: title?.slice(0, 120), text: text.slice(0, TEXT_CHARS) };
}

async function facts(picked: PickedFile): Promise<Facts> {
  const file = new File(picked.uri);
  const extension = picked.name.split('.').pop()?.toLowerCase() ?? '';
  if ((file.size ?? 0) > MAX_READ_BYTES) return {};
  try {
    if (extension === 'pdf') return await pdfFacts(await file.bytes());
    if (['docx', 'pptx', 'xlsx'].includes(extension)) return officeFacts(await file.bytes());
    if (['txt', 'md', 'markdown'].includes(extension)) return textFacts(await file.text());
  } catch {
    // An unreadable or protected file still counts: its name and date are enough.
  }
  return {};
}

/** PDFs, slides and notes you bring in: their titles, and when they were last worked on. */
export const documents: Adapter = {
  kind: 'import',
  label: 'Documents',
  untouched: 'The files themselves are not touched; LifeCache kept only their titles and dates.',
  importFile: {
    label: 'Import a document',
    howTo:
      'Pick a PDF, Word, PowerPoint, Excel or text file. LifeCache reads its title and when it was last changed, on this phone, and keeps only those.',
    types: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'text/markdown',
    ],
    async parse(picked) {
      const { title, modified, text } = await facts(picked);
      // The document's own "last modified" beats the file's, which copying can reset.
      const at = modified ?? picked.lastModified ?? Date.now();
      const name = picked.name.replace(/\.[^.]+$/, '');
      const observation: Observation = {
        id: `documents/${at}-${picked.name}`,
        source: 'document',
        time: { at, clock: 'file-mtime' },
        text: [title ?? name, text].filter(Boolean).join('\n'),
        label: picked.name,
        meta: { fileName: picked.name, title: title ?? name },
      };
      const when = new Date(at).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      return {
        observations: [observation],
        summary: `“${title ?? name}”, last changed ${when}.`,
      };
    },
  },
};
