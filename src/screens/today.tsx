import React, { useMemo, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  AppointmentFormModal, DeadlineFormModal, DeadlineRow, MedicationFormModal,
  NoteFormModal, UndoToast, cleanName, parentOptions, useAppStore, useConfirm,
} from '../components/common';
import {
  Badge, Body, Button, Card, ChipRow, Empty, Screen, Segmented, Small, colors, styles,
} from '../components/ui';
import type { Appointment, Deadline, Medication } from '../lib/types';
import { daysUntil, formatDateTime, urgencyLabel } from '../lib/utils';

type Segment = 'attenzione' | 'cose';
type AddKind = 'nota' | 'visita' | 'da-prenotare' | 'farmaco' | 'cosa';

const addOptions: { kind: AddKind; label: string; hint: string }[] = [
  { kind: 'nota', label: 'Nota nel diario', hint: 'Cosa è successo oggi' },
  { kind: 'visita', label: 'Visita', hint: 'Già prenotata, con data e ora' },
  { kind: 'da-prenotare', label: 'Visita da prenotare', hint: 'Da prenotare entro una data' },
  { kind: 'farmaco', label: 'Farmaco', hint: 'Con ricerca AIFA o a mano' },
  { kind: 'cosa', label: 'Cosa da fare', hint: 'Attività con scadenza e responsabile' },
];

function isTask(deadline: Deadline): boolean {
  return deadline.type === 'Cosa da fare' || deadline.type === 'Attività';
}

/** Orari di assunzione ricavati dal testo libero (HH:MM o mattina/sera…). */
function scheduleTimes(schedule: string): { hour: number; minute: number }[] {
  const times: { hour: number; minute: number }[] = [];
  const explicit = schedule.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g) ?? [];
  for (const match of explicit) {
    const [hour, minute] = match.split(':').map(Number);
    times.push({ hour, minute });
  }
  if (times.length > 0) return times;
  const text = schedule.toLowerCase();
  if (/mattina|colazione/.test(text)) times.push({ hour: 8, minute: 0 });
  if (/mezzogiorno|pranzo/.test(text)) times.push({ hour: 13, minute: 0 });
  if (/pomeriggio/.test(text)) times.push({ hour: 16, minute: 0 });
  if (/sera|cena/.test(text)) times.push({ hour: 20, minute: 0 });
  if (/notte|dormire/.test(text)) times.push({ hour: 22, minute: 0 });
  return times;
}

interface NextDose { medication: Medication; at: Date }

function nextDoseFor(medications: Medication[]): NextDose | null {
  const now = new Date();
  let best: NextDose | null = null;
  for (const medication of medications) {
    if (medication.active !== 1) continue;
    for (const time of scheduleTimes(medication.schedule)) {
      const at = new Date(now);
      at.setHours(time.hour, time.minute, 0, 0);
      if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
      if (!best || at.getTime() < best.at.getTime()) best = { medication, at };
    }
  }
  return best;
}

