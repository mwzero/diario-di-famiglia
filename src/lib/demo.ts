import type { AppData } from './types';
import { emptyData } from './types';

export function newId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
export function nowIso(): string { return new Date().toISOString(); }
function datePlus(days: number, hour = 10, minute = 0): string {
  const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export const defaultSettings: Record<string, string> = {
  seeded: 'demo', notificationsEnabled: '1', reminderDaysDefault: '1',
  medicationAlertDays: '7', aiNoNames: '1', aiHistory: '[]',
};

export function demoData(): AppData {
  const now = nowIso();
  const base = { isDemo: 1, createdAt: now, updatedAt: now };
  return {
    ...emptyData,
    settings: { ...defaultSettings },
    parents: [
      { id: 'parent-mamma', name: 'Mamma Anna', notes: 'Dati inventati per la prova.', communication: 'Preferisce messaggi scritti e frasi brevi.', ...base },
      { id: 'parent-papa', name: 'Papà Paolo', notes: 'Dati inventati per la prova.', communication: 'Al telefono sente meglio con il vivavoce.', ...base },
    ],
    members: [
      { id: 'member-giulia', name: 'Giulia', phone: '', role: 'Amministratore', isMe: 1, ...base },
      { id: 'member-luca', name: 'Luca', phone: '', role: 'Familiare', isMe: 0, ...base },
      { id: 'member-sara', name: 'Sara', phone: '', role: 'Familiare', isMe: 0, ...base },
    ],
    notes: [
      { id: 'note-1', parentId: 'parent-mamma', authorId: 'member-giulia', title: 'Giornata tranquilla', body: 'Esempio: ha pranzato bene e ha fatto una passeggiata breve.', ...base },
      { id: 'note-2', parentId: 'parent-papa', authorId: 'member-luca', title: 'Telefonata serale', body: 'Esempio: tutto bene, chiede di ricordargli il controllo.', ...base },
    ],
    appointments: [
      { id: 'appt-1', parentId: 'parent-mamma', title: 'Visita di controllo (esempio)', kind: 'Visita', startsAt: datePlus(0, 15, 30), location: 'Ambulatorio (esempio)', accompanierId: 'member-giulia', responsibleId: 'member-giulia', reminderDays: 1, notes: 'Portare elenco farmaci e referti segnati.', ...base },
      { id: 'appt-2', parentId: 'parent-papa', title: 'Esami del sangue (esempio)', kind: 'Esame', startsAt: datePlus(4, 8, 15), location: 'Laboratorio (esempio)', accompanierId: 'member-sara', responsibleId: 'member-sara', reminderDays: 2, notes: 'Verificare eventuale digiuno con la struttura.', ...base },
    ],
    medications: [
      { id: 'med-1', parentId: 'parent-mamma', name: 'Tachipirina', dose: '500 mg, 1 compressa', schedule: 'Mattina', stock: 5, stockUnit: 'compresse', lowThreshold: 7, purchaseQuantity: 30, notes: 'Esempio da sostituire.', activeIngredient: 'Paracetamolo', packageInfo: 'Compresse 500 mg', aic: '', atc: 'N02BE01', leafletUrl: '', active: 1, lastPurchasedAt: null, ...base },
      { id: 'med-2', parentId: 'parent-mamma', name: 'Farmaco B (esempio)', dose: '1 compressa', schedule: 'Sera', stock: 24, stockUnit: 'compresse', lowThreshold: 7, purchaseQuantity: 30, notes: '', activeIngredient: '', packageInfo: '', aic: '', atc: '', leafletUrl: '', active: 1, lastPurchasedAt: null, ...base },
      { id: 'med-3', parentId: 'parent-papa', name: 'Farmaco C (esempio)', dose: '1 compressa', schedule: 'Mattina e sera', stock: 18, stockUnit: 'compresse', lowThreshold: 10, purchaseQuantity: 60, notes: '', activeIngredient: '', packageInfo: '', aic: '', atc: '', leafletUrl: '', active: 1, lastPurchasedAt: null, ...base },
    ],
    plans: [
      { id: 'plan-1', parentId: 'parent-mamma', title: 'Piano terapeutico (esempio)', doctor: 'Specialista (esempio)', facility: 'Struttura (esempio)', controls: 'Controllo periodico da confermare', startsAt: datePlus(-150, 9), expiresAt: datePlus(12, 9), renewalMonths: 6, medicationIds: JSON.stringify(['med-1', 'med-2']), notes: 'Esempio: verificare sempre le indicazioni del medico.', attachmentUri: null, attachmentName: null, attachmentMime: null, ...base },
    ],
    anamnesis: [
      { id: 'ana-1', parentId: 'parent-mamma', category: 'Allergia', title: 'Allergia da verificare (esempio)', detail: 'Sostituire con allergie reali o scrivere “Nessuna nota”.', eventDate: '', doctor: '', updatedById: 'member-giulia', ...base },
      { id: 'ana-2', parentId: 'parent-mamma', category: 'Patologia', title: 'Condizione in follow-up (esempio)', detail: 'Dettagli essenziali per il medico.', eventDate: '', doctor: 'Medico di base (esempio)', updatedById: 'member-giulia', ...base },
      { id: 'ana-3', parentId: 'parent-papa', category: 'Medico', title: 'Medico di base (esempio)', detail: 'Nome e recapito da inserire.', eventDate: '', doctor: '', updatedById: 'member-giulia', ...base },
      { id: 'ana-4', parentId: 'parent-papa', category: 'Ausilio o dispositivo', title: 'Occhiali (esempio)', detail: 'Portarli alle visite.', eventDate: '', doctor: '', updatedById: 'member-sara', ...base },
    ],
    reports: [
      { id: 'report-1', parentId: 'parent-mamma', title: 'Esami recenti (esempio)', category: 'Esami del sangue', reportDate: datePlus(-20, 9), facility: 'Laboratorio (esempio)', doctor: '', notes: 'Allega qui il PDF o la foto reale (solo app mobile).', fileUri: null, fileName: null, mimeType: null, showToDoctor: 1, linkedPlanId: 'plan-1', ...base },
    ],
    deadlines: [
      { id: 'deadline-appt-1', type: 'Controllo', parentId: 'parent-mamma', title: 'Visita di controllo (esempio)', dueAt: datePlus(0, 15, 30), responsibleId: 'member-giulia', reminderDays: 1, status: 'Da fare', linkedType: 'appointment', linkedId: 'appt-1', notes: 'Ambulatorio (esempio)', notificationId: null, completedAt: null, ...base },
      { id: 'deadline-med-1', type: 'Farmaco da comprare', parentId: 'parent-mamma', title: 'Comprare Tachipirina', dueAt: datePlus(0, 18), responsibleId: 'member-giulia', reminderDays: 1, status: 'Da fare', linkedType: 'medication', linkedId: 'med-1', notes: 'Scorta bassa.', notificationId: null, completedAt: null, ...base },
      { id: 'deadline-visit-1', type: 'Visita da prenotare', parentId: 'parent-papa', title: 'Prenotare controllo (esempio)', dueAt: datePlus(5, 12), responsibleId: 'member-sara', reminderDays: 2, status: 'Da fare', linkedType: null, linkedId: null, notes: 'Chiamare la struttura.', notificationId: null, completedAt: null, ...base },
      { id: 'deadline-plan-1', type: 'Piano da rinnovare', parentId: 'parent-mamma', title: 'Rinnovare piano terapeutico (esempio)', dueAt: datePlus(12, 9), responsibleId: 'member-giulia', reminderDays: 7, status: 'Da fare', linkedType: 'plan', linkedId: 'plan-1', notes: '', notificationId: null, completedAt: null, ...base },
      { id: 'deadline-task-1', type: 'Cosa da fare', parentId: null, title: 'Fare la spesa (esempio)', dueAt: datePlus(1, 17), responsibleId: 'member-luca', reminderDays: 0, status: 'Da fare', linkedType: null, linkedId: null, notes: 'Latte, pane e frutta.', notificationId: null, completedAt: null, ...base },
    ],
    whatsappAlerts: [],
  };
}

export function emptyAppData(): AppData {
  return { ...emptyData, settings: { ...defaultSettings, seeded: 'empty' } };
}
