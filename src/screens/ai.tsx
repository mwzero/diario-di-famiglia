import React, { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import {
  SelectField, cleanName, copyText, parentOptions, shareText, useAppStore,
} from '../components/common';
import {
  Badge, Body, Button, Card, ChipRow, Empty, Field, Screen, SectionTitle,
  Small, Toggle, colors, styles,
} from '../components/ui';
import type { Parent } from '../lib/types';
import { formatDate, formatDateTime } from '../lib/utils';

type QuestionType = 'nuovo-farmaco' | 'controllo-terapia' | 'preparare-visita' | 'referto' | 'libera';

const questionOptions: { label: string; value: QuestionType }[] = [
  { label: 'Nuovo farmaco compatibile?', value: 'nuovo-farmaco' },
  { label: 'Controllo terapia', value: 'controllo-terapia' },
  { label: 'Preparare una visita', value: 'preparare-visita' },
  { label: 'Spiegami un referto', value: 'referto' },
  { label: 'Domanda libera', value: 'libera' },
];

interface HistoryEntry {
  at: string;
  parentLabel: string;
  typeLabel: string;
  prompt: string;
}

function parseHistory(raw: string | undefined): HistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as HistoryEntry[];
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.prompt === 'string') : [];
  } catch {
    return [];
  }
}

