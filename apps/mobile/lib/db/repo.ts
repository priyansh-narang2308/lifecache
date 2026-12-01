import type {
  Correction,
  EngineConfig,
  ExperienceGraph,
  KnownPlace,
  Observation,
  Source,
} from '@lifecache/engine';
import { database } from './database';

export type Dataset = {
  id: string;
  label: string;
  synthetic: boolean;
  utcOffsetMinutes: number;
  importedAt: number;
  /** Goes up whenever the dataset's places change. */
  placesRevision: number;
  /** Goes up whenever records are added to or removed from the dataset. */
  dataRevision: number;
};

type DatasetRow = {
  id: string;
  label: string;
  synthetic: number;
  utc_offset_minutes: number;
  imported_at: number;
  places_revision: number;
  data_revision: number;
};

/** Where indexing of one connected source got to. */
export type SourceState = {
  /** Source-defined resume point, e.g. the newest photo's creation time. */
  cursor: number | null;
  /** Records this source has added. */
  records: number;
  syncedAt: number | null;
};

type ObservationRow = {
  id: string;
  source: Source;
  at: number;
  end_at: number | null;
  clock: Observation['time']['clock'];
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  text: string | null;
  label: string;
  meta: string;
};

// ---------- Datasets ----------

/** Replace a dataset's places and observations in one transaction. */
export function importDataset(
  dataset: Omit<Dataset, 'importedAt' | 'placesRevision' | 'dataRevision'>,
  config: EngineConfig,
  observations: Observation[]
): Dataset {
  const db = database();
  const importedAt = Date.now();
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM datasets WHERE id = ?', dataset.id);
    db.runSync(
      'INSERT INTO datasets (id, label, synthetic, utc_offset_minutes, imported_at) VALUES (?, ?, ?, ?, ?)',
      dataset.id,
      dataset.label,
      dataset.synthetic ? 1 : 0,
      config.utcOffsetMinutes,
      importedAt
    );
    const place = db.prepareSync(
      'INSERT INTO places (dataset, id, name, lat, lng, radius_m, aliases) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const record = db.prepareSync(INSERT_OBSERVATION);
    try {
      for (const p of config.places)
        place.executeSync(
          dataset.id,
          p.id,
          p.name,
          p.lat,
          p.lng,
          p.radiusM,
          JSON.stringify(p.aliases ?? [])
        );
      for (const o of observations) record.executeSync(...observationValues(dataset.id, o));
    } finally {
      place.finalizeSync();
      record.finalizeSync();
    }
  });
  return { ...dataset, importedAt, placesRevision: 0, dataRevision: 0 };
}

const INSERT_OBSERVATION =
  'INSERT OR REPLACE INTO observations (dataset, id, source, at, end_at, clock, lat, lng, accuracy_m, text, label, meta) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';

const observationValues = (dataset: string, o: Observation) =>
  [
    dataset,
    o.id,
    o.source,
    o.time.at,
    o.time.end ?? null,
    o.time.clock,
    o.geo?.lat ?? null,
    o.geo?.lng ?? null,
    o.geo?.accuracyM ?? null,
    o.text ?? null,
    o.label,
    JSON.stringify(o.meta),
  ] as const;

/** The phone's own data: every connected source adds to this one dataset. */
export const PHONE = 'phone';

/** The phone's dataset, created empty on first use, in the phone's current time zone. */
export function ensurePhone(): Dataset {
  return ensureDataset({
    id: PHONE,
    label: 'Your phone',
    utcOffsetMinutes: -new Date().getTimezoneOffset(),
  });
}

/** Create an empty dataset if it doesn't exist yet (the phone's own data starts this way). */
export function ensureDataset(
  dataset: Pick<Dataset, 'id' | 'label' | 'utcOffsetMinutes'>
): Dataset {
  database().runSync(
    'INSERT OR IGNORE INTO datasets (id, label, synthetic, utc_offset_minutes, imported_at) VALUES (?, ?, 0, ?, ?)',
    dataset.id,
    dataset.label,
    dataset.utcOffsetMinutes,
    Date.now()
  );
  return getDataset(dataset.id)!;
}

/** Records from a connected source have ids starting with `<source>/`, e.g. `photos/ABC-123`. */
const ownedBy = (source: string) => [`${source}/`.length, `${source}/`] as const;

/**
 * Add or refresh one source's records and record where its indexing got to, in one
 * transaction: a crash midway never leaves records without the cursor that covers them.
 * Re-adding a record replaces it, so indexing the same photo twice is harmless.
 * With `replaceFrom`, the source's records at or after that time are deleted first.
 */