export function TodayScreen() {
  const store = useAppStore();
  const { confirmModal } = useConfirm();
  const [filter, setFilter] = useState('all');
  const [segment, setSegment] = useState<Segment>('attenzione');
  const [addMenuVisible, setAddMenuVisible] = useState(false);
  const [addKind, setAddKind] = useState<AddKind | null>(null);
  const [editingDeadline, setEditingDeadline] = useState<Deadline | null>(null);
  const [bookingDeadline, setBookingDeadline] = useState<Deadline | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [expandedVisitId, setExpandedVisitId] = useState<string | null>(null);

  const hasDemo = store.data.parents.some((p) => p.isDemo)
    || store.data.deadlines.some((d) => d.isDemo)
    || store.data.medications.some((m) => m.isDemo);
  const filterParent = store.data.parents.find((p) => p.id === filter);
  const matches = (parentId?: string | null) => filter === 'all' || parentId === filter;

  const openDeadlines = useMemo(
    () => store.data.deadlines
      .filter((d) => d.status === 'Da fare' && matches(d.parentId))
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.data.deadlines, filter],
  );

  // Richiede attenzione: scadute, di oggi e di domani (le cose da fare
  // future stanno nel loro segmento; le altre scadenze future in Famiglia).
  const attentionDeadlines = openDeadlines.filter((d) => daysUntil(d.dueAt) <= 1);
  const taskDeadlines = openDeadlines.filter(isTask);
  const laterCount = openDeadlines.filter((d) => daysUntil(d.dueAt) > 1 && !isTask(d)).length;

  // Visite di oggi/domani, senza duplicare quelle già rappresentate dalla
  // scadenza collegata aperta.
  const linkedAppointmentIds = new Set(
    store.data.deadlines
      .filter((d) => d.status === 'Da fare' && d.linkedType === 'appointment' && d.linkedId)
      .map((d) => d.linkedId as string),
  );
  const visits = store.data.appointments
    .filter((a) => matches(a.parentId)
      && daysUntil(a.startsAt) >= 0 && daysUntil(a.startsAt) <= 1
      && !linkedAppointmentIds.has(a.id))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  // Prossima dose per genitore (rispetta il filtro).
  const nextDoses = store.data.parents
    .filter((p) => matches(p.id))
    .map((parent) => ({
      parent,
      dose: nextDoseFor(store.data.medications.filter((m) => m.parentId === parent.id)),
    }))
    .filter((entry): entry is { parent: typeof entry.parent; dose: NextDose } => entry.dose !== null);

  const attentionCount = attentionDeadlines.length + visits.length + nextDoses.length;

  function openAdd(kind: AddKind) {
    setAddMenuVisible(false);
    setAddKind(kind);
  }

  const initialParentId = filter !== 'all' ? filter : null;

  return (
    <Screen
      title="Oggi"
      action={<Button label="+ Aggiungi" small onPress={() => setAddMenuVisible(true)} />}
    >
      {hasDemo ? (
        <View style={[styles.row, { backgroundColor: colors.warn, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }]}>
          <Badge label="Dati di esempio" tone="warn" />
          <Text style={[styles.small, { flex: 1 }]}>
            Servono per provare l’app: modificali in Famiglia o parti da zero in Impostazioni.
          </Text>
        </View>
      ) : null}

      <ChipRow options={parentOptions(store.data.parents)} value={filter} onChange={setFilter} />
      {filterParent ? (
        <View style={styles.row}>
          <Badge label={`Solo ${cleanName(filterParent.name)}`} tone="primary" />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mostra tutti, rimuovi filtro"
            onPress={() => setFilter('all')}
            style={{ minHeight: 40, justifyContent: 'center' }}
          >
            <Text style={{ color: colors.primaryDark, fontWeight: '700', fontSize: 15 }}>
              ✕ Mostra tutti
            </Text>
          </Pressable>
        </View>
      ) : null}

      <Segmented
        options={[
          { label: `Richiede attenzione (${attentionCount})`, value: 'attenzione' },
          { label: `Cose da fare (${taskDeadlines.length})`, value: 'cose' },
        ]}
        value={segment}
        onChange={setSegment}
      />

      {segment === 'attenzione' ? (
        <>
          {attentionCount === 0 ? (
            <Empty text="Niente richiede attenzione tra oggi e domani. Ottimo." />
          ) : null}
          {attentionDeadlines.map((deadline) => (
            <DeadlineRow
              key={deadline.id}
              deadline={deadline}
              onEdit={setEditingDeadline}
              onDelete={(d) => void store.remove('deadlines', d.id)}
              onBookVisit={setBookingDeadline}
            />
          ))}
          {visits.map((visit) => {
            const expanded = expandedVisitId === visit.id;
            return (
              <Card key={visit.id}>
                <View style={{ gap: 3 }}>
                  <Text style={[styles.body, { fontWeight: '700' }]}>{visit.title}</Text>
                  <Small>{urgencyLabel(visit.startsAt)} · {formatDateTime(visit.startsAt)}</Small>
                  <View style={styles.row}>
                    <Badge label={cleanName(store.parentName(visit.parentId))} />
                    <Badge label={visit.kind} tone="warn" />
                    {visit.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  onPress={() => setExpandedVisitId(expanded ? null : visit.id)}
                  style={{ minHeight: 40, justifyContent: 'center' }}
                >
                  <Text style={{ color: colors.primaryDark, fontWeight: '700', fontSize: 15 }}>
                    {expanded ? '▾ Dettagli' : '▸ Dettagli'}
                  </Text>
                </Pressable>
                {expanded ? (
                  <View style={{ gap: 8 }}>
                    <Small>
                      {visit.location ? `${visit.location} · ` : ''}
                      Accompagna: {cleanName(store.memberName(visit.accompanierId))}
                    </Small>
                    {visit.notes ? <Body muted>{visit.notes}</Body> : null}
                    <View style={styles.row}>
                      <View style={{ flex: 1 }}>
                        <Button label="Modifica" kind="secondary" small onPress={() => setEditingAppointment(visit)} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Button
                          label="Apri in Famiglia" kind="ghost" small
                          onPress={() => router.push(`/famiglia?sezione=visite&genitore=${visit.parentId}&t=${Date.now()}`)}
                        />
                      </View>
                    </View>
                  </View>
                ) : null}
              </Card>
            );
          })}
          {nextDoses.map(({ parent, dose }) => (
            <Pressable
              key={parent.id}
              accessibilityRole="button"
              accessibilityLabel={`Prossima dose di ${cleanName(parent.name)}: ${dose.medication.name}. Apri i farmaci`}
              onPress={() => router.push(`/famiglia?sezione=farmaci&genitore=${parent.id}&t=${Date.now()}`)}
            >
              <Card tone="soft">
                <View style={{ gap: 3 }}>
                  <Text style={[styles.body, { fontWeight: '700' }]}>
                    Prossima dose: {dose.medication.name}
                    {dose.medication.dose ? ` · ${dose.medication.dose}` : ''}
                  </Text>
                  <Small>
                    {urgencyLabel(dose.at.toISOString())} ·{' '}
                    {dose.at.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                    {' '}· Scorta: {dose.medication.stock} {dose.medication.stockUnit}
                  </Small>
                  <View style={styles.row}>
                    <Badge label={cleanName(parent.name)} />
                    <Badge label="Farmaco" />
                  </View>
                </View>
              </Card>
            </Pressable>
          ))}
          {laterCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/famiglia')}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={{ color: colors.primaryDark, fontWeight: '700', fontSize: 15 }}>
                Altre {laterCount} {laterCount === 1 ? 'scadenza' : 'scadenze'} in arrivo, oltre domani ›
              </Text>
            </Pressable>
          ) : null}
        </>
      ) : (
        <>
          {taskDeadlines.length === 0 ? (
            <Empty
              text="Nessuna cosa da fare aperta."
              actionLabel="+ Aggiungi cosa da fare"
              onAction={() => openAdd('cosa')}
            />
          ) : taskDeadlines.map((deadline) => (
            <DeadlineRow
              key={deadline.id}
              deadline={deadline}
              onEdit={setEditingDeadline}
              onDelete={(d) => void store.remove('deadlines', d.id)}
              onBookVisit={setBookingDeadline}
            />
          ))}
        </>
      )}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button
            label="Diario" kind="secondary"
            onPress={() => router.push(`/famiglia?sezione=diario&t=${Date.now()}`)}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Scrivi nota" kind="secondary" onPress={() => openAdd('nota')} />
        </View>
      </View>

      <Modal
        visible={addMenuVisible} transparent animationType="fade"
        onRequestClose={() => setAddMenuVisible(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(33,49,43,0.45)', justifyContent: 'flex-end' }}
          onPress={() => setAddMenuVisible(false)}
        >
          <View style={{
            backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20,
            padding: 18, gap: 6, paddingBottom: 30,
          }}>
            <Text style={styles.modalTitle}>Aggiungi</Text>
            {addOptions.map((option) => (
              <Pressable
                key={option.kind}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                onPress={() => openAdd(option.kind)}
                style={{ minHeight: 56, justifyContent: 'center', gap: 1 }}
              >
                <Text style={[styles.body, { fontWeight: '700' }]}>{option.label}</Text>
                <Small>{option.hint}</Small>
              </Pressable>
            ))}
            <Button label="Annulla" kind="ghost" onPress={() => setAddMenuVisible(false)} />
          </View>
        </Pressable>
      </Modal>

      <NoteFormModal
        visible={addKind === 'nota'}
        initialParentId={initialParentId}
        onClose={() => setAddKind(null)}
      />
      <AppointmentFormModal
        visible={addKind === 'visita'}
        initialParentId={initialParentId}
        onClose={() => setAddKind(null)}
      />
      <DeadlineFormModal
        visible={addKind === 'da-prenotare' || addKind === 'cosa'}
        initialType={addKind === 'da-prenotare' ? 'Visita da prenotare' : 'Cosa da fare'}
        initialParentId={initialParentId}
        onClose={() => setAddKind(null)}
      />
      <MedicationFormModal
        visible={addKind === 'farmaco'}
        initialParentId={initialParentId}
        onClose={() => setAddKind(null)}
      />
      <DeadlineFormModal
        visible={editingDeadline !== null}
        deadline={editingDeadline}
        onClose={() => setEditingDeadline(null)}
      />
      <AppointmentFormModal
        visible={bookingDeadline !== null}
        bookingDeadline={bookingDeadline}
        onClose={() => setBookingDeadline(null)}
      />
      <AppointmentFormModal
        visible={editingAppointment !== null}
        appointment={editingAppointment}
        onClose={() => setEditingAppointment(null)}
      />
      {confirmModal}
      <UndoToast />
    </Screen>
  );
}
