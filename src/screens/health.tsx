import React, { useMemo, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { DeadlineCard, SelectField, confirmDelete, parentOptions } from '../components/common';
import {
  Badge, Body, Button, Card, ChipRow, Empty, Field, FormModal, Screen,
  SectionTitle, Small, Toggle, colors, styles,
} from '../components/ui';
import { newId, nowIso } from '../lib/db';
import { useStore } from '../lib/store';
import type {
  AnamnesisEntry, MedicalReport, Medication, TreatmentPlan,
} from '../lib/types';
import {
  formatDate, formatDateTime, fromDateTimeInputs, parseNumber, toDateInput, toTimeInput, urgencyLabel,
} from '../lib/utils';

type Section = 'farmaci' | 'piani' | 'anamnesi' | 'referti';

async function pickDocument() {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*', 'text/plain'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets[0]) return null;
  return result.assets[0];
}

async function openLocalFile(uri: string, name: string) {
  try {
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { dialogTitle: name });
    } else {
      Alert.alert('Apertura non disponibile', 'Su questo dispositivo non è disponibile l’apertura/condivisione del file.');
    }
  } catch {
    Alert.alert('File non aperto', 'Il file resta salvato nell’app, ma non è stato possibile aprirlo ora.');
  }
}

export function HealthScreen() {
  const store = useStore();
  const [section, setSection] = useState<Section>('farmaci');
  const [parentId, setParentId] = useState(store.data.parents[0]?.id ?? '');
  const effectiveParentId = store.data.parents.some((p) => p.id === parentId)
    ? parentId : store.data.parents[0]?.id ?? '';
  const parent = store.data.parents.find((p) => p.id === effectiveParentId);

  return (
    <Screen title="Salute" subtitle={parent ? `Scheda separata di ${parent.name.replace(' (esempio)', '')}.` : 'Schede salute separate per genitore.'}>
      <ChipRow options={parentOptions(store.data.parents, false)} value={effectiveParentId} onChange={setParentId} />
      <ChipRow
        options={[
          { label: 'Farmaci', value: 'farmaci' },
          { label: 'Piani terapeutici', value: 'piani' },
          { label: 'Anamnesi', value: 'anamnesi' },
          { label: 'Referti', value: 'referti' },
        ]}
        value={section} onChange={setSection}
      />
      {section === 'farmaci' ? <Medications parentId={effectiveParentId} /> : null}
      {section === 'piani' ? <Plans parentId={effectiveParentId} /> : null}
      {section === 'anamnesi' ? <Anamnesis parentId={effectiveParentId} /> : null}
      {section === 'referti' ? <Reports parentId={effectiveParentId} /> : null}
    </Screen>
  );
}