export function addRecords(
  dataset: string,
  source: string,
  observations: Observation[],
  cursor: number | null,
  replaceFrom?: number
): void {
  // A record the source doesn't own couldn't be counted or deleted with it.
  const [, prefix] = ownedBy(source);
  const stray = observations.find((o) => !o.id.startsWith(prefix));
  if (stray)
    throw new Error(`${source} can't add ${stray.id}: its records' ids start with "${prefix}"`);
  const db = database();
  db.withTransactionSync(() => {
    if (replaceFrom !== undefined)
      db.runSync(
        'DELETE FROM observations WHERE dataset = ? AND substr(id, 1, ?) = ? AND at >= ?',
        dataset,
        ...ownedBy(source),
        replaceFrom
      );
    const record = db.prepareSync(INSERT_OBSERVATION);
    try {
      for (const o of observations) record.executeSync(...observationValues(dataset, o));
    } finally {
      record.finalizeSync();
    }
    const records =
      db.getFirstSync<{ n: number }>(
        'SELECT count(*) AS n FROM observations WHERE dataset = ? AND substr(id, 1, ?) = ?',
        dataset,
        ...ownedBy(source)
      )?.n ?? 0;
    db.runSync(
      'INSERT OR REPLACE INTO sources (dataset, id, cursor, records, synced_at) VALUES (?, ?, ?, ?, ?)',
      dataset,
      source,
      cursor,
      records,
      Date.now()
    );
    if (observations.length || replaceFrom !== undefined)
      db.runSync('UPDATE datasets SET data_revision = data_revision + 1 WHERE id = ?', dataset);
  });
}

/** Disconnect a source: delete the records it added and where its indexing got to. */
export function removeSource(dataset: string, source: string): void {
  const db = database();
  db.withTransactionSync(() => {
    db.runSync(
      'DELETE FROM observations WHERE dataset = ? AND substr(id, 1, ?) = ?',
      dataset,
      ...ownedBy(source)
    );
    db.runSync('DELETE FROM sources WHERE dataset = ? AND id = ?', dataset, source);
    db.runSync('UPDATE datasets SET data_revision = data_revision + 1 WHERE id = ?', dataset);
  });
}

export function readSources(dataset: string): Record<string, SourceState> {
  const rows = database().getAllSync<{
    id: string;
    cursor: number | null;
    records: number;
    synced_at: number | null;
  }>('SELECT id, cursor, records, synced_at FROM sources WHERE dataset = ?', dataset);
  return Object.fromEntries(
    rows.map((r) => [r.id, { cursor: r.cursor, records: r.records, syncedAt: r.synced_at }])
  );
}

export function getDataset(id: string): Dataset | undefined {
  const row = database().getFirstSync<DatasetRow>('SELECT * FROM datasets WHERE id = ?', id);
  return row
    ? {
        id: row.id,
        label: row.label,
        synthetic: row.synthetic === 1,
        utcOffsetMinutes: row.utc_offset_minutes,
        importedAt: row.imported_at,
        placesRevision: row.places_revision,
        dataRevision: row.data_revision,
      }
    : undefined;
}

/** A dataset's engine input, read back exactly as it was imported. */
export function readDataset(dataset: Dataset): {
  config: EngineConfig;
  observations: Observation[];
} {
  const db = database();
  const places = db
    .getAllSync<{
      id: string;
      name: string;
      lat: number;
      lng: number;
      radius_m: number;
      aliases: string;
    }>(
      'SELECT id, name, lat, lng, radius_m, aliases FROM places WHERE dataset = ? ORDER BY rowid',
      dataset.id
    )
    .map((p): KnownPlace => {
      const aliases = JSON.parse(p.aliases) as string[];
      return {
        id: p.id,
        name: p.name,
        lat: p.lat,
        lng: p.lng,
        radiusM: p.radius_m,
        ...(aliases.length ? { aliases } : {}),
      };
    });
  const observations = db
    .getAllSync<ObservationRow>(
      'SELECT * FROM observations WHERE dataset = ? ORDER BY at, id',
      dataset.id
    )
    .map((r): Observation => ({
      id: r.id,
      source: r.source,
      time: { at: r.at, ...(r.end_at !== null ? { end: r.end_at } : {}), clock: r.clock },
      ...(r.lat !== null && r.lng !== null
        ? {
            geo: {
              lat: r.lat,
              lng: r.lng,
              ...(r.accuracy_m !== null ? { accuracyM: r.accuracy_m } : {}),
            },
          }
        : {}),
      ...(r.text !== null ? { text: r.text } : {}),
      label: r.label,
      meta: JSON.parse(r.meta) as Observation['meta'],
    }));
  return { config: { utcOffsetMinutes: dataset.utcOffsetMinutes, places }, observations };
}

/** Delete a dataset and everything built from it (places, records, cached graph). */
export function deleteDataset(id: string): void {
  database().runSync('DELETE FROM datasets WHERE id = ?', id);
}

// ---------- Places ----------

/** Add or update one of a dataset's places. */
export function savePlace(dataset: string, place: KnownPlace): void {
  const db = database();
  db.withTransactionSync(() => {
    db.runSync(
      'INSERT OR REPLACE INTO places (dataset, id, name, lat, lng, radius_m, aliases) VALUES (?, ?, ?, ?, ?, ?, ?)',
      dataset,
      place.id,
      place.name,
      place.lat,
      place.lng,
      place.radiusM,
      JSON.stringify(place.aliases ?? [])
    );
    db.runSync('UPDATE datasets SET places_revision = places_revision + 1 WHERE id = ?', dataset);
  });
}

