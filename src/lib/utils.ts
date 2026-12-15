export function formatDate(value?: string | null): string {
  if (!value) return 'Data non indicata';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return 'Data non indicata';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${formatDate(value)} · ${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
}

export function toDateInput(value?: string | null): string {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toTimeInput(value?: string | null): string {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return '10:00';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDateTimeInputs(date: string, time = '10:00'): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : toDateInput();
  const safeTime = /^\d{2}:\d{2}$/.test(time) ? time : '10:00';
  return new Date(`${safeDate}T${safeTime}:00`).toISOString();
}

export function daysUntil(value: string): number {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(value);
  end.setHours(0, 0, 0, 0);
  return Math.round((end.getTime() - start.getTime()) / 86400000);
}

export function urgencyLabel(value: string): string {
  const days = daysUntil(value);
  if (days < 0) return `Scaduta da ${Math.abs(days)} ${Math.abs(days) === 1 ? 'giorno' : 'giorni'}`;
  if (days === 0) return 'Oggi';
  if (days === 1) return 'Domani';
  return `Tra ${days} giorni`;
}

export function addMonths(value: string, months: number): string {
  const d = new Date(value);
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

export function cleanPhone(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function parseNumber(value: string, fallback = 0): number {
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}
