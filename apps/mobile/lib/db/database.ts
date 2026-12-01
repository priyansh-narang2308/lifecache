import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { MIGRATIONS } from './schema';

const KEY_NAME = 'lifecache.db.key.v1';

export type StorageInfo = {
  /** True when the database file is encrypted with SQLCipher. */
  encrypted: boolean;
  /** SQLCipher's version, when it is built in. */
  cipherVersion?: string;
  file: string;
  schemaVersion: number;
};

let opened: { db: SQLiteDatabase; info: StorageInfo } | undefined;

/** A 256-bit key, made once on this phone and kept in the Keychain / Keystore. */
function databaseKey(): string {
  const existing = SecureStore.getItem(KEY_NAME);
  if (existing) return existing;
  const hex = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join(
    ''
  );
  SecureStore.setItem(KEY_NAME, hex, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
  return hex;
}

/** SQLCipher is compiled into release builds (app.json: useSQLCipher); Expo Go doesn't have it. */
function cipherVersion(): string | undefined {
  const probe = openDatabaseSync(':memory:');
  try {
    return (
      probe.getFirstSync<{ cipher_version: string }>('PRAGMA cipher_version')?.cipher_version ||
      undefined
    );
  } catch {
    return undefined;
  } finally {
    probe.closeSync();
  }
}

/**
 * The app's database, opened once. With SQLCipher it is encrypted before anything
 * else touches it. Without SQLCipher (Expo Go) a separate, unencrypted file is used,
 * so the two can never be confused, and the app says so on the Privacy tab.
 */
export function database(): SQLiteDatabase {
  if (opened) return opened.db;
  const version = cipherVersion();
  const file = version ? 'lifecache.enc.db' : 'lifecache.db';
  const db = openDatabaseSync(file);
  // A raw key in hex: no key derivation needed, it is already random.
  if (version) db.execSync(`PRAGMA key = "x'${databaseKey()}'"`);
  db.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const schemaVersion = migrate(db);
  opened = {
    db,
    info: { encrypted: Boolean(version), cipherVersion: version, file, schemaVersion },
  };
  return db;
}

/**
 * Space the database takes on the phone, in bytes: the file itself plus its write-ahead
 * log and index (recent changes live in the log until they are folded into the file).
 */
export function databaseBytes(): number {
  // A plain path on Android, but File needs a URI there (iOS accepts either).
  const path = database().databasePath;
  const uri = path.startsWith('file://') ? path : `file://${path}`;
  return ['', '-wal', '-shm']
    .map((suffix) => new File(uri + suffix))
    .reduce((total, file) => total + (file.exists ? file.size : 0), 0);
}

export function storageInfo(): StorageInfo {
  database();
  return opened!.info;
}

/** Run any migrations newer than the database, each in its own transaction. */
function migrate(db: SQLiteDatabase): number {
  let current = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;
    db.withTransactionSync(() => {
      migration.up(db);
      db.execSync(`PRAGMA user_version = ${migration.version}`);
    });
    current = migration.version;
  }
  return current;
}
