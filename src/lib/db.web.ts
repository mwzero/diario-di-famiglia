// Persistenza web: localStorage del browser (dati solo su questo dispositivo,
// nessun server). Su mobile si usa SQLite (db.ts).
import type { AppData } from './types';
import { emptyData } from './types';
import { demoData, emptyAppData } from './demo';

export { newId, nowIso } from './demo';

const KEY = 'diario-di-famiglia-data-v1';

const tableToKey: Record<string, keyof AppData> = {
  parents: 'parents', members: 'members', diary_notes: 'notes',
  appointments: 'appointments', deadlines: 'deadlines', medications: 'medications',
  treatment_plans: 'plans', anamnesis_entries: 'anamnesis',
  medical_reports: 'reports', whatsapp_alerts: 'whatsappAlerts',
};

function read(): AppData {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (!raw) {
      const demo = demoData();
      write(demo);
      return demo;
    }
    const parsed = JSON.parse(raw) as AppData;
    return { ...emptyData, ...parsed, settings: parsed.settings ?? {} };
  } catch {
    return demoData();
  }
}
function write(data: AppData): void {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(data)); } catch { /* quota */ }
}

export async function loadData(): Promise<AppData> { return read(); }

export async function saveRow(table: string, row: Record<string, unknown>): Promise<void> {
  const key = tableToKey[table];
  if (!key) throw new Error(`Tabella non valida: ${table}`);
  const data = read();
  const list = data[key] as unknown as Record<string, unknown>[];
  const idx = list.findIndex((r) => r.id === row.id);
  if (idx >= 0) list[idx] = { ...list[idx], ...row }; else list.push(row);
  write(data);
}

export async function deleteRow(table: string, id: string): Promise<void> {
  const key = tableToKey[table];
  if (!key) throw new Error(`Tabella non valida: ${table}`);
  const data = read();
  (data as unknown as Record<string, unknown>)[key] =
    (data[key] as unknown as { id: string }[]).filter((r) => r.id !== id);
  write(data);
}

export async function setSetting(key: string, value: string): Promise<void> {
  const data = read();
  data.settings[key] = value;
  write(data);
}

export async function resetDatabase(mode: 'demo' | 'empty'): Promise<void> {
  write(mode === 'demo' ? demoData() : emptyAppData());
}

export async function replaceAllData(data: AppData): Promise<void> { write(data); }
