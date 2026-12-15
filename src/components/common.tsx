import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Share, Text, View } from 'react-native';
import { searchAifa, AIFA_NOTE } from '../lib/aifa';
import { newId, nowIso } from '../lib/db';
import { useStore } from '../lib/store';
import type {
  Appointment, Deadline, DeadlineType, DiaryNote, Medication,
} from '../lib/types';
import {
  daysUntil, formatDateTime, fromDateTimeInputs, parseNumber, toDateInput, toTimeInput, urgencyLabel,
} from '../lib/utils';
import {
  Badge, Body, Button, Card, ChipRow, ConfirmModal, Field, FormModal, MoreOptions,
  Small, Toast, Toggle, colors, styles,
} from './ui';

/**
 * Store con le API aggiunte per questa versione (undo, rimanda, impostazioni,
 * familiare corrente, export). Tipizzate qui finché src/lib/store.tsx non le
 * espone tutte: a quel punto questo tipo resta compatibile.
 */
export type AppStore = ReturnType<typeof useStore> & {
  undoLast: () => Promise<void>;
  undoLabel: string | null;
  clearUndo: () => void;
  postponeDeadline: (deadline: Deadline) => Promise<void>;
  setSetting: (key: string, value: string) => Promise<void>;
  setCurrentMember: (id: string) => Promise<void>;
  exportJson: () => string;
};

export function useAppStore(): AppStore {
  return useStore() as AppStore;
}

/** Campi farmaco aggiunti per la ricerca AIFA (src/lib/types.ts). */
export type MedicationExt = Medication & {
  activeIngredient?: string;
  packageInfo?: string;
  aic?: string;
  atc?: string;
  leafletUrl?: string;
};

export function cleanName(name: string): string {
  return name.replace(/\s*\(esempio\)\s*/gi, '').trim() || name;
}

export function parentOptions(
  parents: { id: string; name: string }[], includeAll = true, includeFamily = false,
) {
  return [
    ...(includeAll ? [{ label: 'Tutti', value: 'all' }] : []),
    ...(includeFamily ? [{ label: 'Famiglia', value: 'family' }] : []),
    ...parents.map((p) => ({ label: cleanName(p.name), value: p.id })),
  ];
}

export function memberOptions(members: { id: string; name: string }[]) {
  return members.map((m) => ({ label: cleanName(m.name), value: m.id }));
}

export function SelectField({ label, value, options, onChange }: {
  label: string; value: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={styles.label}>{label}</Text>
      {options.length === 0
        ? <Small>Nessuna scelta disponibile.</Small>
        : <ChipRow options={options} value={value} onChange={onChange} />}
    </View>
  );
}

/** Giorni di anticipo promemoria predefiniti (Impostazioni). */
export function defaultReminderDays(store: AppStore): number {
  const n = parseNumber(store.data.settings.reminderDaysDefault ?? '', 1);
  return Math.min(30, Math.max(0, Math.round(n)));
}

/**
 * Copia testo: clipboard su web, condivisione di sistema su telefono
 * (expo-clipboard non è installato). Ritorna true solo se copiato davvero.
 */
export async function copyText(text: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    try {
      const nav = (globalThis as { navigator?: { clipboard?: { writeText: (t: string) => Promise<void> } } }).navigator;
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(text);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }
  await Share.share({ message: text });
  return false;
}

export async function shareText(title: string, text: string): Promise<void> {
  if (Platform.OS === 'web') {
    const nav = (globalThis as {
      navigator?: { share?: (d: { title: string; text: string }) => Promise<void> };
    }).navigator;
    if (nav?.share) {
      try { await nav.share({ title, text }); return; } catch { /* annullato o non supportato */ }
    }
    await copyText(text);
    return;
  }
  await Share.share({ title, message: text });
}

interface ConfirmState {
  title: string; message: string; confirmLabel: string;
  danger?: boolean; requireText?: string; onConfirm: () => void;
}

