import * as SQLite from 'expo-sqlite';
import type { AppData } from './types';
import { emptyData } from './types';
import { demoData, emptyAppData } from './demo';

export { newId, nowIso } from './demo';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;


async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('diario-di-famiglia.db');
      await migrate(db);
      return db;
    })();
  }
  return dbPromise;
}

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS parents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
      communication TEXT NOT NULL DEFAULT '', isDemo INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'Familiare', isMe INTEGER NOT NULL DEFAULT 0,
      isDemo INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS diary_notes (
      id TEXT PRIMARY KEY, parentId TEXT, authorId TEXT, title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '', isDemo INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY, parentId TEXT NOT NULL, title TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'Visita', startsAt TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '', accompanierId TEXT, responsibleId TEXT,
      reminderDays INTEGER NOT NULL DEFAULT 1, notes TEXT NOT NULL DEFAULT '',
      isDemo INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS deadlines (
      id TEXT PRIMARY KEY, type TEXT NOT NULL, parentId TEXT, title TEXT NOT NULL,
      dueAt TEXT NOT NULL, responsibleId TEXT, reminderDays INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Da fare', linkedType TEXT, linkedId TEXT,
      notes TEXT NOT NULL DEFAULT '', notificationId TEXT, completedAt TEXT,
      isDemo INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS medications (
      id TEXT PRIMARY KEY, parentId TEXT NOT NULL, name TEXT NOT NULL,
      dose TEXT NOT NULL DEFAULT '', schedule TEXT NOT NULL DEFAULT '',
      stock REAL NOT NULL DEFAULT 0, stockUnit TEXT NOT NULL DEFAULT 'compresse',
      lowThreshold REAL NOT NULL DEFAULT 7, purchaseQuantity REAL NOT NULL DEFAULT 30,
      notes TEXT NOT NULL DEFAULT '', activeIngredient TEXT NOT NULL DEFAULT '',
      packageInfo TEXT NOT NULL DEFAULT '', aic TEXT NOT NULL DEFAULT '',
      atc TEXT NOT NULL DEFAULT '', leafletUrl TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      lastPurchasedAt TEXT, isDemo INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS treatment_plans (
      id TEXT PRIMARY KEY, parentId TEXT NOT NULL, title TEXT NOT NULL,
      doctor TEXT NOT NULL DEFAULT '', facility TEXT NOT NULL DEFAULT '',
      controls TEXT NOT NULL DEFAULT '', startsAt TEXT NOT NULL DEFAULT '',
      expiresAt TEXT NOT NULL DEFAULT '', renewalMonths INTEGER NOT NULL DEFAULT 6,
      medicationIds TEXT NOT NULL DEFAULT '[]', notes TEXT NOT NULL DEFAULT '',
      attachmentUri TEXT, attachmentName TEXT, attachmentMime TEXT,
      isDemo INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS anamnesis_entries (
      id TEXT PRIMARY KEY, parentId TEXT NOT NULL, category TEXT NOT NULL,
      title TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', eventDate TEXT NOT NULL DEFAULT '',
      doctor TEXT NOT NULL DEFAULT '', updatedById TEXT,
      isDemo INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS medical_reports (
      id TEXT PRIMARY KEY, parentId TEXT NOT NULL, title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Altro', reportDate TEXT NOT NULL DEFAULT '',
      facility TEXT NOT NULL DEFAULT '', doctor TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '', fileUri TEXT, fileName TEXT, mimeType TEXT,
      showToDoctor INTEGER NOT NULL DEFAULT 0, linkedPlanId TEXT,
      isDemo INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS whatsapp_alerts (
      id TEXT PRIMARY KEY, deadlineId TEXT, memberId TEXT,
      recipientName TEXT NOT NULL DEFAULT '', message TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'WhatsApp', openedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_deadlines_due ON deadlines(status, dueAt);
    CREATE INDEX IF NOT EXISTS idx_notes_created ON diary_notes(createdAt DESC);
    CREATE INDEX IF NOT EXISTS idx_reports_parent ON medical_reports(parentId, reportDate DESC);
  `);
  await db.runAsync(
    "INSERT OR IGNORE INTO schema_meta(key,value) VALUES('version','1')",
  );
  const medCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(medications)');
  for (const col of ['activeIngredient', 'packageInfo', 'aic', 'atc', 'leafletUrl']) {
    if (!medCols.some((c) => c.name === col)) {
      await db.execAsync(`ALTER TABLE medications ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
    }
  }
  const seeded = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key='seeded'",
  );
  if (!seeded) {
    await writeAll(db, demoData());
  }
}

type Row = Record<string, string | number | null>;

async function insertRow(db: SQLite.SQLiteDatabase, table: string, row: Row): Promise<void> {
  const keys = Object.keys(row);
  await db.runAsync(
    `INSERT OR REPLACE INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
    keys.map((k) => row[k]),
  );
}

const tableKeys: [string, keyof AppData][] = [
  ['parents', 'parents'], ['members', 'members'], ['diary_notes', 'notes'],
  ['appointments', 'appointments'], ['deadlines', 'deadlines'],
  ['medications', 'medications'], ['treatment_plans', 'plans'],
  ['anamnesis_entries', 'anamnesis'], ['medical_reports', 'reports'],
  ['whatsapp_alerts', 'whatsappAlerts'],
];

async function writeAll(db: SQLite.SQLiteDatabase, data: AppData): Promise<void> {
  for (const [table, key] of tableKeys) {
    await db.execAsync(`DELETE FROM ${table};`);
    for (const row of data[key] as unknown as Record<string, unknown>[]) {
      const clean: Row = {};
      Object.entries(row).forEach(([k, v]) => {
        clean[k] = v === undefined ? null : (v as string | number | null);
      });
      await insertRow(db, table, clean);
    }
  }
  await db.execAsync('DELETE FROM settings;');
  for (const [k, v] of Object.entries(data.settings)) {
    await db.runAsync('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)', k, v);
  }
}

export async function replaceAllData(data: AppData): Promise<void> {
  const db = await getDb();
  await writeAll(db, data);
}

export async function loadData(): Promise<AppData> {
  const db = await getDb();
  const [parents, members, notes, appointments, deadlines, medications, plans, anamnesis, reports, whatsappAlerts, settingsRows] =
    await Promise.all([
      db.getAllAsync('SELECT * FROM parents ORDER BY createdAt'),
      db.getAllAsync('SELECT * FROM members ORDER BY isMe DESC, name'),
      db.getAllAsync('SELECT * FROM diary_notes ORDER BY createdAt DESC'),
      db.getAllAsync('SELECT * FROM appointments ORDER BY startsAt'),
      db.getAllAsync('SELECT * FROM deadlines ORDER BY status, dueAt'),
      db.getAllAsync('SELECT * FROM medications ORDER BY name'),
      db.getAllAsync('SELECT * FROM treatment_plans ORDER BY expiresAt'),
      db.getAllAsync('SELECT * FROM anamnesis_entries ORDER BY category, title'),
      db.getAllAsync('SELECT * FROM medical_reports ORDER BY reportDate DESC'),
      db.getAllAsync('SELECT * FROM whatsapp_alerts ORDER BY openedAt DESC'),
      db.getAllAsync<{ key: string; value: string }>('SELECT * FROM settings'),
    ]);
  const settings: Record<string, string> = {};
  settingsRows.forEach((r) => { settings[r.key] = r.value; });
  return {
    ...emptyData,
    parents: parents as AppData['parents'],
    members: members as AppData['members'],
    notes: notes as AppData['notes'],
    appointments: appointments as AppData['appointments'],
    deadlines: deadlines as AppData['deadlines'],
    medications: medications as AppData['medications'],
    plans: plans as AppData['plans'],
    anamnesis: anamnesis as AppData['anamnesis'],
    reports: reports as AppData['reports'],
    whatsappAlerts: whatsappAlerts as AppData['whatsappAlerts'],
    settings,
  };
}

const tables = new Set([
  'parents', 'members', 'diary_notes', 'appointments', 'deadlines', 'medications',
  'treatment_plans', 'anamnesis_entries', 'medical_reports', 'whatsapp_alerts',
]);

export async function saveRow(table: string, row: Record<string, unknown>): Promise<void> {
  if (!tables.has(table)) throw new Error(`Tabella non valida: ${table}`);
  const db = await getDb();
  const clean: Row = {};
  Object.entries(row).forEach(([key, value]) => {
    clean[key] = value === undefined ? null : (value as string | number | null);
  });
  await insertRow(db, table, clean);
}

export async function deleteRow(table: string, id: string): Promise<void> {
  if (!tables.has(table)) throw new Error(`Tabella non valida: ${table}`);
  const db = await getDb();
  await db.runAsync(`DELETE FROM ${table} WHERE id = ?`, id);
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)', key, value);
}

export async function resetDatabase(mode: 'demo' | 'empty'): Promise<void> {
  const db = await getDb();
  // Parti da zero elimina davvero tutto, schede comprese.
  await writeAll(db, mode === 'demo' ? demoData() : emptyAppData());
}