function Medications({ parentId }: { parentId: string }) {
  const store = useStore();
  const [visible, setVisible] = useState(false);
  const [editing, setEditing] = useState<Medication | null>(null);
  const [form, setForm] = useState({
    name: '', dose: '', schedule: '', stock: '0', stockUnit: 'compresse',
    lowThreshold: '7', purchaseQuantity: '30', notes: '', active: true,
  });
  const medications = store.data.medications.filter((m) => m.parentId === parentId);
  const deadlines = store.data.deadlines.filter(
    (d) => d.parentId === parentId && d.type === 'Farmaco da comprare' && d.status === 'Da fare',
  );

  function open(med?: Medication) {
    setEditing(med ?? null);
    setForm(med ? {
      name: med.name, dose: med.dose, schedule: med.schedule, stock: String(med.stock),
      stockUnit: med.stockUnit, lowThreshold: String(med.lowThreshold),
      purchaseQuantity: String(med.purchaseQuantity), notes: med.notes, active: med.active === 1,
    } : {
      name: '', dose: '', schedule: '', stock: '0', stockUnit: 'compresse',
      lowThreshold: '7', purchaseQuantity: '30', notes: '', active: true,
    });
    setVisible(true);
  }

  async function save() {
    if (!form.name.trim()) { Alert.alert('Nome mancante', 'Scrivi il nome del farmaco.'); return; }
    const now = nowIso();
    const medication: Medication = {
      id: editing?.id ?? newId('medication'), parentId, name: form.name.trim(),
      dose: form.dose.trim(), schedule: form.schedule.trim(),
      stock: parseNumber(form.stock), stockUnit: form.stockUnit.trim() || 'unità',
      lowThreshold: parseNumber(form.lowThreshold, 7),
      purchaseQuantity: parseNumber(form.purchaseQuantity, 30),
      notes: form.notes.trim(), active: form.active ? 1 : 0,
      lastPurchasedAt: editing?.lastPurchasedAt ?? null, isDemo: 0,
      createdAt: editing?.createdAt ?? now, updatedAt: now,
    };
    await store.save('medications', medication as unknown as Record<string, unknown>);
    await store.ensureMedicationDeadline(medication);
    setVisible(false);
  }

  async function markPurchased(med: Medication) {
    const deadline = store.data.deadlines.find(
      (d) => d.status === 'Da fare' && d.linkedType === 'medication' && d.linkedId === med.id,
    );
    if (deadline) {
      await store.completeDeadline(deadline);
    } else {
      const now = nowIso();
      await store.save('medications', {
        ...med, stock: med.stock + med.purchaseQuantity, lastPurchasedAt: now, updatedAt: now,
      } as unknown as Record<string, unknown>);
      await store.addDiaryNote(parentId, `Farmaco ritirato: ${med.name}`, `Scorta aggiornata di ${med.purchaseQuantity} ${med.stockUnit}.`);
    }
  }

  return (
    <>
      <Button label="Aggiungi farmaco" onPress={() => open()} />
      {deadlines.map((d) => <DeadlineCard key={d.id} deadline={d} />)}
      {medications.length === 0 ? <Empty text="Nessun farmaco in questa scheda." /> : medications.map((med) => {
        const low = med.active === 1 && med.stock <= med.lowThreshold;
        return (
          <Card key={med.id} tone={low ? 'warn' : undefined}>
            <View style={styles.row}>
              <Badge label={med.active ? 'In uso' : 'Sospeso'} tone={med.active ? 'primary' : 'soft'} />
              {low ? <Badge label="Scorta bassa" tone="danger" /> : null}
              {med.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
            </View>
            <Body>{med.name}{med.dose ? ` · ${med.dose}` : ''}</Body>
            <Small>{med.schedule || 'Orari non indicati'} · Scorta: {med.stock} {med.stockUnit}</Small>
            {med.lastPurchasedAt ? <Small>Ultimo acquisto: {formatDate(med.lastPurchasedAt)}</Small> : null}
            {med.notes ? <Body muted>{med.notes}</Body> : null}
            <Button label="Segna ritirato / comprato" onPress={() => void markPurchased(med)} />
            {low ? <Button label="Crea promemoria acquisto" kind="secondary" onPress={() => void store.ensureMedicationDeadline(med)} /> : null}
            <View style={styles.row}>
              <View style={{ flex: 1 }}><Button label="Modifica" kind="ghost" onPress={() => open(med)} /></View>
              <View style={{ flex: 1 }}><Button label="Elimina" kind="ghost" onPress={() => confirmDelete(med.name, () => void store.remove('medications', med.id))} /></View>
            </View>
          </Card>
        );
      })}
      <FormModal visible={visible} title={editing ? 'Modifica farmaco' : 'Nuovo farmaco'} onClose={() => setVisible(false)} onSave={() => void save()}>
        <Field label="Nome" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
        <Field label="Dose" value={form.dose} onChangeText={(v) => setForm({ ...form, dose: v })} placeholder="Es. 1 compressa" />
        <Field label="Orari" value={form.schedule} onChangeText={(v) => setForm({ ...form, schedule: v })} placeholder="Es. Mattina e sera" />
        <Field label="Scorta attuale" value={form.stock} onChangeText={(v) => setForm({ ...form, stock: v })} keyboardType="numeric" />
        <Field label="Unità" value={form.stockUnit} onChangeText={(v) => setForm({ ...form, stockUnit: v })} />
        <Field label="Avvisa quando scende a" value={form.lowThreshold} onChangeText={(v) => setForm({ ...form, lowThreshold: v })} keyboardType="numeric" />
        <Field label="Quantità di un acquisto" value={form.purchaseQuantity} onChangeText={(v) => setForm({ ...form, purchaseQuantity: v })} keyboardType="numeric" />
        <Field label="Note" value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} multiline />
        <Toggle label="Farmaco in uso" value={form.active} onChange={(v) => setForm({ ...form, active: v })} />
      </FormModal>
    </>
  );
}

