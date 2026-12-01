import type { Observation } from '@lifecache/engine';

export type Access = 'granted' | 'limited' | 'denied';

export type Progress = {
  /** Items looked at so far. */
  done: number;
  /** Items to look at, when the source can tell. */
  total?: number;
};

/**
 * One kind of data LifeCache can read on this phone.
 *
 * A "sync" source (the photo library, the calendar, location) needs access and is
 * read incrementally: indexing starts from the cursor the last run ended at and
 * hands over records in batches, each with the cursor to resume from after it.
 * Sources whose records change after the fact (calendar entries get edited or
 * deleted) pass `replaceFrom`: the batch replaces all of that source's records
 * at or after that time, so deleted entries disappear too.
 *
 * An "import" source (a Google Maps Timeline export) needs no access: its records
 * come from files the user picks.
 */
export type Adapter = {
  label: string;
  /** Reassurance shown when disconnecting: LifeCache only ever reads the source. */
  untouched: string;
  /** Clean up when disconnected: stop background recording, delete copied files. */
  disconnect?: () => Promise<void>;
  /** Why the source can't be used on this phone ("Android only"), when it can't. */
  unavailable?: () => { short: string; long: string } | undefined;
} & (
  | {
      kind: 'sync';
      /** Ask for access (shows the system prompt the first time). */
      requestAccess: () => Promise<Access>;
      /** Whether access is still granted, without prompting. */
      hasAccess: () => Promise<boolean>;
      index: (
        cursor: number | null,
        emit: (
          batch: Observation[],
          cursor: number | null,
          progress: Progress,
          replaceFrom?: number
        ) => void
      ) => Promise<void>;
      /** A short line on how the source is running, e.g. "Recording in the background". */
      status?: () => string | undefined;
      /** A screen that walks the user through granting access in Settings (no system prompt exists). */
      setup?: `/access/${'usage' | 'notifications'}`;
    }
  | {
      kind: 'import';
      importFile: FileImport;
      /** A screen in LifeCache that makes records of this kind (the voice recorder). */
      create?: { label: string; route: '/record' };
    }
);

/** Turns a picked file into records. Parsing runs on this phone. */
export type FileImport = {
  /** Menu label, e.g. "Import Google Maps Timeline". */
  label: string;
  /** How to get the file, shown before the picker opens. */
  howTo: string;
  /** Media types the picker offers. */
  types: string[];
  /** `ask` puts a question to the user (which sender is you?) and resolves to their choice. */
  parse: (file: PickedFile, ask: Ask) => Promise<{ observations: Observation[]; summary: string }>;
};

export type PickedFile = { uri: string; name: string; lastModified?: number; mimeType?: string };

/** Ask the user to pick one of some options; undefined when they cancel. */
export type Ask = (question: string, options: string[]) => Promise<string | undefined>;