/** Conferme in-app (web-safe): ask(...) apre la modale, render confirmModal. */
export function useConfirm() {
  const [state, setState] = useState<ConfirmState | null>(null);
  const ask = useCallback((next: ConfirmState) => setState(next), []);
  const askDelete = useCallback((label: string, onConfirm: () => void, extra?: string) => {
    setState({
      title: 'Eliminare?',
      message: `Vuoi eliminare “${label}”?${extra ? ` ${extra}` : ''} L’operazione non si può annullare.`,
      confirmLabel: 'Elimina', danger: true, onConfirm,
    });
  }, []);
  const confirmModal = (
    <ConfirmModal
      visible={state !== null}
      title={state?.title ?? ''}
      message={state?.message ?? ''}
      confirmLabel={state?.confirmLabel ?? 'Conferma'}
      danger={state?.danger}
      requireText={state?.requireText}
      onCancel={() => setState(null)}
      onConfirm={() => { const fn = state?.onConfirm; setState(null); fn?.(); }}
    />
  );
  return { ask, askDelete, confirmModal };
}

/** Toast con Annulla dopo un completamento (store.undoLabel/undoLast). */
export function UndoToast() {
  const store = useAppStore();
  const label = store.undoLabel;
  useEffect(() => {
    if (!label) return undefined;
    const timer = setTimeout(() => store.clearUndo(), 9000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label]);
  if (!label) return null;
  return (
    <Toast
      label={label}
      onUndo={() => void store.undoLast()}
      onClose={() => store.clearUndo()}
    />
  );
}

export function deadlineMessage(deadline: Deadline, parentName: string, memberName: string): string {
  return `Ciao ${memberName}, promemoria Diario di famiglia: ${deadline.title}${deadline.parentId ? ` per ${parentName}` : ''}. Scadenza: ${formatDateTime(deadline.dueAt)}.${deadline.notes ? ` Note: ${deadline.notes}` : ''}`;
}

/** Modale WhatsApp: messaggio modificabile, invio solo con conferma manuale. */
export function WhatsAppModal(props: {
  deadline: Deadline; visible: boolean; onClose: () => void;
}) {
  if (!props.visible) return null;
  return <WhatsAppModalInner {...props} />;
}

function WhatsAppModalInner({ deadline, visible, onClose }: {
  deadline: Deadline; visible: boolean; onClose: () => void;
}) {
  const store = useAppStore();
  const parentName = cleanName(store.parentName(deadline.parentId));
  const memberName = cleanName(store.memberName(deadline.responsibleId));
  const [message, setMessage] = useState(() => deadlineMessage(deadline, parentName, memberName));
  const member = store.data.members.find((m) => m.id === deadline.responsibleId);
  const lastAlert = store.data.whatsappAlerts.find((a) => a.deadlineId === deadline.id);

  return (
    <FormModal
      visible={visible}
      title="Avvisa su WhatsApp"
      saveLabel={member?.phone ? 'Apri WhatsApp' : 'Condividi messaggio'}
      onClose={onClose}
      onSave={() => {
        onClose();
        void store.openWhatsAppAlert(deadline, message.trim());
      }}
    >
      <Body muted>
        {member?.phone
          ? `Si aprirà WhatsApp verso ${memberName}. Controlla il testo e premi tu invio: l’app non invia da sola.`
          : `${memberName} non ha un numero salvato: si aprirà la condivisione per scegliere contatto o gruppo.`}
      </Body>
      {lastAlert ? (
        <Small>
          Ultimo avviso preparato: {formatDateTime(lastAlert.openedAt)} per {cleanName(lastAlert.recipientName)}.
          L’app non conferma l’invio.
        </Small>
      ) : null}
      <Field label="Messaggio" value={message} onChangeText={setMessage} multiline />
    </FormModal>
  );
}

/** Etichetta dell'azione contestuale di completamento, o null se non va mostrata. */
export function deadlineActionLabel(deadline: Deadline): string | null {
  if (deadline.status !== 'Da fare') return null;
  // Niente completamento per le visite future: si segna fatta solo da oggi in poi.
  const isVisit = deadline.linkedType === 'appointment' || deadline.type === 'Controllo';
  if (isVisit && daysUntil(deadline.dueAt) > 0) return null;
  switch (deadline.type) {
    case 'Farmaco da comprare': return 'Ritirato';
    case 'Piano da rinnovare': return 'Rinnovato';
    case 'Visita da prenotare': return 'Prenotata';
    default: return 'Fatta';
  }
}

export function typeLabel(type: string): string {
  return type === 'Attività' ? 'Cosa da fare' : type;
}

/**
 * Riga compatta di scadenza: titolo, quando, chip genitore; azione
 * contestuale secondaria e Dettagli espandibile (WhatsApp, Rimanda a
 * domani, Modifica, Elimina).
 */
export function DeadlineRow({ deadline, onEdit, onDelete, onBookVisit, showParent = true }: {
  deadline: Deadline;
  onEdit?: (deadline: Deadline) => void;
  onDelete?: (deadline: Deadline) => void;
  onBookVisit?: (deadline: Deadline) => void;
  showParent?: boolean;
}) {
  const store = useAppStore();
  const { askDelete, confirmModal } = useConfirm();
  const [expanded, setExpanded] = useState(false);
  const [whatsVisible, setWhatsVisible] = useState(false);
  const overdue = deadline.status === 'Da fare' && daysUntil(deadline.dueAt) < 0;
  const action = deadlineActionLabel(deadline);
  const parentLabel = deadline.parentId ? cleanName(store.parentName(deadline.parentId)) : 'Famiglia';

  function runAction() {
    if (deadline.type === 'Visita da prenotare' && onBookVisit) onBookVisit(deadline);
    else void store.completeDeadline(deadline);
  }

  return (
    <Card tone={overdue ? 'warn' : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[styles.body, { fontWeight: '700' }]}>{deadline.title}</Text>
          <Small>
            {deadline.status === 'Fatta' ? 'Fatta · ' : `${urgencyLabel(deadline.dueAt)} · `}
            {formatDateTime(deadline.dueAt)}
          </Small>
          <View style={styles.row}>
            {showParent ? <Badge label={parentLabel} /> : null}
            <Badge label={typeLabel(deadline.type)} tone={overdue ? 'danger' : 'soft'} />
            {deadline.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
          </View>
        </View>
        {action ? (
          <Button label={action} kind="secondary" small onPress={runAction} />
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={{ minHeight: 40, justifyContent: 'center' }}
      >
        <Text style={{ color: colors.primaryDark, fontWeight: '700', fontSize: 15 }}>
          {expanded ? '▾ Dettagli' : '▸ Dettagli'}
        </Text>
      </Pressable>
      {expanded ? (
        <View style={{ gap: 8 }}>
          <Small>Responsabile: {cleanName(store.memberName(deadline.responsibleId))} · Promemoria {deadline.reminderDays} giorni prima</Small>
          {deadline.notes ? <Body muted>{deadline.notes}</Body> : null}
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button label="WhatsApp" kind="secondary" small onPress={() => setWhatsVisible(true)} />
            </View>
            {deadline.status === 'Da fare' ? (
              <View style={{ flex: 1 }}>
                <Button
                  label="Rimanda a domani" kind="secondary" small
                  onPress={() => void store.postponeDeadline(deadline)}
                />
              </View>
            ) : null}
          </View>
          {(onEdit || onDelete) ? (
            <View style={styles.row}>
              {onEdit ? (
                <View style={{ flex: 1 }}>
                  <Button label="Modifica" kind="ghost" small onPress={() => onEdit(deadline)} />
                </View>
              ) : null}
              {onDelete ? (
                <View style={{ flex: 1 }}>
                  <Button
                    label="Elimina" kind="ghost" small
                    onPress={() => askDelete(deadline.title, () => onDelete(deadline))}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
      <WhatsAppModal deadline={deadline} visible={whatsVisible} onClose={() => setWhatsVisible(false)} />
      {confirmModal}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Validazione date/ore inserite a mano (AAAA-MM-GG, HH:MM)
// ---------------------------------------------------------------------------

export function isValidDateInput(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

export function isValidTimeInput(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [h, min] = value.split(':').map(Number);
  return h >= 0 && h <= 23 && min >= 0 && min <= 59;
}

function dateTimeError(date: string, time: string): string | null {
  if (!isValidDateInput(date)) return 'Data non valida: scrivila come AAAA-MM-GG, per esempio 2026-12-20.';
  if (!isValidTimeInput(time)) return 'Ora non valida: scrivila come HH:MM, per esempio 10:30.';
  return null;
}

// ---------------------------------------------------------------------------
// Form condivisi (genitore prima del titolo, valori critici visibili,
// Altre opzioni collassabili, validazione con messaggi)
// ---------------------------------------------------------------------------

export function NoteFormModal(props: {
  visible: boolean;
  note?: DiaryNote | null;
  initialParentId?: string | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  if (!props.visible) return null;
  return <NoteFormModalInner {...props} />;
}

function NoteFormModalInner({ visible, note, initialParentId, onClose, onSaved }: {
  visible: boolean;
  note?: DiaryNote | null;
  initialParentId?: string | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const store = useAppStore();
  const [parentId, setParentId] = useState(note?.parentId ?? initialParentId ?? 'family');
  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const [authorId, setAuthorId] = useState(
    note?.authorId ?? store.currentMemberId ?? store.data.members[0]?.id ?? '',
  );
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!title.trim() && !body.trim()) {
      setError('Scrivi almeno un titolo o il testo della nota.');
      return;
    }
    const now = nowIso();
    await store.save('diary_notes', {
      id: note?.id ?? newId('note'),
      parentId: parentId === 'family' ? null : parentId,
      authorId: authorId || null,
      title: title.trim() || body.trim().slice(0, 60),
      body: body.trim(), isDemo: 0,
      createdAt: note?.createdAt ?? now, updatedAt: now,
    });
    onClose();
    onSaved?.();
  }

  return (
    <FormModal
      visible={visible}
      title={note ? 'Modifica nota' : 'Nuova nota'}
      error={error}
      onClose={onClose}
      onSave={() => void save()}
    >
      <SelectField
        label="Riguarda"
        value={parentId}
        options={parentOptions(store.data.parents, false, true)}
        onChange={setParentId}
      />
      <Field label="Titolo" value={title} onChangeText={setTitle} placeholder="Es. Ha dormito bene" />
      <Field label="Nota" value={body} onChangeText={setBody} multiline placeholder="Scrivi cosa è successo…" />
      <MoreOptions>
        <SelectField
          label="Firmata da" value={authorId}
          options={memberOptions(store.data.members)} onChange={setAuthorId}
        />
      </MoreOptions>
    </FormModal>
  );
}

export function AppointmentFormModal(props: {
  visible: boolean;
  appointment?: Appointment | null;
  /** Se presente, il salvataggio segna prenotata questa scadenza. */
  bookingDeadline?: Deadline | null;
  initialParentId?: string | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  if (!props.visible) return null;
  return <AppointmentFormModalInner {...props} />;
}

function AppointmentFormModalInner({ visible, appointment, bookingDeadline, initialParentId, onClose, onSaved }: {
  visible: boolean;
  appointment?: Appointment | null;
  /** Se presente, il salvataggio segna prenotata questa scadenza. */
  bookingDeadline?: Deadline | null;
  initialParentId?: string | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const store = useAppStore();
  const firstMember = store.currentMemberId ?? store.data.members[0]?.id ?? '';
  const [form, setForm] = useState(() => (appointment ? {
    parentId: appointment.parentId, title: appointment.title, kind: appointment.kind,
    date: toDateInput(appointment.startsAt), time: toTimeInput(appointment.startsAt),
    location: appointment.location,
    accompanierId: appointment.accompanierId ?? firstMember,
    responsibleId: appointment.responsibleId ?? firstMember,
    reminderDays: String(appointment.reminderDays), notes: appointment.notes,
  } : {
    parentId: bookingDeadline?.parentId ?? initialParentId ?? store.data.parents[0]?.id ?? '',
    title: bookingDeadline ? bookingDeadline.title.replace(/^Prenotare\s+/i, '') : '',
    kind: 'Visita', date: toDateInput(), time: '10:00', location: '',
    accompanierId: bookingDeadline?.responsibleId ?? firstMember,
    responsibleId: bookingDeadline?.responsibleId ?? firstMember,
    reminderDays: String(defaultReminderDays(store)),
    notes: bookingDeadline?.notes ?? '',
  }));
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function save() {
    if (!form.parentId) { setError('Scegli prima il genitore.'); return; }
    if (!form.title.trim()) { setError('Scrivi il titolo della visita, per esempio “Controllo cardiologico”.'); return; }
    const dtError = dateTimeError(form.date, form.time);
    if (dtError) { setError(dtError); return; }
    const reminder = parseNumber(form.reminderDays, NaN);
    if (!Number.isFinite(reminder) || reminder < 0) {
      setError('I giorni di promemoria devono essere un numero da 0 in su.');
      return;
    }
    const values = {
      parentId: form.parentId, title: form.title.trim(), kind: form.kind,
      startsAt: fromDateTimeInputs(form.date, form.time), location: form.location.trim(),
      accompanierId: form.accompanierId || null, responsibleId: form.responsibleId || null,
      reminderDays: Math.round(reminder), notes: form.notes.trim(),
    };
    if (bookingDeadline) {
      await store.completeVisitBooking(bookingDeadline, values);
    } else {
      const now = nowIso();
      const row: Appointment = {
        ...values, id: appointment?.id ?? newId('appointment'), isDemo: 0,
        createdAt: appointment?.createdAt ?? now, updatedAt: now,
      };
      await store.save('appointments', row as unknown as Record<string, unknown>);
      await store.ensureAppointmentDeadline(row);
    }
    onClose();
    onSaved?.();
  }

  return (
    <FormModal
      visible={visible}
      title={bookingDeadline ? 'Segna visita prenotata' : appointment ? 'Modifica visita' : 'Nuova visita'}
      saveLabel={bookingDeadline ? 'Salva prenotazione' : 'Salva'}
      error={error}
      onClose={onClose}
      onSave={() => void save()}
    >
      <SelectField
        label="Genitore" value={form.parentId}
        options={parentOptions(store.data.parents, false)}
        onChange={(v) => set({ parentId: v })}
      />
      <Field label="Titolo" value={form.title} onChangeText={(v) => set({ title: v })} placeholder="Es. Controllo cardiologico" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="Data (AAAA-MM-GG)" value={form.date} onChangeText={(v) => set({ date: v })} placeholder="2026-12-20" />
        </View>
        <View style={{ width: 110 }}>
          <Field label="Ora (HH:MM)" value={form.time} onChangeText={(v) => set({ time: v })} placeholder="10:30" />
        </View>
      </View>
      <Field label="Luogo" value={form.location} onChangeText={(v) => set({ location: v })} placeholder="Es. Ambulatorio, via…" />
      <MoreOptions>
        <SelectField
          label="Tipo" value={form.kind}
          options={['Visita', 'Esame', 'Controllo', 'Altro'].map((v) => ({ label: v, value: v }))}
          onChange={(v) => set({ kind: v })}
        />
        <SelectField
          label="Chi accompagna" value={form.accompanierId}
          options={memberOptions(store.data.members)} onChange={(v) => set({ accompanierId: v })}
        />
        <SelectField
          label="Responsabile promemoria" value={form.responsibleId}
          options={memberOptions(store.data.members)} onChange={(v) => set({ responsibleId: v })}
        />
        <Field
          label="Promemoria giorni prima" value={form.reminderDays}
          onChangeText={(v) => set({ reminderDays: v })} keyboardType="numeric"
        />
        <Field label="Note" value={form.notes} onChangeText={(v) => set({ notes: v })} multiline placeholder="Es. Portare elenco farmaci" />
      </MoreOptions>
    </FormModal>
  );
}

export const deadlineTypeOptions: { label: string; value: string }[] = [
  { label: 'Cosa da fare', value: 'Cosa da fare' },
  { label: 'Visita da prenotare', value: 'Visita da prenotare' },
  { label: 'Farmaco da comprare', value: 'Farmaco da comprare' },
  { label: 'Piano da rinnovare', value: 'Piano da rinnovare' },
  { label: 'Ricetta', value: 'Ricetta' },
  { label: 'Controllo', value: 'Controllo' },
  { label: 'Altro', value: 'Altro' },
];

export function DeadlineFormModal(props: {
  visible: boolean;
  deadline?: Deadline | null;
  initialType?: string;
  initialParentId?: string | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  if (!props.visible) return null;
  return <DeadlineFormModalInner {...props} />;
}

function DeadlineFormModalInner({ visible, deadline, initialType, initialParentId, onClose, onSaved }: {
  visible: boolean;
  deadline?: Deadline | null;
  initialType?: string;
  initialParentId?: string | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const store = useAppStore();
  const firstMember = store.currentMemberId ?? store.data.members[0]?.id ?? '';
  const [form, setForm] = useState(() => (deadline ? {
    type: typeLabel(deadline.type), parentId: deadline.parentId ?? 'family',
    title: deadline.title, date: toDateInput(deadline.dueAt), time: toTimeInput(deadline.dueAt),
    responsibleId: deadline.responsibleId ?? firstMember,
    reminderDays: String(deadline.reminderDays), notes: deadline.notes,
  } : {
    type: initialType ?? 'Cosa da fare',
    parentId: initialParentId ?? 'family',
    title: '', date: toDateInput(),
    time: initialType === 'Visita da prenotare' ? '12:00' : '18:00',
    responsibleId: firstMember,
    reminderDays: String(defaultReminderDays(store)), notes: '',
  }));
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function save() {
    if (!form.title.trim()) {
      setError(form.type === 'Visita da prenotare'
        ? 'Scrivi quale visita bisogna prenotare.'
        : 'Scrivi cosa bisogna fare.');
      return;
    }
    const dtError = dateTimeError(form.date, form.time);
    if (dtError) { setError(dtError); return; }
    const reminder = parseNumber(form.reminderDays, NaN);
    if (!Number.isFinite(reminder) || reminder < 0) {
      setError('I giorni di promemoria devono essere un numero da 0 in su.');
      return;
    }
    const now = nowIso();
    await store.save('deadlines', {
      id: deadline?.id ?? newId('deadline'),
      type: form.type as DeadlineType,
      parentId: form.parentId === 'family' ? null : form.parentId,
      title: form.title.trim(),
      dueAt: fromDateTimeInputs(form.date, form.time),
      responsibleId: form.responsibleId || null,
      reminderDays: Math.round(reminder),
      status: deadline?.status ?? 'Da fare',
      linkedType: deadline?.linkedType ?? null,
      linkedId: deadline?.linkedId ?? null,
      notes: form.notes.trim(), notificationId: null,
      completedAt: deadline?.completedAt ?? null, isDemo: 0,
      createdAt: deadline?.createdAt ?? now, updatedAt: now,
    });
    onClose();
    onSaved?.();
  }

  const title = deadline
    ? 'Modifica'
    : form.type === 'Visita da prenotare' ? 'Visita da prenotare' : 'Nuova cosa da fare';

  return (
    <FormModal visible={visible} title={title} error={error} onClose={onClose} onSave={() => void save()}>
      <SelectField
        label="Riguarda" value={form.parentId}
        options={parentOptions(store.data.parents, false, true)}
        onChange={(v) => set({ parentId: v })}
      />
      <Field
        label={form.type === 'Visita da prenotare' ? 'Visita da prenotare' : 'Cosa bisogna fare'}
        value={form.title} onChangeText={(v) => set({ title: v })}
        placeholder={form.type === 'Visita da prenotare' ? 'Es. Prenotare controllo oculistico' : 'Es. Fare la spesa'}
      />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="Entro il (AAAA-MM-GG)" value={form.date} onChangeText={(v) => set({ date: v })} />
        </View>
        <View style={{ width: 110 }}>
          <Field label="Ora (HH:MM)" value={form.time} onChangeText={(v) => set({ time: v })} />
        </View>
      </View>
      <MoreOptions>
        <SelectField
          label="Tipo" value={form.type} options={deadlineTypeOptions}
          onChange={(v) => set({ type: v })}
        />
        <SelectField
          label="Responsabile" value={form.responsibleId}
          options={memberOptions(store.data.members)} onChange={(v) => set({ responsibleId: v })}
        />
        <Field
          label="Promemoria giorni prima" value={form.reminderDays}
          onChangeText={(v) => set({ reminderDays: v })} keyboardType="numeric"
        />
        <Field label="Note" value={form.notes} onChangeText={(v) => set({ notes: v })} multiline />
      </MoreOptions>
    </FormModal>
  );
}

interface AifaResult {
  name: string; activeIngredient: string; form: string; dosage: string;
  atc: string; aic: string; leafletUrl: string;
}

export function MedicationFormModal(props: {
  visible: boolean;
  medication?: MedicationExt | null;
  initialParentId?: string | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  if (!props.visible) return null;
  return <MedicationFormModalInner {...props} />;
}

function MedicationFormModalInner({ visible, medication, initialParentId, onClose, onSaved }: {
  visible: boolean;
  medication?: MedicationExt | null;
  initialParentId?: string | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const store = useAppStore();
  const alertDays = parseNumber(store.data.settings.medicationAlertDays ?? '', 7);
  const [form, setForm] = useState(() => (medication ? {
    parentId: medication.parentId, name: medication.name,
    activeIngredient: medication.activeIngredient ?? '', dose: medication.dose,
    schedule: medication.schedule, stock: String(medication.stock),
    stockUnit: medication.stockUnit, lowThreshold: String(medication.lowThreshold),
    purchaseQuantity: String(medication.purchaseQuantity), notes: medication.notes,
    active: medication.active === 1, packageInfo: medication.packageInfo ?? '',
    aic: medication.aic ?? '', atc: medication.atc ?? '',
    leafletUrl: medication.leafletUrl ?? '',
  } : {
    parentId: initialParentId ?? store.data.parents[0]?.id ?? '', name: '',
    activeIngredient: '', dose: '', schedule: '', stock: '0',
    stockUnit: 'compresse', lowThreshold: String(Math.max(0, Math.round(alertDays))),
    purchaseQuantity: '30', notes: '', active: true,
    packageInfo: '', aic: '', atc: '', leafletUrl: '',
  }));
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AifaResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  function runSearch() {
    const q = query.trim();
    if (q.length < 3) {
      setError('Per cercare nell’elenco AIFA scrivi almeno 3 lettere del nome o del principio attivo.');
      return;
    }
    setError(null);
    try {
      setResults(searchAifa(q) as AifaResult[]);
    } catch {
      setResults([]);
    }
    setSearched(true);
  }

  function pick(result: AifaResult) {
    set({
      name: result.name,
      activeIngredient: result.activeIngredient,
      dose: result.dosage || form.dose,
      packageInfo: result.form,
      aic: result.aic, atc: result.atc, leafletUrl: result.leafletUrl,
    });
    setResults([]);
    setSearched(false);
  }

  async function save() {
    if (!form.parentId) { setError('Scegli prima il genitore.'); return; }
    if (!form.name.trim()) { setError('Scrivi il nome del farmaco, oppure sceglilo dalla ricerca AIFA.'); return; }
    const stock = parseNumber(form.stock, NaN);
    const low = parseNumber(form.lowThreshold, NaN);
    const purchase = parseNumber(form.purchaseQuantity, NaN);
    if (!Number.isFinite(stock) || stock < 0) { setError('La scorta deve essere un numero da 0 in su: controllala sulla confezione.'); return; }
    if (!Number.isFinite(low) || low < 0) { setError('La soglia di avviso scorta deve essere un numero da 0 in su.'); return; }
    if (!Number.isFinite(purchase) || purchase < 0) { setError('La quantità di un acquisto deve essere un numero da 0 in su.'); return; }
    const now = nowIso();
    const row: MedicationExt = {
      id: medication?.id ?? newId('medication'), parentId: form.parentId,
      name: form.name.trim(), activeIngredient: form.activeIngredient.trim(),
      dose: form.dose.trim(), schedule: form.schedule.trim(),
      stock, stockUnit: form.stockUnit.trim() || 'unità',
      lowThreshold: low, purchaseQuantity: purchase,
      notes: form.notes.trim(), active: form.active ? 1 : 0,
      packageInfo: form.packageInfo.trim(), aic: form.aic.trim(), atc: form.atc.trim(),
      leafletUrl: form.leafletUrl.trim(),
      lastPurchasedAt: medication?.lastPurchasedAt ?? null, isDemo: 0,
      createdAt: medication?.createdAt ?? now, updatedAt: now,
    };
    await store.save('medications', row as unknown as Record<string, unknown>);
    await store.ensureMedicationDeadline(row);
    onClose();
    onSaved?.();
  }

  return (
    <FormModal
      visible={visible}
      title={medication ? 'Modifica farmaco' : 'Nuovo farmaco'}
      error={error}
      onClose={onClose}
      onSave={() => void save()}
    >
      <SelectField
        label="Genitore" value={form.parentId}
        options={parentOptions(store.data.parents, false)}
        onChange={(v) => set({ parentId: v })}
      />
      <Card tone="soft">
        <Body>Cerca nell’elenco farmaci AIFA</Body>
        <Small>{AIFA_NOTE}</Small>
        <Field
          label="Nome o principio attivo" value={query} onChangeText={setQuery}
          placeholder="Es. paracetamolo"
        />
        <Button label="Cerca in AIFA" kind="secondary" small onPress={runSearch} />
        {searched && results.length === 0 ? (
          <Small>Nessun risultato nell’indice ridotto: puoi inserire il farmaco a mano qui sotto.</Small>
        ) : null}
        {results.map((result, index) => (
          <Pressable
            key={`${result.aic}-${index}`}
            accessibilityRole="button"
            accessibilityLabel={`Scegli ${result.name}`}
            onPress={() => pick(result)}
            style={{
              borderWidth: 1, borderColor: colors.line, borderRadius: 12,
              backgroundColor: '#fff', padding: 11, gap: 2,
            }}
          >
            <Text style={[styles.body, { fontWeight: '700' }]}>{result.name}</Text>
            <Small>
              {[result.activeIngredient, result.dosage, result.form].filter(Boolean).join(' · ')}
            </Small>
          </Pressable>
        ))}
      </Card>
      <Field label="Nome del farmaco" value={form.name} onChangeText={(v) => set({ name: v })} placeholder="Come sulla confezione" />
      <Field
        label="Dose (da confermare)" value={form.dose} onChangeText={(v) => set({ dose: v })}
        placeholder="Es. 1 compressa da 500 mg"
        hint="La ricerca AIFA compila una proposta: verifica dose e orari sulla prescrizione."
      />
      <Field label="Orari" value={form.schedule} onChangeText={(v) => set({ schedule: v })} placeholder="Es. Mattina e sera, oppure 08:00 e 20:00" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Scorta attuale (da confermare)" value={form.stock}
            onChangeText={(v) => set({ stock: v })} keyboardType="numeric"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Unità" value={form.stockUnit} onChangeText={(v) => set({ stockUnit: v })} />
        </View>
      </View>
      <MoreOptions>
        <Field label="Principio attivo" value={form.activeIngredient} onChangeText={(v) => set({ activeIngredient: v })} />
        <Field
          label="Avvisa quando la scorta scende a" value={form.lowThreshold}
          onChangeText={(v) => set({ lowThreshold: v })} keyboardType="numeric"
        />
        <Field
          label="Quantità di un acquisto" value={form.purchaseQuantity}
          onChangeText={(v) => set({ purchaseQuantity: v })} keyboardType="numeric"
        />
        <Field label="Confezione / forma" value={form.packageInfo} onChangeText={(v) => set({ packageInfo: v })} />
        {form.leafletUrl ? (
          <Button
            label="Apri foglietto illustrativo AIFA" kind="secondary" small
            onPress={() => void Linking.openURL(form.leafletUrl)}
          />
        ) : null}
        <Field label="Note" value={form.notes} onChangeText={(v) => set({ notes: v })} multiline />
        <Toggle label="Farmaco in uso" value={form.active} onChange={(v) => set({ active: v })} />
      </MoreOptions>
    </FormModal>
  );
}