function Plans({ parentId }: { parentId: string }) {
  const store = useStore();
  const [visible, setVisible] = useState(false);
  const [editing, setEditing] = useState<TreatmentPlan | null>(null);
  const [form, setForm] = useState({
    title: '', doctor: '', facility: '', starts: toDateInput(), expires: toDateInput(),
    renewalMonths: '6', checkFrequency: '', notes: '', medicationIds: [] as string[],
    attachmentUri: '', attachmentName: '',
  });
  const plans = store.data.plans.filter((p) => p.parentId === parentId);
  const medications = store.data.medications.filter((m) => m.parentId === parentId);
  const deadlines = store.data.deadlines.filter(
    (d) => d.parentId === parentId && d.type === 'Piano da rinnovare' && d.status === 'Da fare',
  );

  function open(plan?: TreatmentPlan) {
    setEditing(plan ?? null);
    setForm(plan ? {
      title: plan.title, doctor: plan.doctor, facility: plan.facility,
      starts: toDateInput(plan.startsAt), expires: toDateInput(plan.expiresAt),
      renewalMonths: String(plan.renewalMonths), checkFrequency: plan.controls,
      notes: plan.notes,
      medicationIds: plan.medicationIds.split(',').filter(Boolean),
      attachmentUri: plan.attachmentUri ?? '', attachmentName: plan.attachmentName ?? '',
    } : {
      title: '', doctor: '', facility: '', starts: toDateInput(), expires: toDateInput(),
      renewalMonths: '6', checkFrequency: '', notes: '', medicationIds: [],
      attachmentUri: '', attachmentName: '',
    });
    setVisible(true);
  }

  async function attach() {
    const asset = await pickDocument();
    if (!asset) return;
    const localUri = await store.copyAttachmentLocally(asset.uri, asset.name);
    setForm({ ...form, attachmentUri: localUri, attachmentName: asset.name });
  }

  async function save() {
    if (!form.title.trim()) { Alert.alert('Titolo mancante', 'Scrivi il nome del piano terapeutico.'); return; }
    const now = nowIso();
    const plan: TreatmentPlan = {
      id: editing?.id ?? newId('plan'), parentId, title: form.title.trim(),
      doctor: form.doctor.trim(), facility: form.facility.trim(),
      startsAt: fromDateTimeInputs(form.starts, '09:00'),
      expiresAt: fromDateTimeInputs(form.expires, '12:00'),
      renewalMonths: Math.max(1, parseNumber(form.renewalMonths, 6)),
      controls: form.checkFrequency.trim(), notes: form.notes.trim(),
      medicationIds: form.medicationIds.join(','),
      attachmentUri: form.attachmentUri || null, attachmentName: form.attachmentName || null, attachmentMime: null,
      isDemo: 0, createdAt: editing?.createdAt ?? now, updatedAt: now,
    };
    await store.save('treatment_plans', plan as unknown as Record<string, unknown>);
    await store.ensurePlanDeadline(plan);
    setVisible(false);
  }

  async function renew(plan: TreatmentPlan) {
    const deadline = store.data.deadlines.find(
      (d) => d.status === 'Da fare' && d.linkedType === 'plan' && d.linkedId === plan.id,
    );
    if (deadline) await store.completeDeadline(deadline);
    else {
      await store.ensurePlanDeadline(plan);
      Alert.alert('Promemoria creato', 'Trovi il rinnovo tra le scadenze e puoi segnarlo fatto da lì.');
    }
  }

  return (
    <>
      <Button label="Aggiungi piano terapeutico" onPress={() => open()} />
      {deadlines.map((d) => <DeadlineCard key={d.id} deadline={d} />)}
      {plans.length === 0 ? <Empty text="Nessun piano terapeutico." /> : plans.map((plan) => {
        const linked = medications.filter((m) => plan.medicationIds.split(',').includes(m.id));
        return (
          <Card key={plan.id}>
            <View style={styles.row}>
              <Badge label={`Scade ${urgencyLabel(plan.expiresAt).toLowerCase()}`} tone="warn" />
              {plan.isDemo ? <Badge label="Esempio" /> : null}
            </View>
            <Body>{plan.title}</Body>
            <Small>{[plan.doctor, plan.facility].filter(Boolean).join(' · ') || 'Medico/struttura non indicati'}</Small>
            <Small>Inizio {formatDate(plan.startsAt)} · Scadenza {formatDate(plan.expiresAt)} · Rinnovo ogni {plan.renewalMonths} mesi</Small>
            {plan.controls ? <Small>Controlli: {plan.controls}</Small> : null}
            <Body muted>Farmaci collegati: {linked.length ? linked.map((m) => m.name).join(', ') : 'nessuno'}</Body>
            {plan.notes ? <Body muted>{plan.notes}</Body> : null}
            {plan.attachmentUri ? (
              <Button label={`Apri allegato: ${plan.attachmentName ?? 'documento'}`} kind="secondary" onPress={() => void openLocalFile(plan.attachmentUri!, plan.attachmentName ?? plan.title)} />
            ) : null}
            <Button label="Segna rinnovato" onPress={() => void renew(plan)} />
            <View style={styles.row}>
              <View style={{ flex: 1 }}><Button label="Modifica" kind="ghost" onPress={() => open(plan)} /></View>
              <View style={{ flex: 1 }}>
                <Button label="Elimina" kind="ghost" onPress={() => confirmDelete(plan.title, () => {
                  void store.deleteLocalFile(plan.attachmentUri);
                  void store.remove('treatment_plans', plan.id);
                })} />
              </View>
            </View>
          </Card>
        );
      })}
      <FormModal visible={visible} title={editing ? 'Modifica piano' : 'Nuovo piano terapeutico'} onClose={() => setVisible(false)} onSave={() => void save()}>
        <Field label="Titolo" value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} />
        <Field label="Medico" value={form.doctor} onChangeText={(v) => setForm({ ...form, doctor: v })} />
        <Field label="Struttura" value={form.facility} onChangeText={(v) => setForm({ ...form, facility: v })} />
        <Field label="Data inizio (AAAA-MM-GG)" value={form.starts} onChangeText={(v) => setForm({ ...form, starts: v })} />
        <Field label="Data scadenza (AAAA-MM-GG)" value={form.expires} onChangeText={(v) => setForm({ ...form, expires: v })} />
        <Field label="Rinnovo ogni mesi" value={form.renewalMonths} onChangeText={(v) => setForm({ ...form, renewalMonths: v })} keyboardType="numeric" />
        <Field label="Controlli periodici" value={form.checkFrequency} onChangeText={(v) => setForm({ ...form, checkFrequency: v })} placeholder="Es. Ogni 3 mesi" />
        <Body>Farmaci collegati</Body>
        {medications.length === 0 ? <Small>Aggiungi prima i farmaci nella sezione Farmaci.</Small> : medications.map((med) => (
          <Toggle
            key={med.id} label={med.name}
            value={form.medicationIds.includes(med.id)}
            onChange={(on) => setForm({
              ...form,
              medicationIds: on
                ? [...form.medicationIds, med.id]
                : form.medicationIds.filter((id) => id !== med.id),
            })}
          />
        ))}
        <Field label="Note" value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} multiline />
        <Button label={form.attachmentName ? `Allegato: ${form.attachmentName}` : 'Allega documento o foto'} kind="secondary" onPress={() => void attach()} />
      </FormModal>
    </>
  );
}