export function AiScreen() {
  const store = useAppStore();
  const [parentId, setParentId] = useState(store.data.parents[0]?.id ?? '');
  const parent: Parent | undefined = store.data.parents.find((p) => p.id === parentId)
    ?? store.data.parents[0];
  const [type, setType] = useState<QuestionType>('nuovo-farmaco');
  const [newMedName, setNewMedName] = useState('');
  const [newMedDose, setNewMedDose] = useState('');
  const [newMedReason, setNewMedReason] = useState('');
  const [freeQuestion, setFreeQuestion] = useState('');
  const [reportId, setReportId] = useState('');
  // Dati opt-in: spenti di base, si accendono solo su scelta esplicita.
  const [includeAnamnesis, setIncludeAnamnesis] = useState(false);
  const [includeMeds, setIncludeMeds] = useState(false);
  const [includePlans, setIncludePlans] = useState(false);
  const [includeReports, setIncludeReports] = useState(false);
  const [includeNotes, setIncludeNotes] = useState(false);
  const [noNames, setNoNames] = useState(store.data.settings.aiNoNames !== '0');
  const [editedPrompt, setEditedPrompt] = useState('');
  const [edited, setEdited] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const history = parseHistory(store.data.settings.aiHistory);
  const reports = parent ? store.data.reports.filter((r) => r.parentId === parent.id) : [];
  const chosenReport = reports.find((r) => r.id === reportId);
  const anamnesis = parent ? store.data.anamnesis.filter((e) => e.parentId === parent.id) : [];
  const needsAnamnesis = type === 'nuovo-farmaco' || type === 'controllo-terapia' || type === 'preparare-visita';

  const includedSummary = useMemo(() => {
    const parts: string[] = [];
    if (includeAnamnesis) parts.push(`anamnesi e allergie (${anamnesis.length} voci)`);
    if (includeMeds) {
      const count = parent
        ? store.data.medications.filter((m) => m.parentId === parent.id && m.active === 1).length
        : 0;
      parts.push(`farmaci in uso (${count})`);
    }
    if (includePlans) {
      const count = parent ? store.data.plans.filter((p) => p.parentId === parent.id).length : 0;
      parts.push(`piani terapeutici (${count})`);
    }
    if (includeReports) parts.push(`referti (${reports.length})`);
    if (type === 'referto' && chosenReport) parts.push(`il referto scelto “${chosenReport.title}”`);
    if (includeNotes) parts.push('note recenti del diario (ultime 5)');
    return parts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [includeAnamnesis, includeMeds, includePlans, includeReports, includeNotes, type, reportId, parent?.id, store.data]);

  const generated = useMemo(() => {
    if (!parent) return '';
    return buildPrompt({
      store, parent, type, noNames,
      newMedName, newMedDose, newMedReason, freeQuestion,
      chosenReportId: reportId,
      includeAnamnesis, includeMeds, includePlans, includeReports, includeNotes,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parent?.id, type, noNames, newMedName, newMedDose, newMedReason, freeQuestion,
    reportId, includeAnamnesis, includeMeds, includePlans, includeReports, includeNotes, store.data]);

  // L'anteprima si aggiorna da sola finché l'utente non la modifica a mano.
  const prompt = edited ? editedPrompt : generated;

  function touchSelection() {
    setEdited(false);
    setFeedback(null);
  }

  async function rememberPrompt() {
    if (!parent || !prompt.trim()) return;
    const entry: HistoryEntry = {
      at: new Date().toISOString(),
      parentLabel: noNames ? 'Senza nomi' : cleanName(parent.name),
      typeLabel: questionOptions.find((o) => o.value === type)?.label ?? type,
      prompt: prompt.trim(),
    };
    const next = [entry, ...history].slice(0, 10);
    await store.setSetting('aiHistory', JSON.stringify(next));
  }

  async function copyPrompt() {
    const copied = await copyText(prompt);
    await rememberPrompt();
    setFeedback(copied
      ? 'Prompt copiato: incollalo nella tua AI (ChatGPT, Gemini, Claude…).'
      : 'Sul telefono si è aperta la condivisione: scegli la tua AI o dove incollare il prompt. La copia diretta non è disponibile in questa versione.');
  }

  async function sharePrompt() {
    await shareText('Prompt Diario di famiglia', prompt);
    await rememberPrompt();
    setFeedback('Prompt condiviso e salvato nello storico locale qui sotto.');
  }

  if (!parent) {
    return (
      <Screen title="Chiedi all’AI">
        <Empty
          text="Prima aggiungi una scheda genitore in Famiglia: il generatore prepara un prompt con i suoi dati, solo quelli che scegli tu."
          actionLabel="Vai in Famiglia"
          onAction={() => router.push('/famiglia')}
        />
      </Screen>
    );
  }

  return (
    <Screen title="Chiedi all’AI">
      <Body muted>
        Prepara un prompt da copiare nella tua AI. Niente viene inviato da
        questa app: scegli tu i dati e premi tu invio là.
      </Body>

      <SectionTitle>1 · Genitore e domanda</SectionTitle>
      <SelectField
        label="Genitore" value={parent.id}
        options={parentOptions(store.data.parents, false)}
        onChange={(v) => { setParentId(v); setReportId(''); touchSelection(); }}
      />
      <ChipRow
        options={questionOptions} value={type}
        onChange={(v) => { setType(v); touchSelection(); }}
      />
      {type === 'nuovo-farmaco' ? (
        <>
          <Field
            label="Nuovo farmaco (nome)" value={newMedName}
            onChangeText={(v) => { setNewMedName(v); touchSelection(); }}
            placeholder="Come sulla confezione o sulla ricetta"
          />
          <Field
            label="Dose proposta" value={newMedDose}
            onChangeText={(v) => { setNewMedDose(v); touchSelection(); }}
            placeholder="Es. 1 compressa la sera"
          />
          <Field
            label="Motivo / chi lo ha consigliato" value={newMedReason}
            onChangeText={(v) => { setNewMedReason(v); touchSelection(); }}
            placeholder="Es. Dolore al ginocchio, consigliato in farmacia"
          />
        </>
      ) : null}
      {type === 'referto' ? (
        reports.length === 0 ? (
          <Empty
            text="Nessun referto in questa scheda: aggiungilo in Famiglia › Referti, poi torna qui."
            actionLabel="Vai ai referti"
            onAction={() => router.push(`/famiglia?sezione=referti&genitore=${parent.id}&t=${Date.now()}`)}
          />
        ) : (
          <SelectField
            label="Referto da spiegare" value={reportId}
            options={reports.map((r) => ({ label: `${r.title} · ${formatDate(r.reportDate)}`, value: r.id }))}
            onChange={(v) => { setReportId(v); touchSelection(); }}
          />
        )
      ) : null}
      {type === 'libera' || type === 'preparare-visita' || type === 'controllo-terapia' ? (
        <Field
          label={type === 'libera' ? 'La tua domanda' : 'Dettagli facoltativi'}
          value={freeQuestion}
          onChangeText={(v) => { setFreeQuestion(v); touchSelection(); }}
          multiline
          placeholder={type === 'preparare-visita'
            ? 'Es. Visita cardiologica tra una settimana: cosa chiedere?'
            : 'Scrivi qui cosa vuoi chiedere…'}
        />
      ) : null}
      {needsAnamnesis && anamnesis.length === 0 ? (
        <Card tone="warn">
          <Body>
            Anamnesi vuota per {cleanName(parent.name)}: senza patologie e allergie
            la risposta dell’AI sarà generica e meno sicura.
          </Body>
          <Button
            label="Aggiungi anamnesi in Famiglia" kind="secondary" small
            onPress={() => router.push(`/famiglia?sezione=anamnesi&genitore=${parent.id}&t=${Date.now()}`)}
          />
        </Card>
      ) : null}

      <SectionTitle>2 · Dati da includere</SectionTitle>
      <Card>
        <Toggle
          label="Anamnesi e allergie" value={includeAnamnesis}
          onChange={(v) => { setIncludeAnamnesis(v); touchSelection(); }}
          description={`${anamnesis.length} voci in scheda`}
        />
        <Toggle
          label="Farmaci in uso" value={includeMeds}
          onChange={(v) => { setIncludeMeds(v); touchSelection(); }}
        />
        <Toggle
          label="Piani terapeutici" value={includePlans}
          onChange={(v) => { setIncludePlans(v); touchSelection(); }}
        />
        <Toggle
          label="Referti" value={includeReports}
          onChange={(v) => { setIncludeReports(v); touchSelection(); }}
          description="Titoli, date e note (non i file allegati)"
        />
        <Toggle
          label="Note recenti del diario" value={includeNotes}
          onChange={(v) => { setIncludeNotes(v); touchSelection(); }}
          description="Ultime 5 note di questa scheda"
        />
        <Toggle
          label="Senza nomi" value={noNames}
          onChange={(v) => { setNoNames(v); touchSelection(); }}
          description="Toglie i nomi di genitore e familiari dal prompt"
        />
      </Card>
      <Card tone="warn">
        <Body>
          Privacy: il prompt conterrà solo i dati accesi qui sopra. Quando lo
          incolli in un’AI esterna, quei dati escono da questo telefono e
          valgono le regole di quel servizio. Nel dubbio, lascia spento e
          usa “Senza nomi”.
        </Body>
      </Card>

      <SectionTitle>3 · Anteprima del prompt</SectionTitle>
      <Card tone="soft">
        <Body>
          Stai includendo: {includedSummary.length > 0 ? includedSummary.join(', ') : 'nessun dato della scheda'}
          {noNames ? ', senza nomi' : `, con il nome ${cleanName(parent.name)}`}.
        </Body>
      </Card>
      <Field
        label="Prompt (modificabile)" value={prompt}
        onChangeText={(v) => { setEditedPrompt(v); setEdited(true); }}
        multiline
      />
      {edited ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setEdited(false)}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: colors.primaryDark, fontWeight: '700', fontSize: 15 }}>
            Rigenera dalle scelte qui sopra
          </Text>
        </Pressable>
      ) : null}
      {feedback ? <Card tone="soft"><Body>{feedback}</Body></Card> : null}
      <Button label="Copia prompt" onPress={() => void copyPrompt()} />
      <Button label="Condividi prompt" kind="secondary" onPress={() => void sharePrompt()} />
      <Small>
        L’AI può sbagliare: il prompt chiede esplicitamente di non dare una
        decisione definitiva e di rimandare a medico o farmacista.
      </Small>

      <SectionTitle>Storico locale</SectionTitle>
      {history.length === 0 ? (
        <Empty text="Nessun prompt salvato: gli ultimi 10 copiati o condivisi restano qui, solo su questo telefono." />
      ) : (
        <>
          {history.map((entry, index) => (
            <Card key={`${entry.at}-${index}`}>
              <View style={styles.row}>
                <Badge label={entry.typeLabel} />
                <Badge label={entry.parentLabel} />
              </View>
              <Small>{formatDateTime(entry.at)}</Small>
              <Body muted>{entry.prompt.slice(0, 220)}{entry.prompt.length > 220 ? '…' : ''}</Body>
              <Button
                label="Riusa questo prompt" kind="ghost" small
                onPress={() => { setEditedPrompt(entry.prompt); setEdited(true); setFeedback('Prompt dello storico caricato nell’anteprima: controllalo prima di copiarlo.'); }}
              />
            </Card>
          ))}
          <Button
            label="Cancella storico" kind="ghost" small
            onPress={() => void store.setSetting('aiHistory', '[]')}
          />
        </>
      )}
    </Screen>
  );
}