export function deletePlace(dataset: string, id: string): void {
  const db = database();
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM places WHERE dataset = ? AND id = ?', dataset, id);
    db.runSync('UPDATE datasets SET places_revision = places_revision + 1 WHERE id = ?', dataset);
  });
}

// ---------- Cached graphs ----------

export function readGraph(
  dataset: string,
  fingerprint: string
): { graph: ExperienceGraph; reconstructMs: number } | undefined {
  const row = database().getFirstSync<{ graph: string; reconstruct_ms: number }>(
    'SELECT graph, reconstruct_ms FROM graphs WHERE dataset = ? AND fingerprint = ?',
    dataset,
    fingerprint
  );
  return row
    ? { graph: JSON.parse(row.graph) as ExperienceGraph, reconstructMs: row.reconstruct_ms }
    : undefined;
}

export function writeGraph(
  dataset: string,
  fingerprint: string,
  graph: ExperienceGraph,
  reconstructMs: number
): void {
  database().runSync(
    'INSERT OR REPLACE INTO graphs (dataset, fingerprint, built_at, reconstruct_ms, graph) VALUES (?, ?, ?, ?, ?)',
    dataset,
    fingerprint,
    Date.now(),
    reconstructMs,
    JSON.stringify(graph)
  );
}

// ---------- Corrections ----------

export function readCorrections(): Correction[] {
  return database()
    .getAllSync<{ key: string; verdict: Correction['verdict']; answered_at: number }>(
      'SELECT key, verdict, answered_at FROM corrections ORDER BY key'
    )
    .map((r) => ({ key: r.key, verdict: r.verdict, at: r.answered_at }));
}

export function saveCorrection(c: Correction): void {
  database().runSync(
    'INSERT OR REPLACE INTO corrections (key, verdict, answered_at) VALUES (?, ?, ?)',
    c.key,
    c.verdict,
    c.at
  );
}

export function deleteCorrection(key: string): void {
  database().runSync('DELETE FROM corrections WHERE key = ?', key);
}

export function clearCorrections(): void {
  database().runSync('DELETE FROM corrections');
}

// ---------- Recent questions ----------

export function readRecent<T>(limit: number): T[] {
  return database()
    .getAllSync<{ item: string }>(
      'SELECT item FROM recent_questions ORDER BY asked_at DESC LIMIT ?',
      limit
    )
    .map((r) => JSON.parse(r.item) as T);
}

/** Save a question, moving it to the top if it was asked before, and keep only the newest `limit`. */
export function saveRecent(question: string, askedAt: number, item: unknown, limit: number): void {
  const db = database();
  db.withTransactionSync(() => {
    db.runSync(
      'INSERT OR REPLACE INTO recent_questions (question_key, asked_at, item) VALUES (?, ?, ?)',
      question.toLowerCase(),
      askedAt,
      JSON.stringify(item)
    );
    db.runSync(
      'DELETE FROM recent_questions WHERE question_key NOT IN (SELECT question_key FROM recent_questions ORDER BY asked_at DESC LIMIT ?)',
      limit
    );
  });
}

export function clearRecent(): void {
  database().runSync('DELETE FROM recent_questions');
}

// ---------- Settings ----------

export function getSetting(key: string): string | undefined {
  return database().getFirstSync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key)
    ?.value;
}

export function setSetting(key: string, value: string): void {
  database().runSync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value);
}

// ---------- Overview ----------

/** Records by kind of evidence, across everything stored, most first. */
export function recordsBySource(): { source: Source; count: number }[] {
  return database().getAllSync<{ source: Source; count: number }>(
    'SELECT source, count(*) AS count FROM observations GROUP BY source ORDER BY count DESC'
  );
}

/** How many rebuilt timelines are cached. */
export function cachedGraphs(): number {
  return database().getFirstSync<{ n: number }>('SELECT count(*) AS n FROM graphs')?.n ?? 0;
}

/**
 * Delete everything LifeCache stored: every dataset with its records, places and cached
 * timeline, every answer, question, source and setting. The database itself (and its key)
 * stays, empty, ready to use.
 */
export function deleteEverything(): void {
  const db = database();
  db.withTransactionSync(() => {
    for (const table of ['datasets', 'corrections', 'recent_questions', 'sources', 'settings'])
      db.runSync(`DELETE FROM ${table}`);
  });
  // Give the freed pages back to the phone: rebuild the file, then fold the
  // write-ahead log into it so the file on disk actually shrinks.
  db.execSync('VACUUM');
  db.execSync('PRAGMA wal_checkpoint(TRUNCATE)');
}

export function counts(): { observations: number; corrections: number; datasets: number } {
  const db = database();
  const n = (sql: string) => db.getFirstSync<{ n: number }>(sql)?.n ?? 0;
  return {
    observations: n('SELECT count(*) AS n FROM observations'),
    corrections: n('SELECT count(*) AS n FROM corrections'),
    datasets: n('SELECT count(*) AS n FROM datasets'),
  };
}