const anamnesisCategories = [
  'Patologia', 'Allergia', 'Intervento o ricovero', 'Esame rilevante',
  'Ausilio o dispositivo', 'Medico', 'Nota',
];

function buildDoctorSummary(parentId: string, store: ReturnType<typeof useStore>): string {
  const parent = store.data.parents.find((p) => p.id === parentId);
  const entries = store.data.anamnesis.filter((e) => e.parentId === parentId);
  const byCategory = (category: string) => entries.filter((e) => e.category === category);
  const lines: string[] = [
    `RIEPILOGO PER IL MEDICO — ${parent?.name.replace(' (esempio)', '') ?? ''}`,
    `Aggiornato il ${formatDateTime(new Date().toISOString())}`,
    '',
  ];
  const allergies = byCategory('Allergia');
  lines.push('ALLERGIE');
  lines.push(...(allergies.length ? allergies.map((e) => `- ${e.title}${e.detail ? `: ${e.detail}` : ''}`) : ['- Nessuna allergia registrata']));
  lines.push('', 'PATOLOGIE');
  const pathologies = byCategory('Patologia');
  lines.push(...(pathologies.length ? pathologies.map((e) => `- ${e.title}${e.detail ? `: ${e.detail}` : ''}`) : ['- Nessuna patologia registrata']));
  lines.push('', 'FARMACI ATTUALI');
  const meds = store.data.medications.filter((m) => m.parentId === parentId && m.active === 1);
  lines.push(...(meds.length ? meds.map((m) => `- ${m.name}${m.dose ? ` ${m.dose}` : ''}${m.schedule ? ` · ${m.schedule}` : ''}`) : ['- Nessun farmaco registrato']));
  lines.push('', 'PIANI TERAPEUTICI ATTIVI');
  const plans = store.data.plans.filter((p) => p.parentId === parentId);
  lines.push(...(plans.length ? plans.map((p) => `- ${p.title} · scadenza ${formatDate(p.expiresAt)}${p.doctor ? ` · ${p.doctor}` : ''}`) : ['- Nessun piano registrato']));
  for (const category of ['Intervento o ricovero', 'Esame rilevante', 'Ausilio o dispositivo', 'Medico', 'Nota']) {
    const items = byCategory(category);
    if (!items.length) continue;
    lines.push('', category.toUpperCase());
    lines.push(...items.map((e) => `- ${e.title}${e.eventDate ? ` (${formatDate(e.eventDate)})` : ''}${e.detail ? `: ${e.detail}` : ''}`));
  }
  const reports = store.data.reports.filter((r) => r.parentId === parentId && r.showToDoctor === 1);
  if (reports.length) {
    lines.push('', 'REFERTI DA MOSTRARE');
    lines.push(...reports.map((r) => `- ${r.title} · ${formatDate(r.reportDate)}${r.facility ? ` · ${r.facility}` : ''}`));
  }
  if (parent?.communication) lines.push('', 'COME COMUNICARE MEGLIO', parent.communication);
  lines.push('', 'Documento preparato dalla famiglia. Verificare sempre con la documentazione originale.');
  return lines.join('\n');
}