export const AskAiScreen = AiScreen;

function buildPrompt(args: {
  store: ReturnType<typeof useAppStore>;
  parent: Parent;
  type: QuestionType;
  noNames: boolean;
  newMedName: string;
  newMedDose: string;
  newMedReason: string;
  freeQuestion: string;
  chosenReportId: string;
  includeAnamnesis: boolean;
  includeMeds: boolean;
  includePlans: boolean;
  includeReports: boolean;
  includeNotes: boolean;
}): string {
  const { store, parent, type, noNames } = args;
  const subject = noNames
    ? 'una persona anziana assistita dalla famiglia'
    : cleanName(parent.name);
  const lines: string[] = [
    'Sei un assistente che aiuta un familiare che assiste un genitore anziano.',
    `La domanda riguarda ${subject}.`,
    'Rispondi in italiano, in modo chiaro e prudente.',
    'Non dare una decisione definitiva: segnala rischi e dubbi e indica cosa chiedere a medico o farmacista. Ricorda che puoi sbagliare.',
    '',
  ];

  if (type === 'nuovo-farmaco') {
    lines.push('DOMANDA: un nuovo farmaco è compatibile con la terapia attuale?');
    lines.push(`- Nuovo farmaco: ${args.newMedName.trim() || '(da indicare)'}`);
    if (args.newMedDose.trim()) lines.push(`- Dose proposta: ${args.newMedDose.trim()}`);
    if (args.newMedReason.trim()) lines.push(`- Motivo: ${args.newMedReason.trim()}`);
    lines.push('Valuta in particolare: interazioni con i farmaci attuali, allergie note, duplicazioni di principio attivo, effetti su pressione/reni/fegato se pertinenti, e quali segnali richiedono di contattare subito il medico.');
  } else if (type === 'controllo-terapia') {
    lines.push('DOMANDA: controlla la terapia attuale.');
    lines.push('Segnala possibili duplicazioni, orari difficili da rispettare, farmaci da ricontrollare con il medico e domande utili da fare alla prossima visita.');
    if (args.freeQuestion.trim()) lines.push(`Dettagli: ${args.freeQuestion.trim()}`);
  } else if (type === 'preparare-visita') {
    lines.push('DOMANDA: aiutami a preparare una visita medica.');
    lines.push('Prepara: un breve riassunto da portare, le domande più importanti da fare, i documenti da portare e cosa annotare durante la visita.');
    if (args.freeQuestion.trim()) lines.push(`Dettagli: ${args.freeQuestion.trim()}`);
  } else if (type === 'referto') {
    const report = store.data.reports.find((r) => r.id === args.chosenReportId);
    lines.push('DOMANDA: spiegami questo referto in parole semplici.');
    if (report) {
      lines.push(`- Referto: ${report.title} · ${formatDate(report.reportDate)}${report.facility ? ` · ${report.facility}` : ''}`);
      if (report.notes) lines.push(`- Note salvate in app: ${report.notes}`);
    } else {
      lines.push('- Referto: (sceglilo nell’app o incolla qui il testo)');
    }
    lines.push('Spiega cosa significano i valori o le conclusioni, cosa è normale e cosa va approfondito, senza fare diagnosi. Se manca il testo completo del referto, dimmi cosa incollare.');
  } else {
    lines.push('DOMANDA:');
    lines.push(args.freeQuestion.trim() || '(scrivi qui la domanda)');
  }

  const sections: string[] = [];
  if (args.includeAnamnesis) {
    const entries = store.data.anamnesis.filter((e) => e.parentId === parent.id);
    const allergies = entries.filter((e) => e.category === 'Allergia');
    const others = entries.filter((e) => e.category !== 'Allergia');
    sections.push([
      'ANAMNESI E ALLERGIE',
      ...(allergies.length
        ? allergies.map((e) => `- Allergia: ${e.title}${e.detail ? ` — ${e.detail}` : ''}`)
        : ['- Nessuna allergia registrata (da verificare)']),
      ...others.map((e) => `- ${e.category}: ${e.title}${e.detail ? ` — ${e.detail}` : ''}`),
    ].join('\n'));
  }
  if (args.includeMeds) {
    const meds = store.data.medications.filter((m) => m.parentId === parent.id && m.active === 1);
    sections.push([
      'FARMACI ATTUALI',
      ...(meds.length
        ? meds.map((m) => `- ${m.name}${m.dose ? ` ${m.dose}` : ''}${m.schedule ? ` · ${m.schedule}` : ''}`)
        : ['- Nessun farmaco registrato']),
    ].join('\n'));
  }
  if (args.includePlans) {
    const plans = store.data.plans.filter((p) => p.parentId === parent.id);
    sections.push([
      'PIANI TERAPEUTICI',
      ...(plans.length
        ? plans.map((p) => `- ${p.title} · scadenza ${formatDate(p.expiresAt)}${p.controls ? ` · controlli: ${p.controls}` : ''}`)
        : ['- Nessun piano registrato']),
    ].join('\n'));
  }
  if (args.includeReports) {
    const reports = store.data.reports.filter((r) => r.parentId === parent.id);
    sections.push([
      'REFERTI (solo titoli e note, file non allegati)',
      ...(reports.length
        ? reports.map((r) => `- ${r.title} · ${formatDate(r.reportDate)}${r.notes ? ` — ${r.notes}` : ''}`)
        : ['- Nessun referto registrato']),
    ].join('\n'));
  }
  if (args.includeNotes) {
    const notes = store.data.notes
      .filter((n) => n.parentId === parent.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);
    sections.push([
      'NOTE RECENTI DEL DIARIO',
      ...(notes.length
        ? notes.map((n) => `- ${formatDate(n.createdAt)}: ${n.title}${n.body ? ` — ${n.body}` : ''}`)
        : ['- Nessuna nota recente']),
    ].join('\n'));
  }
  if (sections.length > 0) {
    lines.push('', 'DATI DALLA SCHEDA (condivisi dal familiare):', '', sections.join('\n\n'));
  }

  let prompt = lines.join('\n');
  if (noNames) {
    const names = [
      ...store.data.parents.map((p) => cleanName(p.name)),
      ...store.data.members.map((m) => cleanName(m.name)),
    ].filter((name) => name.length > 2);
    for (const name of names) {
      prompt = prompt.split(name).join('[nome rimosso]');
    }
  }
  return prompt;
}
