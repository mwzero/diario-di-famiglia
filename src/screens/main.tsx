import React, { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { router } from 'expo-router';
import { DeadlineCard, SelectField, confirmDelete, parentOptions } from '../components/common';
import {
  Badge, Body, Button, Card, ChipRow, Empty, Field, FormModal, Screen,
  SectionTitle, Small, Toggle, styles,
} from '../components/ui';
import { newId, nowIso } from '../lib/db';
import { useStore } from '../lib/store';
import type { Appointment, Deadline, DiaryNote, Member } from '../lib/types';
import {
  daysUntil, formatDateTime, fromDateTimeInputs, parseNumber, toDateInput, toTimeInput,
} from '../lib/utils';

function matchesParent(filter: string, parentId?: string | null) {
  return filter === 'all' || parentId === filter;
}

export function TodayScreen() {
  const store = useStore();
  const [filter, setFilter] = useState('all');
  const appointments = store.data.appointments
    .filter((a) => matchesParent(filter, a.parentId) && daysUntil(a.startsAt) >= 0 && daysUntil(a.startsAt) <= 1)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const deadlines = store.data.deadlines
    .filter((d) => d.status === 'Da fare' && matchesParent(filter, d.parentId))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const myTasks = deadlines.filter((d) => d.responsibleId === store.currentMemberId);
  const notes = store.data.notes
    .filter((n) => filter === 'all' || n.parentId === filter)
    .slice(0, 4);
  const hasDemo = store.data.parents.some((p) => p.isDemo) || store.data.deadlines.some((d) => d.isDemo);

  return (
    <Screen
      title="Oggi"
      subtitle="Tutto in un unico posto, senza mescolare Mamma e Papà."
      action={<Button label="Famiglia" kind="secondary" onPress={() => router.push('/impostazioni')} />}
    >
      {hasDemo ? (
        <Card tone="warn">
          <Body><Badge label="Dati di esempio" tone="warn" /></Body>
          <Body muted>Questi dati servono per provare l’app. In Famiglia e impostazioni puoi modificarli o partire da zero.</Body>
        </Card>
      ) : null}
      <ChipRow options={parentOptions(store.data.parents)} value={filter} onChange={setFilter} />

      <SectionTitle>Appuntamenti di oggi e domani</SectionTitle>
      {appointments.length === 0 ? <Empty text="Nessun appuntamento tra oggi e domani." /> : appointments.map((a) => (
        <Card key={a.id}>
          <View style={styles.row}><Badge label={store.parentName(a.parentId)} /><Badge label={a.kind} tone="warn" /></View>
          <Body>{a.title}</Body>
          <Small>{formatDateTime(a.startsAt)}{a.location ? ` · ${a.location}` : ''} · Accompagna: {store.memberName(a.accompanierId)}</Small>
          {a.notes ? <Body muted>{a.notes}</Body> : null}
        </Card>
      ))}

      <SectionTitle>Scadenze</SectionTitle>
      {deadlines.length === 0 ? <Empty text="Nessuna scadenza aperta. Ottimo." /> : deadlines.slice(0, 8).map((d) => (
        <DeadlineCard key={d.id} deadline={d} />
      ))}

      <SectionTitle>Assegnate a me</SectionTitle>
      {myTasks.length === 0 ? <Empty text="Non hai attività o scadenze assegnate." /> : myTasks.map((d) => (
        <DeadlineCard key={`mine-${d.id}`} deadline={d} />
      ))}

      <SectionTitle>Ultime note</SectionTitle>
      {notes.length === 0 ? <Empty text="Ancora nessuna nota nel diario." /> : notes.map((n) => (
        <Card key={n.id}>
          <Body>{n.title}</Body>
          <Small>{store.parentName(n.parentId)} · {store.memberName(n.authorId)} · {formatDateTime(n.createdAt)}</Small>
          <Body muted>{n.body}</Body>
        </Card>
      ))}
    </Screen>
  );
}

export function DiaryScreen() {
  const store = useStore();
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState<DiaryNote | null>(null);
  const [visible, setVisible] = useState(false);
  const [parentId, setParentId] = useState('family');
  const [authorId, setAuthorId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const notes = store.data.notes.filter((n) => filter === 'all' || n.parentId === filter || (filter === 'family' && !n.parentId));

  function open(note?: DiaryNote) {
    setEditing(note ?? null);
    setParentId(note?.parentId ?? 'family');
    setAuthorId(note?.authorId ?? store.currentMemberId ?? store.data.members[0]?.id ?? '');
    setTitle(note?.title ?? '');
    setBody(note?.body ?? '');
    setVisible(true);
  }

  async function save() {
    if (!title.trim()) { Alert.alert('Titolo mancante', 'Scrivi un titolo breve.'); return; }
    const now = nowIso();
    await store.save('diary_notes', {
      id: editing?.id ?? newId('note'),
      parentId: parentId === 'family' ? null : parentId,
      authorId: authorId || null,
      title: title.trim(), body: body.trim(), isDemo: 0,
      createdAt: editing?.createdAt ?? now, updatedAt: now,
    });
    setVisible(false);
  }

  return (
    <Screen title="Diario" subtitle="Note datate e firmate, al posto delle chat sparse.">
      <ChipRow
        options={[...parentOptions(store.data.parents), { label: 'Famiglia', value: 'family' }]}
        value={filter} onChange={setFilter}
      />
      <Button label="Aggiungi nota" onPress={() => open()} />
      {notes.length === 0 ? <Empty text="Nessuna nota in questa vista." /> : notes.map((n) => (
        <Card key={n.id}>
          <View style={styles.row}>
            <Badge label={store.parentName(n.parentId)} />
            {n.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
          </View>
          <Body>{n.title}</Body>
          <Small>{store.memberName(n.authorId)} · {formatDateTime(n.createdAt)}</Small>
          {n.body ? <Body muted>{n.body}</Body> : null}
          <View style={styles.row}>
            <View style={{ flex: 1 }}><Button label="Modifica" kind="ghost" onPress={() => open(n)} /></View>
            <View style={{ flex: 1 }}><Button label="Elimina" kind="ghost" onPress={() => confirmDelete(n.title, () => void store.remove('diary_notes', n.id))} /></View>
          </View>
        </Card>
      ))}
      <FormModal visible={visible} title={editing ? 'Modifica nota' : 'Nuova nota'} onClose={() => setVisible(false)} onSave={() => void save()}>
        <SelectField label="Riguarda" value={parentId} options={parentOptions(store.data.parents, false, true)} onChange={setParentId} />
        <SelectField
          label="Firmata da" value={authorId}
          options={store.data.members.map((m) => ({ label: m.name, value: m.id }))}
          onChange={setAuthorId}
        />
        <Field label="Titolo" value={title} onChangeText={setTitle} placeholder="Es. Ha dormito bene" />
        <Field label="Nota" value={body} onChangeText={setBody} multiline placeholder="Scrivi cosa è successo…" />
      </FormModal>
    </Screen>
  );
}

interface AppointmentForm {
  id?: string; parentId: string; title: string; kind: string; date: string; time: string;
  location: string; accompanierId: string; responsibleId: string; reminderDays: string; notes: string;
}

interface DeadlineForm {
  id?: string; type: string; parentId: string; title: string; date: string; time: string;
  responsibleId: string; reminderDays: string; notes: string;
  linkedType?: string | null; linkedId?: string | null;
}

export function AgendaScreen() {
  const store = useStore();
  const [filter, setFilter] = useState('all');
  const [view, setView] = useState<'appuntamenti' | 'scadenze'>('appuntamenti');
  const [apptVisible, setApptVisible] = useState(false);
  const [deadlineVisible, setDeadlineVisible] = useState(false);
  const [booking, setBooking] = useState<Deadline | null>(null);
  const firstParent = store.data.parents[0]?.id ?? '';
  const firstMember = store.currentMemberId ?? store.data.members[0]?.id ?? '';
  const [appt, setAppt] = useState<AppointmentForm>({
    parentId: firstParent, title: '', kind: 'Visita', date: toDateInput(), time: '10:00',
    location: '', accompanierId: firstMember, responsibleId: firstMember, reminderDays: '1', notes: '',
  });
  const [deadlineForm, setDeadlineForm] = useState<DeadlineForm>({
    type: 'Visita da prenotare', parentId: firstParent, title: '', date: toDateInput(), time: '12:00',
    responsibleId: firstMember, reminderDays: '2', notes: '',
  });

  const appointments = useMemo(() => store.data.appointments
    .filter((a) => matchesParent(filter, a.parentId))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [store.data.appointments, filter]);
  const deadlines = useMemo(() => store.data.deadlines
    .filter((d) => matchesParent(filter, d.parentId))
    .sort((a, b) => a.status.localeCompare(b.status) || a.dueAt.localeCompare(b.dueAt)), [store.data.deadlines, filter]);

  function openAppointment(a?: Appointment) {
    setAppt(a ? {
      id: a.id, parentId: a.parentId, title: a.title, kind: a.kind,
      date: toDateInput(a.startsAt), time: toTimeInput(a.startsAt), location: a.location,
      accompanierId: a.accompanierId ?? firstMember, responsibleId: a.responsibleId ?? firstMember,
      reminderDays: String(a.reminderDays), notes: a.notes,
    } : {
      parentId: filter !== 'all' ? filter : firstParent, title: '', kind: 'Visita',
      date: toDateInput(), time: '10:00', location: '', accompanierId: firstMember,
      responsibleId: firstMember, reminderDays: '1', notes: '',
    });
    setApptVisible(true);
  }

  async function saveAppointment() {
    if (!appt.title.trim() || !appt.parentId) { Alert.alert('Dati mancanti', 'Servono genitore e titolo.'); return; }
    const now = nowIso();
    const existing = store.data.appointments.find((a) => a.id === appt.id);
    const appointment: Appointment = {
      id: appt.id ?? newId('appointment'), parentId: appt.parentId, title: appt.title.trim(),
      kind: appt.kind, startsAt: fromDateTimeInputs(appt.date, appt.time), location: appt.location.trim(),
      accompanierId: appt.accompanierId || null, responsibleId: appt.responsibleId || null,
      reminderDays: Math.max(0, parseNumber(appt.reminderDays, 1)), notes: appt.notes.trim(),
      isDemo: 0, createdAt: existing?.createdAt ?? now, updatedAt: now,
    };
    await store.save('appointments', appointment as unknown as Record<string, unknown>);
    await store.ensureAppointmentDeadline(appointment);
    setApptVisible(false);
  }

  function openDeadline(d?: Deadline) {
    setDeadlineForm(d ? {
      id: d.id, type: d.type, parentId: d.parentId ?? 'family', title: d.title,
      date: toDateInput(d.dueAt), time: toTimeInput(d.dueAt),
      responsibleId: d.responsibleId ?? firstMember, reminderDays: String(d.reminderDays),
      notes: d.notes, linkedType: d.linkedType, linkedId: d.linkedId,
    } : {
      type: 'Visita da prenotare', parentId: filter !== 'all' ? filter : firstParent,
      title: '', date: toDateInput(), time: '12:00', responsibleId: firstMember,
      reminderDays: '2', notes: '',
    });
    setDeadlineVisible(true);
  }

  async function saveDeadline() {
    if (!deadlineForm.title.trim()) { Alert.alert('Titolo mancante', 'Scrivi cosa bisogna fare.'); return; }
    const now = nowIso();
    const existing = store.data.deadlines.find((d) => d.id === deadlineForm.id);
    await store.save('deadlines', {
      id: deadlineForm.id ?? newId('deadline'), type: deadlineForm.type,
      parentId: deadlineForm.parentId === 'family' ? null : deadlineForm.parentId,
      title: deadlineForm.title.trim(), dueAt: fromDateTimeInputs(deadlineForm.date, deadlineForm.time),
      responsibleId: deadlineForm.responsibleId || null,
      reminderDays: Math.max(0, parseNumber(deadlineForm.reminderDays, 1)),
      status: existing?.status ?? 'Da fare', linkedType: deadlineForm.linkedType ?? null,
      linkedId: deadlineForm.linkedId ?? null, notes: deadlineForm.notes.trim(),
      notificationId: null, completedAt: existing?.completedAt ?? null, isDemo: 0,
      createdAt: existing?.createdAt ?? now, updatedAt: now,
    });
    setDeadlineVisible(false);
  }

  function openBooking(d: Deadline) {
    setBooking(d);
    setAppt({
      parentId: d.parentId ?? firstParent, title: d.title.replace(/^Prenotare\s+/i, ''),
      kind: 'Visita', date: toDateInput(), time: '10:00', location: '',
      accompanierId: d.responsibleId ?? firstMember, responsibleId: d.responsibleId ?? firstMember,
      reminderDays: '1', notes: d.notes,
    });
    setApptVisible(true);
  }

  async function saveBookingOrAppointment() {
    if (booking) {
      if (!appt.title.trim() || !appt.parentId) { Alert.alert('Dati mancanti', 'Servono genitore e titolo.'); return; }
      await store.completeVisitBooking(booking, {
        parentId: appt.parentId, title: appt.title.trim(), kind: appt.kind,
        startsAt: fromDateTimeInputs(appt.date, appt.time), location: appt.location.trim(),
        accompanierId: appt.accompanierId || null, responsibleId: appt.responsibleId || null,
        reminderDays: Math.max(0, parseNumber(appt.reminderDays, 1)), notes: appt.notes.trim(),
      });
      setBooking(null);
      setApptVisible(false);
    } else {
      await saveAppointment();
    }
  }

  return (
    <Screen title="Agenda" subtitle="Visite prenotate e cose da prenotare entro una data.">
      <ChipRow options={parentOptions(store.data.parents)} value={filter} onChange={setFilter} />
      <ChipRow
        options={[{ label: 'Appuntamenti', value: 'appuntamenti' }, { label: 'Scadenze', value: 'scadenze' }]}
        value={view} onChange={setView}
      />
      {view === 'appuntamenti' ? (
        <>
          <Button label="Aggiungi appuntamento" onPress={() => openAppointment()} />
          {appointments.length === 0 ? <Empty text="Nessun appuntamento." /> : appointments.map((a) => (
            <Card key={a.id}>
              <View style={styles.row}><Badge label={store.parentName(a.parentId)} /><Badge label={a.kind} tone="warn" />{a.isDemo ? <Badge label="Esempio" /> : null}</View>
              <Body>{a.title}</Body>
              <Small>{formatDateTime(a.startsAt)}{a.location ? ` · ${a.location}` : ''}</Small>
              <Small>Accompagna: {store.memberName(a.accompanierId)} · Promemoria {a.reminderDays} giorni prima</Small>
              {a.notes ? <Body muted>{a.notes}</Body> : null}
              <View style={styles.row}>
                <View style={{ flex: 1 }}><Button label="Modifica" kind="ghost" onPress={() => openAppointment(a)} /></View>
                <View style={{ flex: 1 }}><Button label="Elimina" kind="ghost" onPress={() => confirmDelete(a.title, () => void store.remove('appointments', a.id))} /></View>
              </View>
            </Card>
          ))}
        </>
      ) : (
        <>
          <Button label="Aggiungi scadenza" onPress={() => openDeadline()} />
          {deadlines.length === 0 ? <Empty text="Nessuna scadenza." /> : deadlines.map((d) => (
            <DeadlineCard
              key={d.id} deadline={d}
              onEdit={openDeadline}
              onDelete={(item) => void store.remove('deadlines', item.id)}
              onBookVisit={openBooking}
            />
          ))}
        </>
      )}

      <FormModal
        visible={apptVisible}
        title={booking ? 'Visita prenotata' : appt.id ? 'Modifica appuntamento' : 'Nuovo appuntamento'}
        saveLabel={booking ? 'Salva prenotazione' : 'Salva'}
        onClose={() => { setApptVisible(false); setBooking(null); }}
        onSave={() => void saveBookingOrAppointment()}
      >
        <SelectField label="Genitore" value={appt.parentId} options={parentOptions(store.data.parents, false)} onChange={(v) => setAppt({ ...appt, parentId: v })} />
        <Field label="Titolo" value={appt.title} onChangeText={(v) => setAppt({ ...appt, title: v })} />
        <SelectField label="Tipo" value={appt.kind} options={['Visita', 'Esame', 'Controllo', 'Altro'].map((v) => ({ label: v, value: v }))} onChange={(v) => setAppt({ ...appt, kind: v })} />
        <Field label="Data (AAAA-MM-GG)" value={appt.date} onChangeText={(v) => setAppt({ ...appt, date: v })} placeholder="2026-12-20" />
        <Field label="Ora (HH:MM)" value={appt.time} onChangeText={(v) => setAppt({ ...appt, time: v })} placeholder="10:30" />
        <Field label="Luogo" value={appt.location} onChangeText={(v) => setAppt({ ...appt, location: v })} />
        <SelectField label="Chi accompagna" value={appt.accompanierId} options={store.data.members.map((m) => ({ label: m.name, value: m.id }))} onChange={(v) => setAppt({ ...appt, accompanierId: v })} />
        <SelectField label="Responsabile promemoria" value={appt.responsibleId} options={store.data.members.map((m) => ({ label: m.name, value: m.id }))} onChange={(v) => setAppt({ ...appt, responsibleId: v })} />
        <Field label="Promemoria giorni prima" value={appt.reminderDays} onChangeText={(v) => setAppt({ ...appt, reminderDays: v })} keyboardType="numeric" />
        <Field label="Note" value={appt.notes} onChangeText={(v) => setAppt({ ...appt, notes: v })} multiline />
      </FormModal>

      <FormModal
        visible={deadlineVisible}
        title={deadlineForm.id ? 'Modifica scadenza' : 'Nuova scadenza'}
        onClose={() => setDeadlineVisible(false)}
        onSave={() => void saveDeadline()}
      >
        <SelectField
          label="Tipo" value={deadlineForm.type}
          options={['Visita da prenotare', 'Ricetta', 'Controllo', 'Attività', 'Altro'].map((v) => ({ label: v, value: v }))}
          onChange={(v) => setDeadlineForm({ ...deadlineForm, type: v })}
        />
        <SelectField label="Riguarda" value={deadlineForm.parentId} options={parentOptions(store.data.parents, false, true)} onChange={(v) => setDeadlineForm({ ...deadlineForm, parentId: v })} />
        <Field label="Cosa bisogna fare" value={deadlineForm.title} onChangeText={(v) => setDeadlineForm({ ...deadlineForm, title: v })} />
        <Field label="Entro il (AAAA-MM-GG)" value={deadlineForm.date} onChangeText={(v) => setDeadlineForm({ ...deadlineForm, date: v })} />
        <Field label="Ora (HH:MM)" value={deadlineForm.time} onChangeText={(v) => setDeadlineForm({ ...deadlineForm, time: v })} />
        <SelectField label="Responsabile" value={deadlineForm.responsibleId} options={store.data.members.map((m) => ({ label: m.name, value: m.id }))} onChange={(v) => setDeadlineForm({ ...deadlineForm, responsibleId: v })} />
        <Field label="Promemoria giorni prima" value={deadlineForm.reminderDays} onChangeText={(v) => setDeadlineForm({ ...deadlineForm, reminderDays: v })} keyboardType="numeric" />
        <Field label="Note" value={deadlineForm.notes} onChangeText={(v) => setDeadlineForm({ ...deadlineForm, notes: v })} multiline />
      </FormModal>
    </Screen>
  );
}

export function TasksScreen() {
  const store = useStore();
  const [filter, setFilter] = useState('all');
  const [visible, setVisible] = useState(false);
  const [editing, setEditing] = useState<Deadline | null>(null);
  const firstMember = store.currentMemberId ?? store.data.members[0]?.id ?? '';
  const [form, setForm] = useState({
    parentId: 'family', title: '', date: toDateInput(), time: '18:00',
    responsibleId: firstMember, reminderDays: '0', notes: '',
  });
  const tasks = store.data.deadlines
    .filter((d) => d.type === 'Attività' && matchesParent(filter, d.parentId))
    .sort((a, b) => a.status.localeCompare(b.status) || a.dueAt.localeCompare(b.dueAt));
  const otherAssigned = store.data.deadlines
    .filter((d) => d.type !== 'Attività' && d.status === 'Da fare' && matchesParent(filter, d.parentId))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));

  function open(d?: Deadline) {
    setEditing(d ?? null);
    setForm(d ? {
      parentId: d.parentId ?? 'family', title: d.title, date: toDateInput(d.dueAt),
      time: toTimeInput(d.dueAt), responsibleId: d.responsibleId ?? firstMember,
      reminderDays: String(d.reminderDays), notes: d.notes,
    } : {
      parentId: filter !== 'all' ? filter : 'family', title: '', date: toDateInput(),
      time: '18:00', responsibleId: firstMember, reminderDays: '0', notes: '',
    });
    setVisible(true);
  }

  async function save() {
    if (!form.title.trim()) { Alert.alert('Titolo mancante', 'Scrivi cosa bisogna fare.'); return; }
    const now = nowIso();
    await store.save('deadlines', {
      id: editing?.id ?? newId('deadline'), type: 'Attività',
      parentId: form.parentId === 'family' ? null : form.parentId,
      title: form.title.trim(), dueAt: fromDateTimeInputs(form.date, form.time),
      responsibleId: form.responsibleId || null,
      reminderDays: Math.max(0, parseNumber(form.reminderDays, 0)),
      status: editing?.status ?? 'Da fare', linkedType: null, linkedId: null,
      notes: form.notes.trim(), notificationId: null, completedAt: editing?.completedAt ?? null,
      isDemo: 0, createdAt: editing?.createdAt ?? now, updatedAt: now,
    });
    setVisible(false);
  }

  return (
    <Screen title="Cose da fare" subtitle="Attività assegnate, con scadenza e responsabile.">
      <ChipRow options={parentOptions(store.data.parents)} value={filter} onChange={setFilter} />
      <Button label="Aggiungi attività" onPress={() => open()} />
      {tasks.length === 0 ? <Empty text="Nessuna attività." /> : tasks.map((d) => (
        <DeadlineCard key={d.id} deadline={d} onEdit={open} onDelete={(item) => void store.remove('deadlines', item.id)} />
      ))}
      <SectionTitle>Altre scadenze da gestire</SectionTitle>
      {otherAssigned.length === 0 ? <Empty text="Nessun’altra scadenza aperta." /> : otherAssigned.map((d) => (
        <DeadlineCard key={d.id} deadline={d} />
      ))}
      <FormModal visible={visible} title={editing ? 'Modifica attività' : 'Nuova attività'} onClose={() => setVisible(false)} onSave={() => void save()}>
        <SelectField label="Riguarda" value={form.parentId} options={parentOptions(store.data.parents, false, true)} onChange={(v) => setForm({ ...form, parentId: v })} />
        <Field label="Cosa bisogna fare" value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} />
        <Field label="Entro il (AAAA-MM-GG)" value={form.date} onChangeText={(v) => setForm({ ...form, date: v })} />
        <Field label="Ora (HH:MM)" value={form.time} onChangeText={(v) => setForm({ ...form, time: v })} />
        <SelectField label="Responsabile" value={form.responsibleId} options={store.data.members.map((m) => ({ label: m.name, value: m.id }))} onChange={(v) => setForm({ ...form, responsibleId: v })} />
        <Field label="Promemoria giorni prima" value={form.reminderDays} onChangeText={(v) => setForm({ ...form, reminderDays: v })} keyboardType="numeric" />
        <Field label="Note" value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} multiline />
      </FormModal>
    </Screen>
  );
}