function Anamnesis({ parentId }: { parentId: string }) {
  const store = useStore();
  const [visible, setVisible] = useState(false);
  const [summaryVisible, setSummaryVisible] = useState(false);
  const [editing, setEditing] = useState<AnamnesisEntry | null>(null);
  const [form, setForm] = useState({ category: 'Patologia', title: '', details: '', date: '' });
  const entries = store.data.anamnesis.filter((e) => e.parentId === parentId);
  const allergies = entries.filter((e) => e.category === 'Allergia');
  const meds = store.data.medications.filter((m) => m.parentId === parentId && m.active === 1);
  const last = entries[0];
  const summary = useMemo(() => buildDoctorSummary(parentId, store), [parentId, store]);

  function open(entry?: AnamnesisEntry) {
    setEditing(entry ?? null);
    setForm(entry ? {
      category: entry.category, title: entry.title, details: entry.detail,
      date: entry.eventDate ? toDateInput(entry.eventDate) : '',
    } : { category: 'Patologia', title: '', details: '', date: '' });
    setVisible(true);
  }

  async function save() {
    if (!form.title.trim()) { Alert.alert('Titolo mancante', 'Scrivi la voce da aggiungere.'); return; }
    const now = nowIso();
    await store.save('anamnesis_entries', {
      id: editing?.id ?? newId('anamnesis'), parentId, category: form.category,
      title: form.title.trim(), details: form.details.trim(),
      eventDate: form.date ? fromDateTimeInputs(form.date, '12:00') : '',
      updatedById: store.currentMemberId, isDemo: 0,
      createdAt: editing?.createdAt ?? now, updatedAt: now,
    });
    setVisible(false);
  }

  return (
    <>
      <Card tone="warn">
        <Body>Allergie in evidenza</Body>
        {allergies.length === 0 ? <Body muted>Nessuna allergia registrata. Non significa che non ce ne siano: verifica con il medico.</Body>
          : allergies.map((e) => <Body key={e.id}>• {e.title}{e.detail ? ` — ${e.detail}` : ''}</Body>)}
      </Card>
      <Card tone="soft">
        <Body>Farmaci attuali collegati</Body>
        {meds.length === 0 ? <Body muted>Nessun farmaco in uso registrato.</Body>
          : meds.map((m) => <Body key={m.id}>• {m.name}{m.dose ? ` ${m.dose}` : ''}{m.schedule ? ` · ${m.schedule}` : ''}</Body>)}
        {last ? <Small>Ultimo aggiornamento: {formatDateTime(last.updatedAt)} · {store.memberName(last.updatedById)}</Small> : null}
      </Card>
      <Button label="Riepilogo per il medico" onPress={() => setSummaryVisible(true)} />
      <Button label="Aggiungi voce anamnesi" kind="secondary" onPress={() => open()} />
      {entries.length === 0 ? <Empty text="Nessuna voce di anamnesi." /> : entries.map((entry) => (
        <Card key={entry.id} tone={entry.category === 'Allergia' ? 'warn' : undefined}>
          <View style={styles.row}><Badge label={entry.category} tone={entry.category === 'Allergia' ? 'danger' : 'soft'} />{entry.isDemo ? <Badge label="Esempio" /> : null}</View>
          <Body>{entry.title}</Body>
          {entry.eventDate ? <Small>{formatDate(entry.eventDate)}</Small> : null}
          {entry.detail ? <Body muted>{entry.detail}</Body> : null}
          <Small>Aggiornato da {store.memberName(entry.updatedById)} · {formatDateTime(entry.updatedAt)}</Small>
          <View style={styles.row}>
            <View style={{ flex: 1 }}><Button label="Modifica" kind="ghost" onPress={() => open(entry)} /></View>
            <View style={{ flex: 1 }}><Button label="Elimina" kind="ghost" onPress={() => confirmDelete(entry.title, () => void store.remove('anamnesis_entries', entry.id))} /></View>
          </View>
        </Card>
      ))}
      <FormModal visible={visible} title={editing ? 'Modifica voce' : 'Nuova voce anamnesi'} onClose={() => setVisible(false)} onSave={() => void save()}>
        <SelectField label="Categoria" value={form.category} options={anamnesisCategories.map((v) => ({ label: v, value: v }))} onChange={(v) => setForm({ ...form, category: v })} />
        <Field label="Titolo" value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} />
        <Field label="Dettagli" value={form.details} onChangeText={(v) => setForm({ ...form, details: v })} multiline />
        <Field label="Data evento facoltativa (AAAA-MM-GG)" value={form.date} onChangeText={(v) => setForm({ ...form, date: v })} />
      </FormModal>
      <FormModal
        visible={summaryVisible} title="Riepilogo per il medico" saveLabel="Condividi / copia"
        onClose={() => setSummaryVisible(false)}
        onSave={() => void Share.share({ title: 'Riepilogo per il medico', message: summary })}
      >
        <Card tone="warn">
          <Body>Privacy: mostra o condividi solo ciò che serve. Controlla il testo prima di inviarlo.</Body>
        </Card>
        <Body>{summary}</Body>
      </FormModal>
    </>
  );
}

