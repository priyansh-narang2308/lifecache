import Storage from 'expo-sqlite/kv-store';
import type { SQLiteDatabase } from 'expo-sqlite';

export type Migration = { version: number; up: (db: SQLiteDatabase) => void };

/** Earlier builds kept answers and recent questions in the key-value store. */
const LEGACY_CORRECTIONS = 'lifecache.corrections.v1';
const LEGACY_RECENT = 'lifecache.recent.v1';

/**
 * Schema history. Never edit a shipped migration: add a new one.
 *
 * datasets      one per source of observations ("demo" today; the phone's own data later)
 * places        the named places a dataset's engine config uses
 * observations  every record, with the fields the engine reads
 * corrections   the user's answers to conflicts, keyed by conflictKey()
 * graphs        the last reconstruction of each dataset, reused while its inputs are unchanged
 * recent_questions
 */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    up: (db) => {
      db.execSync(`
        CREATE TABLE datasets (
          id TEXT PRIMARY KEY NOT NULL,
          label TEXT NOT NULL,
          synthetic INTEGER NOT NULL DEFAULT 0,
          utc_offset_minutes INTEGER NOT NULL,
          imported_at INTEGER NOT NULL
        );
        CREATE TABLE places (
          dataset TEXT NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
          id TEXT NOT NULL,
          name TEXT NOT NULL,
          lat REAL NOT NULL,
          lng REAL NOT NULL,
          radius_m REAL NOT NULL,
          aliases TEXT NOT NULL DEFAULT '[]',
          PRIMARY KEY (dataset, id)
        );
        CREATE TABLE observations (
          dataset TEXT NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
          id TEXT NOT NULL,
          source TEXT NOT NULL,
          at INTEGER NOT NULL,
          end_at INTEGER,
          clock TEXT NOT NULL,
          lat REAL,
          lng REAL,
          accuracy_m REAL,
          text TEXT,
          label TEXT NOT NULL,
          meta TEXT NOT NULL DEFAULT '{}',
          PRIMARY KEY (dataset, id)
        );
        CREATE INDEX observations_by_time ON observations (dataset, at);
        CREATE TABLE corrections (
          key TEXT PRIMARY KEY NOT NULL,
          verdict TEXT NOT NULL CHECK (verdict IN ('confirmed', 'corrected')),
          answered_at INTEGER NOT NULL
        );
        CREATE TABLE graphs (
          dataset TEXT PRIMARY KEY NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
          fingerprint TEXT NOT NULL,
          built_at INTEGER NOT NULL,
          reconstruct_ms REAL NOT NULL,
          graph TEXT NOT NULL
        );
        CREATE TABLE recent_questions (
          question_key TEXT PRIMARY KEY NOT NULL,
          asked_at INTEGER NOT NULL,
          item TEXT NOT NULL
        );
      `);

      // Bring over anything saved by builds before the database.
      const answers =
        readLegacy<Record<string, { verdict: string; at: number }>>(LEGACY_CORRECTIONS) ?? {};
      for (const [key, a] of Object.entries(answers)) {
        if (a.verdict === 'confirmed' || a.verdict === 'corrected') {
          db.runSync(
            'INSERT OR REPLACE INTO corrections (key, verdict, answered_at) VALUES (?, ?, ?)',
            key,
            a.verdict,
            a.at
          );
        }
      }
      for (const item of readLegacy<{ question: string; askedAt: number }[]>(LEGACY_RECENT) ?? []) {
        db.runSync(
          'INSERT OR REPLACE INTO recent_questions (question_key, asked_at, item) VALUES (?, ?, ?)',
          item.question.toLowerCase(),
          item.askedAt,
          JSON.stringify(item)
        );
      }
      Storage.removeItemSync(LEGACY_CORRECTIONS);
      Storage.removeItemSync(LEGACY_RECENT);
    },
  },
  {
    // Places became editable: bump a revision on every change so cached graphs are rebuilt.
    version: 2,
    up: (db) => {
      db.execSync('ALTER TABLE datasets ADD COLUMN places_revision INTEGER NOT NULL DEFAULT 0');
    },
  },
  {
    // The phone's own data: sources add records bit by bit instead of replacing a whole dataset.
    //   data_revision  goes up whenever records are added or removed, so cached graphs are rebuilt
    //   sources        per connected source: where indexing got to, and how much it found
    //   settings       small app-wide choices (which dataset the timeline shows)
    version: 3,
    up: (db) => {
      db.execSync(`
        ALTER TABLE datasets ADD COLUMN data_revision INTEGER NOT NULL DEFAULT 0;
        CREATE TABLE sources (
          dataset TEXT NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
          id TEXT NOT NULL,
          cursor INTEGER,
          records INTEGER NOT NULL DEFAULT 0,
          synced_at INTEGER,
          PRIMARY KEY (dataset, id)
        );
        CREATE TABLE settings (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
      `);
    },
  },
];

function readLegacy<T>(key: string): T | undefined {
  try {
    const raw = Storage.getItemSync(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}