export function SettingsScreen() {
  const store = useStore();
  const [parentDrafts, setParentDrafts] = useState<Record<string, { name: string; notes: string; communication: string }>>({});
  const [memberVisible, setMemberVisible] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [memberForm, setMemberForm] = useState({ name: '', phone: '', role: 'Familiare', isMe: false });
  const notificationsEnabled = store.data.settings.notificationsEnabled !== '0';

  function parentDraft(id: string) {
    const parent = store.data.parents.find((p) => p.id === id);
    return parentDrafts[id] ?? {
      name: parent?.name ?? '', notes: parent?.notes ?? '', communication: parent?.communication ?? '',
    };
  }

  async function saveParent(id: string) {
    const parent = store.data.parents.find((p) => p.id === id);
    if (!parent) return;
    const draft = parentDraft(id);
    if (!draft.name.trim()) { Alert.alert('Nome mancante', 'Scrivi il nome del genitore.'); return; }
    await store.save('parents', {
      ...parent, name: draft.name.trim(), notes: draft.notes.trim(),
      communication: draft.communication.trim(), isDemo: 0, updatedAt: nowIso(),
    });
    Alert.alert('Salvato', 'Scheda genitore aggiornata.');
  }

  function openMember(member?: Member) {
    setEditingMember(member ?? null);
    setMemberForm(member ? {
      name: member.name, phone: member.phone, role: member.role, isMe: member.isMe === 1,
    } : { name: '', phone: '', role: 'Familiare', isMe: false });
    setMemberVisible(true);
  }

  async function saveMember() {
    if (!memberForm.name.trim()) { Alert.alert('Nome mancante', 'Scrivi il nome del familiare.'); return; }
    const now = nowIso();
    if (memberForm.isMe) {
      for (const m of store.data.members.filter((x) => x.isMe === 1 && x.id !== editingMember?.id)) {
        await store.save('members', { ...m, isMe: 0, updatedAt: now } as unknown as Record<string, unknown>);
      }
    }
    await store.save('members', {
      id: editingMember?.id ?? newId('member'), name: memberForm.name.trim(),
      phone: memberForm.phone.trim(), role: memberForm.role,
      isMe: memberForm.isMe ? 1 : 0, isDemo: 0,
      createdAt: editingMember?.createdAt ?? now, updatedAt: now,
    });
    setMemberVisible(false);
  }

  return (
    <Screen title="Famiglia e impostazioni" subtitle="Dati solo su questo telefono. Nessun account e nessuna sincronizzazione per ora.">
      <Button label="Torna a Oggi" kind="secondary" onPress={() => router.replace('/')} />
      <SectionTitle>Genitori</SectionTitle>
      {store.data.parents.map((parent) => {
        const draft = parentDraft(parent.id);
        return (
          <Card key={parent.id}>
            <Field label="Nome" value={draft.name} onChangeText={(v) => setParentDrafts({ ...parentDrafts, [parent.id]: { ...draft, name: v } })} />
            <Field label="Note generali" value={draft.notes} onChangeText={(v) => setParentDrafts({ ...parentDrafts, [parent.id]: { ...draft, notes: v } })} multiline />
            <Field label="Come comunicare meglio" value={draft.communication} onChangeText={(v) => setParentDrafts({ ...parentDrafts, [parent.id]: { ...draft, communication: v } })} multiline />
            <Button label={`Salva ${parent.name.replace(' (esempio)', '')}`} onPress={() => void saveParent(parent.id)} />
          </Card>
        );
      })}

      <SectionTitle>Familiari locali</SectionTitle>
      <Body muted>Sono nomi a cui assegnare attività e scadenze. Il telefono serve solo per aprire WhatsApp con il messaggio già pronto.</Body>
      <Button label="Aggiungi familiare" onPress={() => openMember()} />
      {store.data.members.map((member) => (
        <Card key={member.id}>
          <View style={styles.row}>
            <Badge label={member.role} />
            {member.isMe ? <Badge label="Io" tone="primary" /> : null}
            {member.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
          </View>
          <Body>{member.name}</Body>
          <Small>{member.phone || 'Telefono non salvato'}</Small>
          <View style={styles.row}>
            <View style={{ flex: 1 }}><Button label="Modifica" kind="ghost" onPress={() => openMember(member)} /></View>
            <View style={{ flex: 1 }}>
              <Button
                label="Elimina" kind="ghost"
                onPress={() => confirmDelete(member.name, () => void store.remove('members', member.id))}
              />
            </View>
          </View>
        </Card>
      ))}

      <SectionTitle>Promemoria sul telefono</SectionTitle>
      <Card>
        <Toggle
          label="Notifiche locali per le scadenze"
          value={notificationsEnabled}
          onChange={(enabled) => {
            void store.setNotificationsEnabled(enabled).then((ok) => {
              if (enabled && !ok) Alert.alert('Permesso non concesso', 'Puoi attivare le notifiche dalle impostazioni del telefono.');
            });
          }}
        />
        <Body muted>Le notifiche sono generate dal telefono. Gli avvisi WhatsApp restano da confermare manualmente.</Body>
      </Card>

      <SectionTitle>Privacy e dati</SectionTitle>
      <Card tone="soft">
        <Body>I dati restano nell’app su questo telefono. Non c’è un server e non vengono condivisi automaticamente.</Body>
        <Body muted>Prima di mostrare o condividere anamnesi e referti, controlla sempre che servano davvero alla persona che li riceve.</Body>
      </Card>
      <Button
        label="Ripristina dati di esempio" kind="secondary"
        onPress={() => Alert.alert('Ripristinare esempi?', 'I dati attuali verranno sostituiti dagli esempi.', [
          { text: 'Annulla', style: 'cancel' },
          { text: 'Ripristina', onPress: () => void store.reset('demo') },
        ])}
      />
      <Button
        label="Parti da zero" kind="danger"
        onPress={() => Alert.alert('Partire da zero?', 'Tutti i dati locali verranno cancellati. Restano solo Mamma, Papà e Io da rinominare.', [
          { text: 'Annulla', style: 'cancel' },
          { text: 'Cancella tutto', style: 'destructive', onPress: () => void store.reset('empty') },
        ])}
      />

      <FormModal visible={memberVisible} title={editingMember ? 'Modifica familiare' : 'Nuovo familiare'} onClose={() => setMemberVisible(false)} onSave={() => void saveMember()}>
        <Field label="Nome" value={memberForm.name} onChangeText={(v) => setMemberForm({ ...memberForm, name: v })} />
        <Field label="Telefono WhatsApp (con prefisso, es. +39…)" value={memberForm.phone} onChangeText={(v) => setMemberForm({ ...memberForm, phone: v })} keyboardType="phone-pad" />
        <SelectField
          label="Ruolo locale" value={memberForm.role}
          options={['Amministratore', 'Familiare', 'Sola lettura'].map((v) => ({ label: v, value: v }))}
          onChange={(v) => setMemberForm({ ...memberForm, role: v })}
        />
        <Toggle label="Sono io" value={memberForm.isMe} onChange={(v) => setMemberForm({ ...memberForm, isMe: v })} />
      </FormModal>
    </Screen>
  );
}
