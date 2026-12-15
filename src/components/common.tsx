import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import type { Deadline } from '../lib/types';
import { useStore } from '../lib/store';
import { daysUntil, formatDateTime, urgencyLabel } from '../lib/utils';
import { Badge, Body, Button, Card, ChipRow, Field, FormModal, Small, styles } from './ui';

export function parentOptions(parents: { id: string; name: string }[], includeAll = true, includeFamily = false) {
  return [
    ...(includeAll ? [{ label: 'Tutti', value: 'all' }] : []),
    ...(includeFamily ? [{ label: 'Famiglia', value: 'family' }] : []),
    ...parents.map((p) => ({ label: p.name.replace(' (esempio)', ''), value: p.id })),
  ];
}

export function SelectField({ label, value, options, onChange }: {
  label: string; value: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Body>{label}</Body>
      <ChipRow options={options} value={value} onChange={onChange} />
    </View>
  );
}

export function confirmDelete(label: string, onConfirm: () => void) {
  Alert.alert('Eliminare?', `Vuoi eliminare “${label}”?`, [
    { text: 'Annulla', style: 'cancel' },
    { text: 'Elimina', style: 'destructive', onPress: onConfirm },
  ]);
}

export function deadlineMessage(deadline: Deadline, parentName: string, memberName: string): string {
  return `Ciao ${memberName}, promemoria Diario di famiglia: ${deadline.title}${deadline.parentId ? ` per ${parentName}` : ''}. Scadenza: ${formatDateTime(deadline.dueAt)}.${deadline.notes ? ` Note: ${deadline.notes}` : ''}`;
}

export function DeadlineCard({ deadline, onEdit, onDelete, onBookVisit }: {
  deadline: Deadline;
  onEdit?: (deadline: Deadline) => void;
  onDelete?: (deadline: Deadline) => void;
  onBookVisit?: (deadline: Deadline) => void;
}) {
  const store = useStore();
  const [whatsVisible, setWhatsVisible] = useState(false);
  const [message, setMessage] = useState('');
  const parentName = store.parentName(deadline.parentId);
  const memberName = store.memberName(deadline.responsibleId);
  const member = store.data.members.find((m) => m.id === deadline.responsibleId);
  const alerts = store.data.whatsappAlerts.filter((a) => a.deadlineId === deadline.id);
  const overdue = deadline.status === 'Da fare' && daysUntil(deadline.dueAt) < 0;

  useEffect(() => {
    if (whatsVisible) setMessage(deadlineMessage(deadline, parentName, memberName));
  }, [whatsVisible, deadline, parentName, memberName]);

  return (
    <Card tone={overdue ? 'warn' : undefined}>
      <View style={styles.row}>
        <Badge label={deadline.type} tone={overdue ? 'danger' : 'soft'} />
        <Badge label={deadline.status === 'Fatta' ? 'Fatta' : urgencyLabel(deadline.dueAt)} tone={overdue ? 'danger' : 'warn'} />
        {deadline.isDemo ? <Badge label="Esempio" /> : null}
      </View>
      <Body>{deadline.title}</Body>
      <Small>
        {deadline.parentId ? `${parentName} · ` : 'Famiglia · '}
        {formatDateTime(deadline.dueAt)} · Responsabile: {memberName} · Promemoria {deadline.reminderDays} giorni prima
      </Small>
      {deadline.notes ? <Body muted>{deadline.notes}</Body> : null}
      {alerts[0] ? (
        <Small>Ultimo avviso WhatsApp preparato/aperto: {formatDateTime(alerts[0].openedAt)} per {alerts[0].recipientName}. L’app non conferma l’invio.</Small>
      ) : null}
      {deadline.status === 'Da fare' ? (
        <>
          {deadline.type === 'Visita da prenotare' && onBookVisit ? (
            <Button label="Segna prenotata" onPress={() => onBookVisit(deadline)} />
          ) : (
            <Button label="Segna fatta" onPress={() => void store.completeDeadline(deadline)} />
          )}
          <Button label="Avvisa su WhatsApp" kind="secondary" onPress={() => setWhatsVisible(true)} />
        </>
      ) : null}
      {(onEdit || onDelete) ? (
        <View style={styles.row}>
          {onEdit ? <View style={{ flex: 1 }}><Button label="Modifica" kind="ghost" onPress={() => onEdit(deadline)} /></View> : null}
          {onDelete ? <View style={{ flex: 1 }}><Button label="Elimina" kind="ghost" onPress={() => confirmDelete(deadline.title, () => onDelete(deadline))} /></View> : null}
        </View>
      ) : null}
      <FormModal
        visible={whatsVisible}
        title="Avvisa su WhatsApp"
        saveLabel={member?.phone ? 'Apri WhatsApp' : 'Condividi messaggio'}
        onClose={() => setWhatsVisible(false)}
        onSave={() => {
          setWhatsVisible(false);
          void store.openWhatsAppAlert(deadline, message.trim());
        }}
      >
        <Body muted>
          {member?.phone
            ? `Si aprirà WhatsApp verso ${memberName}. Controlla il testo e premi tu invio.`
            : `${memberName} non ha un numero salvato: si aprirà la condivisione per scegliere contatto o gruppo.`}
        </Body>
        <Field label="Messaggio" value={message} onChangeText={setMessage} multiline />
      </FormModal>
    </Card>
  );
}