const reportCategories = ['Esame', 'Visita', 'Immagini', 'Laboratorio', 'Altro'];

function Reports({ parentId }: { parentId: string }) {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [visible, setVisible] = useState(false);
  const [detail, setDetail] = useState<MedicalReport | null>(null);
  const [editing, setEditing] = useState<MedicalReport | null>(null);
  const [form, setForm] = useState({
    title: '', category: 'Esame', date: toDateInput(), facility: '', doctor: '',
    notes: '', showToDoctor: false, fileUri: '', fileName: '', mimeType: '', fileSize: 0,
  });
  const reports = store.data.reports.filter((r) => {
    const text = `${r.title} ${r.facility} ${r.doctor} ${r.notes}`.toLowerCase();
    return r.parentId === parentId
      && (category === 'all' || r.category === category)
      && text.includes(search.trim().toLowerCase());
  });

  function open(report?: MedicalReport) {
    setEditing(report ?? null);
    setForm(report ? {
      title: report.title, category: report.category, date: toDateInput(report.reportDate),
      facility: report.facility, doctor: report.doctor, notes: report.notes,
      showToDoctor: report.showToDoctor === 1, fileUri: report.fileUri ?? '',
      fileName: report.fileName ?? '', mimeType: report.mimeType ?? '', fileSize: 0,
    } : {
      title: '', category: 'Esame', date: toDateInput(), facility: '', doctor: '',
      notes: '', showToDoctor: false, fileUri: '', fileName: '', mimeType: '', fileSize: 0,
    });
    setVisible(true);
  }

  async function attach() {
    const asset = await pickDocument();
    if (!asset) return;
    const localUri = await store.copyAttachmentLocally(asset.uri, asset.name);
    setForm({
      ...form, fileUri: localUri, fileName: asset.name,
      mimeType: asset.mimeType ?? '', fileSize: asset.size ?? 0,
    });
  }

  async function save() {
    if (!form.title.trim()) { Alert.alert('Titolo mancante', 'Scrivi il titolo del referto.'); return; }
    const now = nowIso();
    await store.save('medical_reports', {
      id: editing?.id ?? newId('report'), parentId, title: form.title.trim(),
      category: form.category, reportDate: fromDateTimeInputs(form.date, '12:00'),
      facility: form.facility.trim(), doctor: form.doctor.trim(), notes: form.notes.trim(),
      fileUri: form.fileUri || null, fileName: form.fileName || null,
      mimeType: form.mimeType || null,
      showToDoctor: form.showToDoctor ? 1 : 0, linkedPlanId: editing?.linkedPlanId ?? null,
      isDemo: 0, createdAt: editing?.createdAt ?? now, updatedAt: now,
    });
    setVisible(false);
  }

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
      id: newId('deadline'), type: 'Controllo', parentId,
      title: `Controllo dopo ${report.title}`, dueAt: due.toISOString(),
      responsibleId: store.currentMemberId, reminderDays: 7, status: 'Da fare',
      linkedType: 'report', linkedId: report.id, notes: report.notes,
      notificationId: null, completedAt: null, isDemo: 0, createdAt: now, updatedAt: now,
    });
    Alert.alert('Scadenza creata', 'Trovi il controllo tra le scadenze, tra 30 giorni. Puoi modificarne la data in Agenda.');
  }

  return (
    <>
      <Field label="Cerca referti" value={search} onChangeText={setSearch} placeholder="Titolo, struttura, medico…" />
      <ChipRow
        options={[{ label: 'Tutte', value: 'all' }, ...reportCategories.map((v) => ({ label: v, value: v }))]}
        value={category} onChange={setCategory}
      />
      <Button label="Aggiungi referto" onPress={() => open()} />
      {reports.length === 0 ? <Empty text="Nessun referto trovato." /> : reports.map((report) => (
        <Card key={report.id}>
          <View style={styles.row}>
            <Badge label={report.category} />
            {report.showToDoctor ? <Badge label="Da mostrare al medico" tone="primary" /> : null}
            {report.isDemo ? <Badge label="Esempio" tone="warn" /> : null}
          </View>
          <Body>{report.title}</Body>
          <Small>{formatDate(report.reportDate)}{report.facility ? ` · ${report.facility}` : ''}{report.doctor ? ` · ${report.doctor}` : ''}</Small>
          {report.notes ? <Body muted>{report.notes}</Body> : null}
          <Button label="Apri dettaglio" kind="secondary" onPress={() => setDetail(report)} />
          <Toggle label="Da mostrare al medico" value={report.showToDoctor === 1} onChange={() => void toggleShow(report)} />
          <Button label="Crea controllo collegato" kind="secondary" onPress={() => void createControl(report)} />
          <View style={styles.row}>
            <View style={{ flex: 1 }}><Button label="Modifica" kind="ghost" onPress={() => open(report)} /></View>
            <View style={{ flex: 1 }}>
              <Button label="Elimina" kind="ghost" onPress={() => confirmDelete(report.title, () => {
                void store.deleteLocalFile(report.fileUri);
                void store.remove('medical_reports', report.id);
              })} />
            </View>
          </View>
        </Card>
      ))}
      <FormModal visible={visible} title={editing ? 'Modifica referto' : 'Nuovo referto'} onClose={() => setVisible(false)} onSave={() => void save()}>
        <Field label="Titolo" value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} />
        <SelectField label="Categoria" value={form.category} options={reportCategories.map((v) => ({ label: v, value: v }))} onChange={(v) => setForm({ ...form, category: v })} />
        <Field label="Data (AAAA-MM-GG)" value={form.date} onChangeText={(v) => setForm({ ...form, date: v })} />
        <Field label="Struttura" value={form.facility} onChangeText={(v) => setForm({ ...form, facility: v })} />
        <Field label="Medico" value={form.doctor} onChangeText={(v) => setForm({ ...form, doctor: v })} />
        <Field label="Note" value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} multiline />
        <Button label={form.fileName ? `File: ${form.fileName}` : 'Scegli documento o foto'} kind="secondary" onPress={() => void attach()} />
        <Small>Il file viene copiato nello spazio privato dell’app su questo telefono.</Small>
        <Toggle label="Da mostrare al medico" value={form.showToDoctor} onChange={(v) => setForm({ ...form, showToDoctor: v })} />
      </FormModal>
      <FormModal
        visible={detail !== null} title={detail?.title ?? 'Referto'} saveLabel="Chiudi"
        onClose={() => setDetail(null)} onSave={() => setDetail(null)}
      >
        {detail ? (
          <>
            <Body>{detail.category} · {formatDate(detail.reportDate)}</Body>
            <Body muted>{[detail.facility, detail.doctor].filter(Boolean).join(' · ')}</Body>
            {detail.notes ? <Body>{detail.notes}</Body> : null}
            {detail.fileUri ? (
              <Button label={`Apri / condividi ${detail.fileName ?? 'file'}`} onPress={() => void openLocalFile(detail.fileUri!, detail.fileName ?? detail.title)} />
            ) : <Body muted>Nessun file allegato.</Body>}
            <Card tone="warn"><Body>Privacy: condividi il referto solo con chi deve vederlo.</Body></Card>
          </>
        ) : null}
      </FormModal>
    </>
  );
}
