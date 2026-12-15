import React, { useMemo, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { AIFA_NOTE } from '../lib/aifa';
import {
  AppointmentFormModal, DeadlineFormModal, DeadlineRow, MedicationFormModal,
  NoteFormModal, SelectField, UndoToast, cleanName, copyText,
  parentOptions, shareText, useAppStore, useConfirm,
  type MedicationExt,
} from '../components/common';
import {
  Badge, Body, Button, Card, ChipRow, Empty, Field, FormModal, MoreOptions,
  Screen, SectionTitle, Small, Toggle, colors, styles,
} from '../components/ui';
import { newId, nowIso } from '../lib/db';
import type {
  AnamnesisEntry, Appointment, Deadline, DiaryNote, MedicalReport, Member,
  Parent, TreatmentPlan,
} from '../lib/types';
import {
  daysUntil, formatDate, formatDateTime, fromDateTimeInputs, parseNumber,
  toDateInput, urgencyLabel,
} from '../lib/utils';
import { isValidDateInput } from '../components/common';

type Section = 'diario' | 'visite' | 'farmaci' | 'piani' | 'anamnesi' | 'referti';

const sectionOptions: { label: string; value: Section }[] = [
  { label: 'Diario', value: 'diario' },
  { label: 'Visite', value: 'visite' },
  { label: 'Farmaci', value: 'farmaci' },
  { label: 'Piani terapeutici', value: 'piani' },
  { label: 'Anamnesi', value: 'anamnesi' },
  { label: 'Referti', value: 'referti' },
];

function isSection(value: string | undefined): value is Section {
  return sectionOptions.some((o) => o.value === value);
}

async function pickDocument() {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*', 'text/plain'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets[0]) return null;
  return result.assets[0];
}

async function openLocalFile(uri: string, name: string): Promise<boolean> {
  try {
    if (Platform.OS !== 'web' && await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { dialogTitle: name });
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function FamilyScreen() {
  const store = useAppStore();
  const params = useLocalSearchParams<{ sezione?: string; genitore?: string; t?: string }>();
  // Collegamenti da Oggi/AI (es. /famiglia?sezione=diario&t=…): la chiave
  // rimonta la schermata sulla scheda giusta a ogni collegamento seguito.
  const initialParentId = params.sezione
    ? store.data.parents.find((p) => p.id === params.genitore)?.id
      ?? store.data.parents[0]?.id ?? null
    : null;
  return (
    <FamilyScreenInner
      key={`${params.sezione ?? ''}|${params.genitore ?? ''}|${params.t ?? ''}`}
      initialParentId={initialParentId}
      initialSection={isSection(params.sezione) ? params.sezione : 'diario'}
    />
  );
}

function FamilyScreenInner({ initialParentId, initialSection }: {
  initialParentId: string | null; initialSection: Section;
}) {
  const store = useAppStore();
  const [selectedParentId, setSelectedParentId] = useState<string | null>(initialParentId);
  const [section, setSection] = useState<Section>(initialSection);

  const parent = store.data.parents.find((p) => p.id === selectedParentId) ?? null;

  if (!parent) {
    return (
      <FamilyOverview
        onOpenParent={(id) => { setSelectedParentId(id); setSection('diario'); }}
      />
    );
  }

  return (
    <Screen
      title={cleanName(parent.name)}
      action={(
        <Button label="‹ Famiglia" kind="ghost" small onPress={() => setSelectedParentId(null)} />
      )}
    >
      <ChipRow
        options={parentOptions(store.data.parents, false)}
        value={parent.id}
        onChange={setSelectedParentId}
      />
      <ChipRow options={sectionOptions} value={section} onChange={setSection} />
      {section === 'diario' ? <DiarySection parent={parent} /> : null}
      {section === 'visite' ? <VisitsSection parent={parent} /> : null}
      {section === 'farmaci' ? <MedicationsSection parent={parent} /> : null}
      {section === 'piani' ? <PlansSection parent={parent} /> : null}
      {section === 'anamnesi' ? <AnamnesisSection parent={parent} /> : null}
      {section === 'referti' ? <ReportsSection parent={parent} /> : null}
      <UndoToast />
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Panoramica: familiari compatti in alto, schede genitori
// ---------------------------------------------------------------------------

function FamilyOverview({ onOpenParent }: { onOpenParent: (id: string) => void }) {
  const store = useAppStore();
  const { askDelete, confirmModal } = useConfirm();
  const [memberFormVisible, setMemberFormVisible] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [parentFormVisible, setParentFormVisible] = useState(false);
  const [editingParent, setEditingParent] = useState<Parent | null>(null);

  return (
    <Screen title="Famiglia">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}><SectionTitle>Familiari</SectionTitle></View>
        <Button
          label="+ Aggiungi familiare" kind="secondary" small
          onPress={() => { setEditingMember(null); setMemberFormVisible(true); }}
        />
      </View>
      <Small>
        Nomi a cui assegnare cose da fare e scadenze. Il telefono serve solo per
        aprire WhatsApp con il messaggio già pronto, da inviare a mano.
      </Small>
      {store.data.members.length === 0 ? (
        <Empty
          text="Nessun familiare ancora: aggiungi chi aiuta, così puoi assegnargli cose da fare e avvisi WhatsApp."
          actionLabel="+ Aggiungi familiare"
          onAction={() => { setEditingMember(null); setMemberFormVisible(true); }}
        />
      ) : store.data.members.map((member) => (
        <Card key={member.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.body, { fontWeight: '700' }]}>{cleanName(member.name)}</Text>
              <Small>
                {member.role}
                {member.phone ? ` · ${member.phone}` : ' · Telefono non salvato'}
              </Small>
              <View style={styles.row}>
                {member.id === store.currentMemberId ? <Badge label="Io" tone="primary" /> : null}
                {member.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
              </View>
            </View>
            <Button
              label="Modifica" kind="ghost" small
              onPress={() => { setEditingMember(member); setMemberFormVisible(true); }}
            />
            <Button
              label="Elimina" kind="ghost" small
              onPress={() => askDelete(
                cleanName(member.name),
                () => void store.remove('members', member.id),
                member.id === store.currentMemberId
                  ? 'È il familiare corrente (“Io sono”): dovrai sceglierne un altro in Impostazioni.'
                  : undefined,
              )}
            />
          </View>
        </Card>
      ))}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}><SectionTitle>Genitori</SectionTitle></View>
        <Button
          label="+ Aggiungi genitore" kind="secondary" small
          onPress={() => { setEditingParent(null); setParentFormVisible(true); }}
        />
      </View>
      {store.data.parents.length === 0 ? (
        <Empty
          text="Nessuna scheda genitore: aggiungi Mamma, Papà o chi assisti per tenere visite, farmaci e referti in un unico posto."
          actionLabel="+ Aggiungi genitore"
          onAction={() => { setEditingParent(null); setParentFormVisible(true); }}
        />
      ) : store.data.parents.map((parent) => {
        const meds = store.data.medications.filter((m) => m.parentId === parent.id && m.active === 1).length;
        const nextVisit = store.data.appointments
          .filter((a) => a.parentId === parent.id && daysUntil(a.startsAt) >= 0)
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
        const openCount = store.data.deadlines
          .filter((d) => d.parentId === parent.id && d.status === 'Da fare').length;
        return (
          <Card key={parent.id}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Apri la scheda di ${cleanName(parent.name)}`}
              onPress={() => onOpenParent(parent.id)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.body, { fontWeight: '800', fontSize: 18 }]}>
                    {cleanName(parent.name)}
                  </Text>
                  <Small>
                    {meds} {meds === 1 ? 'farmaco' : 'farmaci'} in uso · {openCount}{' '}
                    {openCount === 1 ? 'scadenza aperta' : 'scadenze aperte'}
                    {nextVisit ? ` · Prossima visita ${formatDate(nextVisit.startsAt)}` : ''}
                  </Small>
                  {parent.communication ? <Small>{parent.communication}</Small> : null}
                  {parent.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
                </View>
                <Text style={{ fontSize: 22, color: colors.muted }}>›</Text>
              </View>
            </Pressable>
            <View style={styles.row}>
                <Button
                  label="Modifica scheda" kind="ghost" small
                  onPress={() => { setEditingParent(parent); setParentFormVisible(true); }}
                />
                <Button
                  label="Elimina" kind="ghost" small
                  onPress={() => askDelete(
                    cleanName(parent.name),
                    () => void store.remove('parents', parent.id),
                    'Visite, farmaci e note collegati non vengono cancellati automaticamente: per cancellare tutto usa “Parti da zero” in Impostazioni.',
                  )}
                />
            </View>
          </Card>
        );
      })}

      <MemberFormModal
        visible={memberFormVisible} member={editingMember}
        onClose={() => setMemberFormVisible(false)}
      />
      <ParentFormModal
        visible={parentFormVisible} parent={editingParent}
        onClose={() => setParentFormVisible(false)}
        onSaved={(id) => { if (!editingParent) onOpenParent(id); }}
      />
      {confirmModal}
      <UndoToast />
    </Screen>
  );
}

function MemberFormModal(props: {
  visible: boolean; member: Member | null; onClose: () => void;
}) {
  if (!props.visible) return null;
  return <MemberFormModalInner {...props} />;
}

function MemberFormModalInner({ visible, member, onClose }: {
  visible: boolean; member: Member | null; onClose: () => void;
}) {
  const store = useAppStore();
  const [form, setForm] = useState(() => (member ? {
    name: member.name, phone: member.phone, role: member.role,
    isMe: member.id === store.currentMemberId,
  } : { name: '', phone: '', role: 'Familiare', isMe: false }));
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!form.name.trim()) { setError('Scrivi il nome del familiare.'); return; }
    const now = nowIso();
    const id = member?.id ?? newId('member');
    await store.save('members', {
      id, name: form.name.trim(), phone: form.phone.trim(), role: form.role,
      isMe: member?.isMe ?? 0, isDemo: 0,
      createdAt: member?.createdAt ?? now, updatedAt: now,
    });
    if (form.isMe) await store.setCurrentMember(id);
    onClose();
  }

  return (
    <FormModal
      visible={visible}
      title={member ? 'Modifica familiare' : 'Nuovo familiare'}
      error={error} onClose={onClose} onSave={() => void save()}
    >
      <Field label="Nome" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
      <Field
        label="Telefono WhatsApp (con prefisso, es. +39…)" value={form.phone}
        onChangeText={(v) => setForm({ ...form, phone: v })} keyboardType="phone-pad"
        hint="Serve solo per aprire WhatsApp con il messaggio pronto: l’invio resta manuale."
      />
      <MoreOptions>
        <SelectField
          label="Ruolo locale" value={form.role}
          options={['Amministratore', 'Familiare', 'Sola lettura'].map((v) => ({ label: v, value: v }))}
          onChange={(v) => setForm({ ...form, role: v })}
        />
        <Toggle
          label="Sono io" value={form.isMe}
          onChange={(v) => setForm({ ...form, isMe: v })}
          description="Il familiare corrente di questo telefono."
        />
      </MoreOptions>
    </FormModal>
  );
}

function ParentFormModal(props: {
  visible: boolean; parent: Parent | null; onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  if (!props.visible) return null;
  return <ParentFormModalInner {...props} />;
}

function ParentFormModalInner({ visible, parent, onClose, onSaved }: {
  visible: boolean; parent: Parent | null; onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const store = useAppStore();
  const [form, setForm] = useState(() => (parent
    ? { name: parent.name, notes: parent.notes, communication: parent.communication }
    : { name: '', notes: '', communication: '' }));
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!form.name.trim()) { setError('Scrivi il nome, per esempio Mamma o Papà.'); return; }
    const now = nowIso();
    const id = parent?.id ?? newId('parent');
    await store.save('parents', {
      id, name: form.name.trim(), notes: form.notes.trim(),
      communication: form.communication.trim(), isDemo: 0,
      createdAt: parent?.createdAt ?? now, updatedAt: now,
    });
    onClose();
    onSaved?.(id);
  }

  return (
    <FormModal
      visible={visible}
      title={parent ? 'Modifica scheda genitore' : 'Nuovo genitore'}
      error={error} onClose={onClose} onSave={() => void save()}
    >
      <Field label="Nome" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} placeholder="Es. Mamma" />
      <Field
        label="Come comunicare meglio" value={form.communication}
        onChangeText={(v) => setForm({ ...form, communication: v })} multiline
        placeholder="Es. Preferisce messaggi scritti e frasi brevi"
      />
      <MoreOptions>
        <Field
          label="Note generali" value={form.notes}
          onChangeText={(v) => setForm({ ...form, notes: v })} multiline
        />
      </MoreOptions>
    </FormModal>
  );
}

// ---------------------------------------------------------------------------
// Diario
// ---------------------------------------------------------------------------

function DiarySection({ parent }: { parent: Parent }) {
  const store = useAppStore();
  const { askDelete, confirmModal } = useConfirm();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'family' | 'parent'>('all');
  const [formVisible, setFormVisible] = useState(false);
  const [editing, setEditing] = useState<DiaryNote | null>(null);

  const query = search.trim().toLowerCase();
  const notes = store.data.notes
    .filter((note) => {
      if (filter === 'family' && note.parentId) return false;
      if (filter === 'parent' && note.parentId !== parent.id) return false;
      if (filter === 'all' && note.parentId && note.parentId !== parent.id) return false;
      return `${note.title} ${note.body}`.toLowerCase().includes(query);
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <>
      <Field
        label="Cerca nel diario" value={search} onChangeText={setSearch}
        placeholder="Parola chiave…"
      />
      <ChipRow
        options={[
          { label: 'Tutti', value: 'all' },
          { label: 'Famiglia', value: 'family' },
          { label: cleanName(parent.name), value: 'parent' },
        ]}
        value={filter} onChange={setFilter}
      />
      <Button
        label="+ Aggiungi nota"
        onPress={() => { setEditing(null); setFormVisible(true); }}
      />
      {notes.length === 0 ? (
        <Empty
          text={query
            ? 'Nessuna nota trovata con questa ricerca.'
            : 'Ancora nessuna nota: scrivi cosa è successo, così resta tutto in un unico posto invece che in chat sparse.'}
          actionLabel="+ Aggiungi nota"
          onAction={() => { setEditing(null); setFormVisible(true); }}
        />
      ) : notes.map((note) => (
        <Card key={note.id}>
          <View style={{ gap: 3 }}>
            <Text style={[styles.body, { fontWeight: '700' }]}>{note.title}</Text>
            <Small>
              {note.parentId ? cleanName(store.parentName(note.parentId)) : 'Famiglia'} ·{' '}
              {cleanName(store.memberName(note.authorId))} · {formatDateTime(note.createdAt)}
            </Small>
            {note.body ? <Body muted>{note.body}</Body> : null}
            {note.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
          </View>
          <View style={styles.row}>
            <Button
              label="Modifica" kind="ghost" small
              onPress={() => { setEditing(note); setFormVisible(true); }}
            />
            <Button
              label="Elimina" kind="ghost" small
              onPress={() => askDelete(note.title, () => void store.remove('diary_notes', note.id))}
            />
          </View>
        </Card>
      ))}
      <NoteFormModal
        visible={formVisible} note={editing} initialParentId={parent.id}
        onClose={() => setFormVisible(false)}
      />
      {confirmModal}
    </>
  );
}

// ---------------------------------------------------------------------------
// Visite: prenotate e da prenotare
// ---------------------------------------------------------------------------

function VisitsSection({ parent }: { parent: Parent }) {
  const store = useAppStore();
  const { askDelete, confirmModal } = useConfirm();
  const [addVisible, setAddVisible] = useState(false);
  const [addKind, setAddKind] = useState<'visita' | 'da-prenotare' | null>(null);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [booking, setBooking] = useState<Deadline | null>(null);
  const [editingDeadline, setEditingDeadline] = useState<Deadline | null>(null);
  const [showPast, setShowPast] = useState(false);

  const appointments = store.data.appointments
    .filter((a) => a.parentId === parent.id)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const upcoming = appointments.filter((a) => daysUntil(a.startsAt) >= 0);
  const past = appointments.filter((a) => daysUntil(a.startsAt) < 0).reverse().slice(0, 5);
  const toBook = store.data.deadlines
    .filter((d) => d.parentId === parent.id && d.type === 'Visita da prenotare' && d.status === 'Da fare')
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));

  function visitRow(visit: Appointment) {
    return (
      <Card key={visit.id}>
        <View style={{ gap: 3 }}>
          <Text style={[styles.body, { fontWeight: '700' }]}>{visit.title}</Text>
          <Small>
            {urgencyLabel(visit.startsAt)} · {formatDateTime(visit.startsAt)}
            {visit.location ? ` · ${visit.location}` : ''}
          </Small>
          <Small>Accompagna: {cleanName(store.memberName(visit.accompanierId))} · Promemoria {visit.reminderDays} giorni prima</Small>
          {visit.notes ? <Body muted>{visit.notes}</Body> : null}
          <View style={styles.row}>
            <Badge label={visit.kind} tone="warn" />
            {visit.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
          </View>
        </View>
        <View style={styles.row}>
          <Button label="Modifica" kind="ghost" small onPress={() => setEditing(visit)} />
          <Button
            label="Elimina" kind="ghost" small
            onPress={() => askDelete(visit.title, () => void store.remove('appointments', visit.id))}
          />
        </View>
      </Card>
    );
  }

  return (
    <>
      <Button label="+ Aggiungi visita" onPress={() => setAddVisible(true)} />
      <SectionTitle>Da prenotare</SectionTitle>
      {toBook.length === 0 ? (
        <Empty text="Nessuna visita da prenotare per questa scheda." />
      ) : toBook.map((deadline) => (
        <DeadlineRow
          key={deadline.id} deadline={deadline} showParent={false}
          onEdit={setEditingDeadline}
          onDelete={(d) => void store.remove('deadlines', d.id)}
          onBookVisit={setBooking}
        />
      ))}
      <SectionTitle>Prenotate</SectionTitle>
      {upcoming.length === 0 ? (
        <Empty
          text="Nessuna visita prenotata in arrivo."
          actionLabel="+ Aggiungi visita"
          onAction={() => setAddVisible(true)}
        />
      ) : upcoming.map(visitRow)}
      {past.length > 0 ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showPast }}
            onPress={() => setShowPast(!showPast)}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ color: colors.primaryDark, fontWeight: '700', fontSize: 15 }}>
              {showPast ? '▾' : '▸'} Visite passate ({past.length})
            </Text>
          </Pressable>
          {showPast ? past.map(visitRow) : null}
        </>
      ) : null}

      <FormModal
        visible={addVisible} title="Aggiungi visita" saveLabel="Chiudi"
        onClose={() => setAddVisible(false)} onSave={() => setAddVisible(false)}
      >
        <Button
          label="Visita già prenotata"
          onPress={() => { setAddVisible(false); setAddKind('visita'); }}
        />
        <Button
          label="Visita da prenotare" kind="secondary"
          onPress={() => { setAddVisible(false); setAddKind('da-prenotare'); }}
        />
      </FormModal>
      <AppointmentFormModal
        visible={addKind === 'visita'} initialParentId={parent.id}
        onClose={() => setAddKind(null)}
      />
      <DeadlineFormModal
        visible={addKind === 'da-prenotare'} initialType="Visita da prenotare"
        initialParentId={parent.id} onClose={() => setAddKind(null)}
      />
      <AppointmentFormModal
        visible={editing !== null} appointment={editing}
        onClose={() => setEditing(null)}
      />
      <AppointmentFormModal
        visible={booking !== null} bookingDeadline={booking}
        onClose={() => setBooking(null)}
      />
      <DeadlineFormModal
        visible={editingDeadline !== null} deadline={editingDeadline}
        onClose={() => setEditingDeadline(null)}
      />
      {confirmModal}
    </>
  );
}

// ---------------------------------------------------------------------------
// Farmaci (ricerca AIFA nel form condiviso)
// ---------------------------------------------------------------------------

function MedicationsSection({ parent }: { parent: Parent }) {
  const store = useAppStore();
  const { askDelete, confirmModal } = useConfirm();
  const [formVisible, setFormVisible] = useState(false);
  const [editing, setEditing] = useState<MedicationExt | null>(null);
  const medications = store.data.medications
    .filter((m) => m.parentId === parent.id) as MedicationExt[];
  const purchaseDeadlines = store.data.deadlines.filter(
    (d) => d.parentId === parent.id && d.type === 'Farmaco da comprare' && d.status === 'Da fare',
  );

  async function markPurchased(med: MedicationExt) {
    const deadline = store.data.deadlines.find(
      (d) => d.status === 'Da fare' && d.linkedType === 'medication' && d.linkedId === med.id,
    );
    if (deadline) {
      await store.completeDeadline(deadline);
      return;
    }
    const now = nowIso();
    await store.save('medications', {
      ...med, stock: med.stock + med.purchaseQuantity, lastPurchasedAt: now, updatedAt: now,
    } as unknown as Record<string, unknown>);
    await store.addDiaryNote(
      parent.id, `Farmaco ritirato: ${med.name}`,
      `Scorta aggiornata di ${med.purchaseQuantity} ${med.stockUnit}.`,
    );
  }

  return (
    <>
      <Button
        label="+ Aggiungi farmaco"
        onPress={() => { setEditing(null); setFormVisible(true); }}
      />
      {purchaseDeadlines.map((deadline) => (
        <DeadlineRow key={deadline.id} deadline={deadline} showParent={false} />
      ))}
      {medications.length === 0 ? (
        <Empty
          text="Nessun farmaco in questa scheda: aggiungilo con la ricerca AIFA o a mano, poi conferma dose e scorta sulla confezione."
          actionLabel="+ Aggiungi farmaco"
          onAction={() => { setEditing(null); setFormVisible(true); }}
        />
      ) : medications.map((med) => {
        const low = med.active === 1 && med.stock <= med.lowThreshold;
        return (
          <Card key={med.id} tone={low ? 'warn' : undefined}>
            <View style={{ gap: 3 }}>
              <Text style={[styles.body, { fontWeight: '700' }]}>
                {med.name}{med.dose ? ` · ${med.dose}` : ''}
              </Text>
              <Small>
                {med.activeIngredient ? `${med.activeIngredient} · ` : ''}
                {med.schedule || 'Orari non indicati'} · Scorta: {med.stock} {med.stockUnit}
              </Small>
              {med.packageInfo ? <Small>{med.packageInfo}</Small> : null}
              {med.lastPurchasedAt ? <Small>Ultimo acquisto: {formatDate(med.lastPurchasedAt)}</Small> : null}
              {med.notes ? <Body muted>{med.notes}</Body> : null}
              <View style={styles.row}>
                <Badge label={med.active ? 'In uso' : 'Sospeso'} tone={med.active ? 'primary' : 'soft'} />
                {low ? <Badge label="Scorta bassa" tone="danger" /> : null}
                {med.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
              </View>
            </View>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Button label="Ritirato" kind="secondary" small onPress={() => void markPurchased(med)} />
              </View>
              {med.leafletUrl ? (
                <View style={{ flex: 1 }}>
                  <Button
                    label="Foglietto AIFA" kind="ghost" small
                    onPress={() => void Linking.openURL(med.leafletUrl as string)}
                  />
                </View>
              ) : null}
            </View>
            <View style={styles.row}>
              <Button
                label="Modifica" kind="ghost" small
                onPress={() => { setEditing(med); setFormVisible(true); }}
              />
              <Button
                label="Elimina" kind="ghost" small
                onPress={() => askDelete(med.name, () => void store.remove('medications', med.id))}
              />
            </View>
          </Card>
        );
      })}
      <Small>{AIFA_NOTE}</Small>
      <MedicationFormModal
        visible={formVisible} medication={editing} initialParentId={parent.id}
        onClose={() => setFormVisible(false)}
      />
      {confirmModal}
    </>
  );
}

// ---------------------------------------------------------------------------
// Piani terapeutici
// ---------------------------------------------------------------------------

function PlansSection({ parent }: { parent: Parent }) {
  const store = useAppStore();
  const { askDelete, confirmModal } = useConfirm();
  const [formVisible, setFormVisible] = useState(false);
  const [editing, setEditing] = useState<TreatmentPlan | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const plans = store.data.plans.filter((p) => p.parentId === parent.id);
  const medications = store.data.medications.filter((m) => m.parentId === parent.id);
  const renewalDeadlines = store.data.deadlines.filter(
    (d) => d.parentId === parent.id && d.type === 'Piano da rinnovare' && d.status === 'Da fare',
  );

  async function renew(plan: TreatmentPlan) {
    const deadline = store.data.deadlines.find(
      (d) => d.status === 'Da fare' && d.linkedType === 'plan' && d.linkedId === plan.id,
    );
    if (deadline) {
      await store.completeDeadline(deadline);
    } else {
      await store.ensurePlanDeadline(plan);
      setFeedback('Promemoria di rinnovo creato: lo trovi tra le scadenze e puoi segnarlo rinnovato da lì.');
    }
  }

  return (
    <>
      <Button
        label="+ Aggiungi piano terapeutico"
        onPress={() => { setEditing(null); setFormVisible(true); }}
      />
      {feedback ? <Card tone="soft"><Body>{feedback}</Body></Card> : null}
      {renewalDeadlines.map((deadline) => (
        <DeadlineRow key={deadline.id} deadline={deadline} showParent={false} />
      ))}
      {plans.length === 0 ? (
        <Empty
          text="Nessun piano terapeutico: aggiungilo con la data di scadenza, così l’app ti ricorda il rinnovo in tempo."
          actionLabel="+ Aggiungi piano terapeutico"
          onAction={() => { setEditing(null); setFormVisible(true); }}
        />
      ) : plans.map((plan) => {
        const linkedIds = plan.medicationIds.split(',').filter(Boolean);
        const linked = medications.filter((m) => linkedIds.includes(m.id));
        const expiring = daysUntil(plan.expiresAt) <= 30;
        return (
          <Card key={plan.id} tone={expiring ? 'warn' : undefined}>
            <View style={{ gap: 3 }}>
              <Text style={[styles.body, { fontWeight: '700' }]}>{plan.title}</Text>
              <Small>
                Scade {formatDate(plan.expiresAt)} ({urgencyLabel(plan.expiresAt).toLowerCase()}) ·
                Rinnovo ogni {plan.renewalMonths} mesi
              </Small>
              <Small>{[plan.doctor, plan.facility].filter(Boolean).join(' · ') || 'Medico/struttura non indicati'}</Small>
              {plan.controls ? <Small>Controlli: {plan.controls}</Small> : null}
              <Small>Farmaci collegati: {linked.length ? linked.map((m) => m.name).join(', ') : 'nessuno'}</Small>
              {plan.notes ? <Body muted>{plan.notes}</Body> : null}
              <View style={styles.row}>
                <Badge label={`Scadenza ${urgencyLabel(plan.expiresAt).toLowerCase()}`} tone={expiring ? 'danger' : 'warn'} />
                {plan.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
              </View>
            </View>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Button label="Rinnovato" kind="secondary" small onPress={() => void renew(plan)} />
              </View>
              {plan.attachmentUri ? (
                <View style={{ flex: 1 }}>
                  <Button
                    label="Apri allegato" kind="ghost" small
                    onPress={() => {
                      void openLocalFile(plan.attachmentUri as string, plan.attachmentName ?? plan.title)
                        .then((ok) => {
                          if (!ok) setFeedback('Allegato non apribile qui: i file allegati si aprono dall’app sul telefono.');
                        });
                    }}
                  />
                </View>
              ) : null}
            </View>
            <View style={styles.row}>
              <Button
                label="Modifica" kind="ghost" small
                onPress={() => { setEditing(plan); setFormVisible(true); }}
              />
              <Button
                label="Elimina" kind="ghost" small
                onPress={() => askDelete(plan.title, () => {
                  void store.deleteLocalFile(plan.attachmentUri);
                  void store.remove('treatment_plans', plan.id);
                })}
              />
            </View>
          </Card>
        );
      })}
      <PlanFormModal
        visible={formVisible} plan={editing} parent={parent}
        onClose={() => setFormVisible(false)}
      />
      {confirmModal}
    </>
  );
}

function PlanFormModal(props: {
  visible: boolean; plan: TreatmentPlan | null; parent: Parent; onClose: () => void;
}) {
  if (!props.visible) return null;
  return <PlanFormModalInner {...props} />;
}

function PlanFormModalInner({ visible, plan, parent, onClose }: {
  visible: boolean; plan: TreatmentPlan | null; parent: Parent; onClose: () => void;
}) {
  const store = useAppStore();
  const [form, setForm] = useState(() => (plan ? {
    title: plan.title, doctor: plan.doctor, facility: plan.facility,
    starts: plan.startsAt ? toDateInput(plan.startsAt) : toDateInput(),
    expires: plan.expiresAt ? toDateInput(plan.expiresAt) : toDateInput(),
    renewalMonths: String(plan.renewalMonths), controls: plan.controls,
    notes: plan.notes,
    medicationIds: plan.medicationIds.split(',').filter(Boolean),
    attachmentUri: plan.attachmentUri ?? '', attachmentName: plan.attachmentName ?? '',
    attachmentMime: plan.attachmentMime ?? '',
  } : {
    title: '', doctor: '', facility: '', starts: toDateInput(), expires: toDateInput(),
    renewalMonths: '6', controls: '', notes: '', medicationIds: [] as string[],
    attachmentUri: '', attachmentName: '', attachmentMime: '',
  }));
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const medications = store.data.medications.filter((m) => m.parentId === parent.id);

  async function attach() {
    const asset = await pickDocument();
    if (!asset) return;
    const localUri = await store.copyAttachmentLocally(asset.uri, asset.name);
    set({ attachmentUri: localUri, attachmentName: asset.name, attachmentMime: asset.mimeType ?? '' });
  }

  async function save() {
    if (!form.title.trim()) { setError('Scrivi il nome del piano terapeutico.'); return; }
    if (!isValidDateInput(form.expires)) {
      setError('Data di scadenza non valida: scrivila come AAAA-MM-GG. Serve per il promemoria di rinnovo.');
      return;
    }
    if (form.starts && !isValidDateInput(form.starts)) {
      setError('Data di inizio non valida: scrivila come AAAA-MM-GG.');
      return;
    }
    const renewal = parseNumber(form.renewalMonths, NaN);
    if (!Number.isFinite(renewal) || renewal < 1) {
      setError('Il rinnovo deve essere un numero di mesi da 1 in su.');
      return;
    }
    const now = nowIso();
    const row: TreatmentPlan = {
      id: plan?.id ?? newId('plan'), parentId: parent.id, title: form.title.trim(),
      doctor: form.doctor.trim(), facility: form.facility.trim(),
      controls: form.controls.trim(),
      startsAt: form.starts ? fromDateTimeInputs(form.starts, '09:00') : '',
      expiresAt: fromDateTimeInputs(form.expires, '12:00'),
      renewalMonths: Math.round(renewal),
      medicationIds: form.medicationIds.join(','),
      notes: form.notes.trim(),
      attachmentUri: form.attachmentUri || null,
      attachmentName: form.attachmentName || null,
      attachmentMime: form.attachmentMime || null,
      isDemo: 0, createdAt: plan?.createdAt ?? now, updatedAt: now,
    };
    await store.save('treatment_plans', row as unknown as Record<string, unknown>);
    await store.ensurePlanDeadline(row);
    onClose();
  }

  return (
    <FormModal
      visible={visible}
      title={plan ? 'Modifica piano terapeutico' : 'Nuovo piano terapeutico'}
      error={error} onClose={onClose} onSave={() => void save()}
    >
      <Field label="Titolo" value={form.title} onChangeText={(v) => set({ title: v })} placeholder="Es. Piano per farmaco X" />
      <Field
        label="Data scadenza (AAAA-MM-GG)" value={form.expires}
        onChangeText={(v) => set({ expires: v })}
        hint="L’app crea un promemoria di rinnovo prima di questa data."
      />
      <Field label="Medico" value={form.doctor} onChangeText={(v) => set({ doctor: v })} />
      <MoreOptions>
        <Field label="Struttura" value={form.facility} onChangeText={(v) => set({ facility: v })} />
        <Field label="Data inizio (AAAA-MM-GG)" value={form.starts} onChangeText={(v) => set({ starts: v })} />
        <Field
          label="Rinnovo ogni mesi" value={form.renewalMonths}
          onChangeText={(v) => set({ renewalMonths: v })} keyboardType="numeric"
        />
        <Field label="Controlli periodici" value={form.controls} onChangeText={(v) => set({ controls: v })} placeholder="Es. Ogni 3 mesi" />
        <Text style={styles.label}>Farmaci collegati</Text>
        {medications.length === 0
          ? <Small>Aggiungi prima i farmaci nella sezione Farmaci.</Small>
          : medications.map((med) => (
            <Toggle
              key={med.id} label={med.name}
              value={form.medicationIds.includes(med.id)}
              onChange={(on) => set({
                medicationIds: on
                  ? [...form.medicationIds, med.id]
                  : form.medicationIds.filter((id) => id !== med.id),
              })}
            />
          ))}
        <Field label="Note" value={form.notes} onChangeText={(v) => set({ notes: v })} multiline />
        {Platform.OS === 'web' ? (
          <Small>
            Sul web non puoi allegare file: salva i dati del piano qui e allega
            documento o foto dall’app sul telefono.
          </Small>
        ) : (
          <Button
            label={form.attachmentName ? `Allegato: ${form.attachmentName}` : 'Allega documento o foto'}
            kind="secondary" small onPress={() => void attach()}
          />
        )}
      </MoreOptions>
    </FormModal>
  );
}

// ---------------------------------------------------------------------------
// Anamnesi + riepilogo per il medico
// ---------------------------------------------------------------------------

const anamnesisCategories = [
  'Patologia', 'Allergia', 'Intervento o ricovero', 'Esame rilevante',
  'Ausilio o dispositivo', 'Medico', 'Nota',
];

export function buildDoctorSummary(parent: Parent, store: ReturnType<typeof useAppStore>): string {
  const entries = store.data.anamnesis.filter((e) => e.parentId === parent.id);
  const byCategory = (category: string) => entries.filter((e) => e.category === category);
  const lines: string[] = [
    `RIEPILOGO PER IL MEDICO — ${cleanName(parent.name)}`,
    `Aggiornato il ${formatDateTime(new Date().toISOString())}`,
    '',
    'ALLERGIE',
  ];
  const allergies = byCategory('Allergia');
  lines.push(...(allergies.length
    ? allergies.map((e) => `- ${e.title}${e.detail ? `: ${e.detail}` : ''}`)
    : ['- Nessuna allergia registrata (verificare)']));
  lines.push('', 'PATOLOGIE');
  const pathologies = byCategory('Patologia');
  lines.push(...(pathologies.length
    ? pathologies.map((e) => `- ${e.title}${e.detail ? `: ${e.detail}` : ''}`)
    : ['- Nessuna patologia registrata']));
  lines.push('', 'FARMACI ATTUALI');
  const meds = store.data.medications.filter((m) => m.parentId === parent.id && m.active === 1);
  lines.push(...(meds.length
    ? meds.map((m) => `- ${m.name}${m.dose ? ` ${m.dose}` : ''}${m.schedule ? ` · ${m.schedule}` : ''}`)
    : ['- Nessun farmaco registrato']));
  lines.push('', 'PIANI TERAPEUTICI');
  const plans = store.data.plans.filter((p) => p.parentId === parent.id);
  lines.push(...(plans.length
    ? plans.map((p) => `- ${p.title} · scadenza ${formatDate(p.expiresAt)}${p.doctor ? ` · ${p.doctor}` : ''}`)
    : ['- Nessun piano registrato']));
  for (const category of ['Intervento o ricovero', 'Esame rilevante', 'Ausilio o dispositivo', 'Medico', 'Nota']) {
    const items = byCategory(category);
    if (!items.length) continue;
    lines.push('', category.toUpperCase());
    lines.push(...items.map((e) => `- ${e.title}${e.eventDate ? ` (${formatDate(e.eventDate)})` : ''}${e.detail ? `: ${e.detail}` : ''}${e.doctor ? ` · ${e.doctor}` : ''}`));
  }
  const reports = store.data.reports.filter((r) => r.parentId === parent.id && r.showToDoctor === 1);
  if (reports.length) {
    lines.push('', 'REFERTI DA MOSTRARE');
    lines.push(...reports.map((r) => `- ${r.title} · ${formatDate(r.reportDate)}${r.facility ? ` · ${r.facility}` : ''}`));
  }
  if (parent.communication) lines.push('', 'COME COMUNICARE MEGLIO', parent.communication);
  lines.push('', 'Documento preparato dalla famiglia. Verificare sempre con la documentazione originale.');
  return lines.join('\n');
}

function AnamnesisSection({ parent }: { parent: Parent }) {
  const store = useAppStore();
  const { askDelete, confirmModal } = useConfirm();
  const [formVisible, setFormVisible] = useState(false);
  const [editing, setEditing] = useState<AnamnesisEntry | null>(null);
  const [summaryVisible, setSummaryVisible] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const entries = store.data.anamnesis.filter((e) => e.parentId === parent.id);
  const allergies = entries.filter((e) => e.category === 'Allergia');
  const summary = useMemo(() => buildDoctorSummary(parent, store), [parent, store]);

  return (
    <>
      <Card tone="warn">
        <Text style={[styles.body, { fontWeight: '800' }]}>Allergie in evidenza</Text>
        {allergies.length === 0
          ? <Body muted>Nessuna allergia registrata. Non significa che non ce ne siano: verifica con il medico e aggiungila qui.</Body>
          : allergies.map((e) => (
            <Body key={e.id}>• {e.title}{e.detail ? ` — ${e.detail}` : ''}</Body>
          ))}
      </Card>
      <Button label="Riepilogo per il medico" onPress={() => setSummaryVisible(true)} />
      <Button
        label="+ Aggiungi voce anamnesi" kind="secondary"
        onPress={() => { setEditing(null); setFormVisible(true); }}
      />
      {entries.length === 0 ? (
        <Empty
          text="Nessuna voce di anamnesi: aggiungi patologie, allergie e interventi, così il riepilogo per il medico è pronto quando serve."
          actionLabel="+ Aggiungi voce anamnesi"
          onAction={() => { setEditing(null); setFormVisible(true); }}
        />
      ) : entries.map((entry) => (
        <Card key={entry.id} tone={entry.category === 'Allergia' ? 'warn' : undefined}>
          <View style={{ gap: 3 }}>
            <Text style={[styles.body, { fontWeight: '700' }]}>{entry.title}</Text>
            <Small>
              {entry.eventDate ? `${formatDate(entry.eventDate)} · ` : ''}
              Aggiornato da {cleanName(store.memberName(entry.updatedById))} · {formatDateTime(entry.updatedAt)}
            </Small>
            {entry.detail ? <Body muted>{entry.detail}</Body> : null}
            {entry.doctor ? <Small>Medico: {entry.doctor}</Small> : null}
            <View style={styles.row}>
              <Badge label={entry.category} tone={entry.category === 'Allergia' ? 'danger' : 'soft'} />
              {entry.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
            </View>
          </View>
          <View style={styles.row}>
            <Button
              label="Modifica" kind="ghost" small
              onPress={() => { setEditing(entry); setFormVisible(true); }}
            />
            <Button
              label="Elimina" kind="ghost" small
              onPress={() => askDelete(entry.title, () => void store.remove('anamnesis_entries', entry.id))}
            />
          </View>
        </Card>
      ))}
      <AnamnesisFormModal
        visible={formVisible} entry={editing} parent={parent}
        onClose={() => setFormVisible(false)}
      />
      <FormModal
        visible={summaryVisible} title="Riepilogo per il medico" saveLabel="Chiudi"
        onClose={() => setSummaryVisible(false)} onSave={() => setSummaryVisible(false)}
      >
        <Card tone="warn">
          <Body>Privacy: mostra o condividi solo ciò che serve. Controlla il testo prima di inviarlo.</Body>
        </Card>
        <Text selectable style={{ fontSize: 19, lineHeight: 28, color: colors.ink }}>
          {summary}
        </Text>
        {feedback ? <Small>{feedback}</Small> : null}
        <Button
          label="Copia riepilogo" kind="secondary"
          onPress={() => {
            void copyText(summary).then((copied) => setFeedback(copied
              ? 'Riepilogo copiato: incollalo dove ti serve.'
              : 'Sul telefono si apre la condivisione: scegli dove inviare o salvare il riepilogo.'));
          }}
        />
        <Button
          label="Condividi riepilogo"
          onPress={() => void shareText('Riepilogo per il medico', summary)}
        />
      </FormModal>
      {confirmModal}
    </>
  );
}

function AnamnesisFormModal(props: {
  visible: boolean; entry: AnamnesisEntry | null; parent: Parent; onClose: () => void;
}) {
  if (!props.visible) return null;
  return <AnamnesisFormModalInner {...props} />;
}

function AnamnesisFormModalInner({ visible, entry, parent, onClose }: {
  visible: boolean; entry: AnamnesisEntry | null; parent: Parent; onClose: () => void;
}) {
  const store = useAppStore();
  const [form, setForm] = useState(() => (entry ? {
    category: entry.category, title: entry.title, detail: entry.detail,
    date: entry.eventDate ? toDateInput(entry.eventDate) : '', doctor: entry.doctor,
  } : { category: 'Patologia', title: '', detail: '', date: '', doctor: '' }));
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function save() {
    if (!form.title.trim()) { setError('Scrivi la voce da aggiungere, per esempio il nome della patologia o dell’allergia.'); return; }
    if (form.date && !isValidDateInput(form.date)) {
      setError('Data non valida: scrivila come AAAA-MM-GG, oppure lascia il campo vuoto.');
      return;
    }
    const now = nowIso();
    await store.save('anamnesis_entries', {
      id: entry?.id ?? newId('anamnesis'), parentId: parent.id, category: form.category,
      title: form.title.trim(), detail: form.detail.trim(),
      eventDate: form.date ? fromDateTimeInputs(form.date, '12:00') : '',
      doctor: form.doctor.trim(), updatedById: store.currentMemberId, isDemo: 0,
      createdAt: entry?.createdAt ?? now, updatedAt: now,
    });
    onClose();
  }

  return (
    <FormModal
      visible={visible}
      title={entry ? 'Modifica voce anamnesi' : 'Nuova voce anamnesi'}
      error={error} onClose={onClose} onSave={() => void save()}
    >
      <SelectField
        label="Categoria" value={form.category}
        options={anamnesisCategories.map((v) => ({ label: v, value: v }))}
        onChange={(v) => set({ category: v })}
      />
      <Field label="Titolo" value={form.title} onChangeText={(v) => set({ title: v })} />
      <Field label="Dettagli" value={form.detail} onChangeText={(v) => set({ detail: v })} multiline />
      <MoreOptions>
        <Field
          label="Data evento facoltativa (AAAA-MM-GG)" value={form.date}
          onChangeText={(v) => set({ date: v })}
        />
        <Field label="Medico" value={form.doctor} onChangeText={(v) => set({ doctor: v })} />
      </MoreOptions>
    </FormModal>
  );
}

// ---------------------------------------------------------------------------
// Referti
// ---------------------------------------------------------------------------

const reportCategories = ['Esame', 'Visita', 'Immagini', 'Laboratorio', 'Esami del sangue', 'Altro'];

function ReportsSection({ parent }: { parent: Parent }) {
  const store = useAppStore();
  const { askDelete, confirmModal } = useConfirm();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [formVisible, setFormVisible] = useState(false);
  const [editing, setEditing] = useState<MedicalReport | null>(null);
  const [detail, setDetail] = useState<MedicalReport | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const query = search.trim().toLowerCase();
  const reports = store.data.reports
    .filter((r) => r.parentId === parent.id
      && (category === 'all' || r.category === category)
      && `${r.title} ${r.facility} ${r.doctor} ${r.notes}`.toLowerCase().includes(query))
    .sort((a, b) => b.reportDate.localeCompare(a.reportDate));

  async function toggleShow(report: MedicalReport) {
    await store.save('medical_reports', {
      ...report, showToDoctor: report.showToDoctor ? 0 : 1, updatedAt: nowIso(),
    } as unknown as Record<string, unknown>);
  }

  async function createControl(report: MedicalReport) {
    const now = nowIso();
    const due = new Date();
    due.setDate(due.getDate() + 30);
    due.setHours(12, 0, 0, 0);
    await store.save('deadlines', {
      id: newId('deadline'), type: 'Controllo', parentId: parent.id,
      title: `Controllo dopo ${report.title}`, dueAt: due.toISOString(),
      responsibleId: store.currentMemberId, reminderDays: 7, status: 'Da fare',
      linkedType: 'report', linkedId: report.id, notes: report.notes,
      notificationId: null, completedAt: null, isDemo: 0, createdAt: now, updatedAt: now,
    });
    setFeedback('Scadenza di controllo creata tra 30 giorni: la trovi in Oggi e puoi modificarne la data.');
  }

  return (
    <>
      <Field
        label="Cerca referti" value={search} onChangeText={setSearch}
        placeholder="Titolo, struttura, medico…"
      />
      <ChipRow
        options={[{ label: 'Tutte', value: 'all' }, ...reportCategories.map((v) => ({ label: v, value: v }))]}
        value={category} onChange={setCategory}
      />
      <Button
        label="+ Aggiungi referto"
        onPress={() => { setEditing(null); setFormVisible(true); }}
      />
      {feedback ? <Card tone="soft"><Body>{feedback}</Body></Card> : null}
      {reports.length === 0 ? (
        <Empty
          text={query || category !== 'all'
            ? 'Nessun referto trovato con questa ricerca.'
            : 'Nessun referto in questa scheda: aggiungi titolo e data, e sul telefono anche il PDF o la foto.'}
          actionLabel="+ Aggiungi referto"
          onAction={() => { setEditing(null); setFormVisible(true); }}
        />
      ) : reports.map((report) => (
        <Card key={report.id}>
          <View style={{ gap: 3 }}>
            <Text style={[styles.body, { fontWeight: '700' }]}>{report.title}</Text>
            <Small>
              {formatDate(report.reportDate)}
              {report.facility ? ` · ${report.facility}` : ''}
              {report.doctor ? ` · ${report.doctor}` : ''}
            </Small>
            {report.notes ? <Body muted>{report.notes}</Body> : null}
            <View style={styles.row}>
              <Badge label={report.category} />
              {report.showToDoctor ? <Badge label="Da mostrare al medico" tone="primary" /> : null}
              {report.fileName ? <Badge label={`File: ${report.fileName}`} /> : null}
              {report.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
            </View>
          </View>
          <Toggle
            label="Da mostrare al medico" value={report.showToDoctor === 1}
            onChange={() => void toggleShow(report)}
          />
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button label="Dettaglio" kind="secondary" small onPress={() => setDetail(report)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Crea controllo" kind="ghost" small onPress={() => void createControl(report)} />
            </View>
          </View>
          <View style={styles.row}>
            <Button
              label="Modifica" kind="ghost" small
              onPress={() => { setEditing(report); setFormVisible(true); }}
            />
            <Button
              label="Elimina" kind="ghost" small
              onPress={() => askDelete(report.title, () => {
                void store.deleteLocalFile(report.fileUri);
                void store.remove('medical_reports', report.id);
              })}
            />
          </View>
        </Card>
      ))}
      <ReportFormModal
        visible={formVisible} report={editing} parent={parent}
        onClose={() => setFormVisible(false)}
      />
      <FormModal
        visible={detail !== null} title={detail?.title ?? 'Referto'} saveLabel="Chiudi"
        onClose={() => setDetail(null)} onSave={() => setDetail(null)}
      >
        {detail ? (
          <>
            <Body>{detail.category} · {formatDate(detail.reportDate)}</Body>
            {[detail.facility, detail.doctor].filter(Boolean).length > 0 ? (
              <Body muted>{[detail.facility, detail.doctor].filter(Boolean).join(' · ')}</Body>
            ) : null}
            {detail.notes ? <Body>{detail.notes}</Body> : null}
            {detail.fileUri ? (
              <Button
                label={`Apri / condividi ${detail.fileName ?? 'file'}`}
                onPress={() => {
                  void openLocalFile(detail.fileUri as string, detail.fileName ?? detail.title)
                    .then((ok) => {
                      if (!ok) setFeedback('File non apribile qui: gli allegati si aprono dall’app sul telefono.');
                    });
                }}
              />
            ) : (
              <Body muted>
                Nessun file allegato.
                {Platform.OS === 'web' ? ' Sul web puoi salvare solo i dati del referto: allega il file dall’app sul telefono.' : ''}
              </Body>
            )}
            <Card tone="warn"><Body>Privacy: condividi il referto solo con chi deve vederlo.</Body></Card>
          </>
        ) : null}
      </FormModal>
      {confirmModal}
    </>
  );
}

function ReportFormModal(props: {
  visible: boolean; report: MedicalReport | null; parent: Parent; onClose: () => void;
}) {
  if (!props.visible) return null;
  return <ReportFormModalInner {...props} />;
}

function ReportFormModalInner({ visible, report, parent, onClose }: {
  visible: boolean; report: MedicalReport | null; parent: Parent; onClose: () => void;
}) {
  const store = useAppStore();
  const [form, setForm] = useState(() => (report ? {
    title: report.title, category: report.category,
    date: report.reportDate ? toDateInput(report.reportDate) : toDateInput(),
    facility: report.facility, doctor: report.doctor, notes: report.notes,
    showToDoctor: report.showToDoctor === 1, fileUri: report.fileUri ?? '',
    fileName: report.fileName ?? '', mimeType: report.mimeType ?? '',
  } : {
    title: '', category: 'Esame', date: toDateInput(), facility: '', doctor: '',
    notes: '', showToDoctor: false, fileUri: '', fileName: '', mimeType: '',
  }));
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function attach() {
    const asset = await pickDocument();
    if (!asset) return;
    const localUri = await store.copyAttachmentLocally(asset.uri, asset.name);
    set({ fileUri: localUri, fileName: asset.name, mimeType: asset.mimeType ?? '' });
  }

  async function save() {
    if (!form.title.trim()) { setError('Scrivi il titolo del referto, per esempio “Esami del sangue”.'); return; }
    if (!isValidDateInput(form.date)) {
      setError('Data non valida: scrivila come AAAA-MM-GG.');
      return;
    }
    const now = nowIso();
    await store.save('medical_reports', {
      id: report?.id ?? newId('report'), parentId: parent.id, title: form.title.trim(),
      category: form.category, reportDate: fromDateTimeInputs(form.date, '12:00'),
      facility: form.facility.trim(), doctor: form.doctor.trim(), notes: form.notes.trim(),
      fileUri: form.fileUri || null, fileName: form.fileName || null,
      mimeType: form.mimeType || null,
      showToDoctor: form.showToDoctor ? 1 : 0,
      linkedPlanId: report?.linkedPlanId ?? null,
      isDemo: 0, createdAt: report?.createdAt ?? now, updatedAt: now,
    });
    onClose();
  }

  return (
    <FormModal
      visible={visible}
      title={report ? 'Modifica referto' : 'Nuovo referto'}
      error={error} onClose={onClose} onSave={() => void save()}
    >
      <Field label="Titolo" value={form.title} onChangeText={(v) => set({ title: v })} />
      <Field label="Data (AAAA-MM-GG)" value={form.date} onChangeText={(v) => set({ date: v })} />
      <SelectField
        label="Categoria" value={form.category}
        options={reportCategories.map((v) => ({ label: v, value: v }))}
        onChange={(v) => set({ category: v })}
      />
      <Toggle
        label="Da mostrare al medico" value={form.showToDoctor}
        onChange={(v) => set({ showToDoctor: v })}
        description="Compare nel riepilogo per il medico."
      />
      {Platform.OS === 'web' ? (
        <Card tone="soft">
          <Body>
            Sul web puoi salvare solo i dati del referto (titolo, data, note):
            il file PDF o la foto si allegano dall’app sul telefono.
          </Body>
        </Card>
      ) : (
        <>
          <Button
            label={form.fileName ? `File: ${form.fileName}` : 'Scegli documento o foto'}
            kind="secondary" small onPress={() => void attach()}
          />
          <Small>Il file viene copiato nello spazio privato dell’app su questo telefono.</Small>
        </>
      )}
      <MoreOptions>
        <Field label="Struttura" value={form.facility} onChangeText={(v) => set({ facility: v })} />
        <Field label="Medico" value={form.doctor} onChangeText={(v) => set({ doctor: v })} />
        <Field label="Note" value={form.notes} onChangeText={(v) => set({ notes: v })} multiline />
      </MoreOptions>
    </FormModal>
  );
}
