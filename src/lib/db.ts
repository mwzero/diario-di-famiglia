import * as SQLite from 'expo-sqlite';
import type { AppData } from './types';
import { emptyData } from './types';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function newId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

function datePlus(days: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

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
      notes TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1,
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
  const seeded = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key='seeded'",
  );
  if (!seeded) {
    await seedDemo(db);
    await db.runAsync(
      "INSERT OR REPLACE INTO settings(key,value) VALUES('seeded','demo'),('notificationsEnabled','1')",
    );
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

async function seedDemo(db: SQLite.SQLiteDatabase): Promise<void> {
  const now = nowIso();
  const base = { isDemo: 1, createdAt: now, updatedAt: now };
  await insertRow(db, 'parents', {
    id: 'parent-mamma', name: 'Mamma (esempio)',
    notes: 'Dati di esempio: modifica nome e note in Famiglia e impostazioni.',
    communication: 'Preferisce messaggi scritti e frasi brevi.', ...base,
  });
  await insertRow(db, 'parents', {
    id: 'parent-papa', name: 'Papà (esempio)',
    notes: 'Dati di esempio: modifica nome e note in Famiglia e impostazioni.',
    communication: 'Al telefono sente meglio con il vivavoce.', ...base,
  });
  await insertRow(db, 'members', {
    id: 'member-maurizio', name: 'Maurizio (esempio)', phone: '',
    role: 'Amministratore', isMe: 1, ...base,
  });
  await insertRow(db, 'members', {
    id: 'member-giulia', name: 'Giulia (esempio)', phone: '',
    role: 'Familiare', isMe: 0, ...base,
  });
  await insertRow(db, 'members', {
    id: 'member-marco', name: 'Marco (esempio)', phone: '',
    role: 'Familiare', isMe: 0, ...base,
  });

  await insertRow(db, 'diary_notes', {
    id: 'note-1', parentId: 'parent-mamma', authorId: 'member-giulia',
    title: 'Giornata tranquilla',
    body: 'Esempio: ha pranzato bene e ha fatto una passeggiata breve.', ...base,
  });
  await insertRow(db, 'diary_notes', {
    id: 'note-2', parentId: 'parent-papa', authorId: 'member-maurizio',
    title: 'Telefonata serale',
    body: 'Esempio: tutto bene, chiede di ricordargli il controllo.', ...base,
  });

  await insertRow(db, 'appointments', {
    id: 'appt-1', parentId: 'parent-mamma', title: 'Visita di controllo (esempio)',
    kind: 'Visita', startsAt: datePlus(1, 10, 30), location: 'Ambulatorio (esempio)',
    accompanierId: 'member-maurizio', responsibleId: 'member-maurizio',
    reminderDays: 1, notes: 'Portare elenco farmaci e referti segnati.', ...base,
  });
  await insertRow(db, 'appointments', {
    id: 'appt-2', parentId: 'parent-papa', title: 'Esami del sangue (esempio)',
    kind: 'Esame', startsAt: datePlus(4, 8, 15), location: 'Laboratorio (esempio)',
    accompanierId: 'member-giulia', responsibleId: 'member-giulia',
    reminderDays: 2, notes: 'Verificare eventuale digiuno con la struttura.', ...base,
  });

  await insertRow(db, 'medications', {
    id: 'med-1', parentId: 'parent-mamma', name: 'Farmaco A (esempio)',
    dose: '1 compressa', schedule: 'Mattina', stock: 5, stockUnit: 'compresse',
    lowThreshold: 7, purchaseQuantity: 30, notes: 'Esempio da sostituire con i dati reali.',
    active: 1, lastPurchasedAt: null, ...base,
  });
  await insertRow(db, 'medications', {
    id: 'med-2', parentId: 'parent-mamma', name: 'Farmaco B (esempio)',
    dose: '1 compressa', schedule: 'Sera', stock: 24, stockUnit: 'compresse',
    lowThreshold: 7, purchaseQuantity: 30, notes: '', active: 1,
    lastPurchasedAt: null, ...base,
  });
  await insertRow(db, 'medications', {
    id: 'med-3', parentId: 'parent-papa', name: 'Farmaco C (esempio)',
    dose: '1 compressa', schedule: 'Mattina e sera', stock: 18, stockUnit: 'compresse',
    lowThreshold: 10, purchaseQuantity: 60, notes: '', active: 1,
    lastPurchasedAt: null, ...base,
  });

  await insertRow(db, 'treatment_plans', {
    id: 'plan-1', parentId: 'parent-mamma', title: 'Piano terapeutico (esempio)',
    doctor: 'Specialista (esempio)', facility: 'Struttura (esempio)',
    controls: 'Controllo periodico da confermare', startsAt: datePlus(-150, 9),
    expiresAt: datePlus(12, 9), renewalMonths: 6,
    medicationIds: JSON.stringify(['med-1', 'med-2']),
    notes: 'Esempio: verificare sempre le indicazioni del medico.',
    attachmentUri: null, attachmentName: null, attachmentMime: null, ...base,
  });

  const anamnesis: Row[] = [
    { id: 'ana-1', parentId: 'parent-mamma', category: 'Allergia', title: 'Allergia da verificare (esempio)', detail: 'Sostituire con allergie reali o scrivere “Nessuna nota”.', eventDate: '', doctor: '', updatedById: 'member-maurizio' },
    { id: 'ana-2', parentId: 'parent-mamma', category: 'Patologia', title: 'Condizione in follow-up (esempio)', detail: 'Dettagli essenziali per il medico.', eventDate: '', doctor: 'Medico di base (esempio)', updatedById: 'member-maurizio' },
    { id: 'ana-3', parentId: 'parent-papa', category: 'Medico', title: 'Medico di base (esempio)', detail: 'Nome e recapito da inserire.', eventDate: '', doctor: '', updatedById: 'member-maurizio' },
    { id: 'ana-4', parentId: 'parent-papa', category: 'Ausilio o dispositivo', title: 'Occhiali (esempio)', detail: 'Portarli alle visite.', eventDate: '', doctor: '', updatedById: 'member-giulia' },
  ];
  for (const row of anamnesis) await insertRow(db, 'anamnesis_entries', { ...row, ...base });

  await insertRow(db, 'medical_reports', {
    id: 'report-1', parentId: 'parent-mamma', title: 'Esami recenti (esempio)',
    category: 'Esami del sangue', reportDate: datePlus(-20, 9),
    facility: 'Laboratorio (esempio)', doctor: '', notes: 'Allega qui il PDF o la foto reale.',
    fileUri: null, fileName: null, mimeType: null, showToDoctor: 1,
    linkedPlanId: 'plan-1', ...base,
  });

  const deadlines: Row[] = [
    { id: 'deadline-med-1', type: 'Farmaco da comprare', parentId: 'parent-mamma', title: 'Comprare Farmaco A (esempio)', dueAt: datePlus(2, 18), responsibleId: 'member-maurizio', reminderDays: 1, status: 'Da fare', linkedType: 'medication', linkedId: 'med-1', notes: 'Scorta bassa.', notificationId: null, completedAt: null },
    { id: 'deadline-visit-1', type: 'Visita da prenotare', parentId: 'parent-papa', title: 'Prenotare controllo (esempio)', dueAt: datePlus(5, 12), responsibleId: 'member-giulia', reminderDays: 2, status: 'Da fare', linkedType: null, linkedId: null, notes: 'Chiamare la struttura.', notificationId: null, completedAt: null },
    { id: 'deadline-plan-1', type: 'Piano da rinnovare', parentId: 'parent-mamma', title: 'Rinnovare piano terapeutico (esempio)', dueAt: datePlus(12, 9), responsibleId: 'member-maurizio', reminderDays: 7, status: 'Da fare', linkedType: 'plan', linkedId: 'plan-1', notes: '', notificationId: null, completedAt: null },
    { id: 'deadline-task-1', type: 'Attività', parentId: null, title: 'Fare la spesa (esempio)', dueAt: datePlus(1, 17), responsibleId: 'member-marco', reminderDays: 0, status: 'Da fare', linkedType: null, linkedId: null, notes: 'Latte, pane e frutta.', notificationId: null, completedAt: null },
  ];
  for (const row of deadlines) await insertRow(db, 'deadlines', { ...row, ...base });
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
  await db.execAsync(`
    DELETE FROM whatsapp_alerts;
    DELETE FROM medical_reports;
    DELETE FROM anamnesis_entries;
    DELETE FROM treatment_plans;
    DELETE FROM medications;
    DELETE FROM deadlines;
    DELETE FROM appointments;
    DELETE FROM diary_notes;
    DELETE FROM members;
    DELETE FROM parents;
    DELETE FROM settings;
  `);
  if (mode === 'demo') {
    await seedDemo(db);
    await db.runAsync(
      "INSERT OR REPLACE INTO settings(key,value) VALUES('seeded','demo'),('notificationsEnabled','1')",
    );
  } else {
    const now = nowIso();
    await insertRow(db, 'parents', {
      id: 'parent-mamma', name: 'Mamma', notes: '', communication: '',
      isDemo: 0, createdAt: now, updatedAt: now,
    });
    await insertRow(db, 'parents', {
      id: 'parent-papa', name: 'Papà', notes: '', communication: '',
      isDemo: 0, createdAt: now, updatedAt: now,
    });
    await insertRow(db, 'members', {
      id: 'member-me', name: 'Io', phone: '', role: 'Amministratore',
      isMe: 1, isDemo: 0, createdAt: now, updatedAt: now,
    });
    await db.runAsync(
      "INSERT OR REPLACE INTO settings(key,value) VALUES('seeded','empty'),('notificationsEnabled','1')",
    );
  }
}
