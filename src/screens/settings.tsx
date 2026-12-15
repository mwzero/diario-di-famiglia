import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { AIFA_NOTE } from '../lib/aifa';
import {
  SelectField, UndoToast, cleanName, copyText, memberOptions, shareText,
  useAppStore, useConfirm,
} from '../components/common';
import {
  Badge, Body, Button, Card, Empty, Field, FormModal, Screen, SectionTitle,
  Small, Toggle, colors, styles,
} from '../components/ui';
import { parseNumber } from '../lib/utils';

export function SettingsScreen() {
  const store = useAppStore();
  const { ask, confirmModal } = useConfirm();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [exportVisible, setExportVisible] = useState(false);
  const [exportText, setExportText] = useState('');
  const [reminderDays, setReminderDays] = useState(
    store.data.settings.reminderDaysDefault ?? '1',
  );
  const [medicationDays, setMedicationDays] = useState(
    store.data.settings.medicationAlertDays ?? '7',
  );
  const notificationsEnabled = store.data.settings.notificationsEnabled !== '0';
  const aiNoNames = store.data.settings.aiNoNames !== '0';
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const hasDemo = store.data.parents.some((p) => p.isDemo)
    || store.data.members.some((m) => m.isDemo);

  async function saveReminderSettings() {
    const reminder = parseNumber(reminderDays, NaN);
    const medication = parseNumber(medicationDays, NaN);
    if (!Number.isFinite(reminder) || reminder < 0 || reminder > 30) {
      setFeedback('I giorni di anticipo devono essere un numero tra 0 e 30.');
      return;
    }
    if (!Number.isFinite(medication) || medication < 0 || medication > 60) {
      setFeedback('I giorni di avviso farmaci devono essere un numero tra 0 e 60.');
      return;
    }
    await store.setSetting('reminderDaysDefault', String(Math.round(reminder)));
    await store.setSetting('medicationAlertDays', String(Math.round(medication)));
    setFeedback('Promemoria salvati: valgono per le nuove voci che aggiungi.');
  }

  function openExport() {
    setExportText(store.exportJson());
    setExportVisible(true);
  }

  return (
    <Screen title="Impostazioni">
      {feedback ? <Card tone="soft"><Body>{feedback}</Body></Card> : null}

      <SectionTitle>Io sono</SectionTitle>
      <Card>
        {store.data.members.length === 0 ? (
          <Empty
            text="Nessun familiare: aggiungilo in Famiglia, poi scegli qui chi sei su questo telefono."
            actionLabel="Vai in Famiglia"
            onAction={() => router.push('/famiglia')}
          />
        ) : (
          <>
            <SelectField
              label="Familiare corrente su questo telefono"
              value={store.currentMemberId ?? ''}
              options={memberOptions(store.data.members)}
              onChange={(id) => {
                void store.setCurrentMember(id).then(() => {
                  setFeedback(`Ora sei ${cleanName(store.memberName(id))} su questo telefono.`);
                });
              }}
            />
            <Small>
              Serve per firmare le note e proporre il responsabile delle nuove
              scadenze. I familiari si aggiungono e modificano in Famiglia.
            </Small>
          </>
        )}
      </Card>

      <SectionTitle>Promemoria</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Giorni di anticipo (nuove voci)" value={reminderDays}
              onChangeText={setReminderDays} keyboardType="numeric"
              hint="Promemoria predefinito per visite e cose da fare."
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Avviso farmaci (giorni/scorta)" value={medicationDays}
              onChangeText={setMedicationDays} keyboardType="numeric"
              hint="Soglia predefinita di scorta bassa per i nuovi farmaci."
            />
          </View>
        </View>
        <Button label="Salva promemoria" kind="secondary" small onPress={() => void saveReminderSettings()} />
        {Platform.OS === 'web' ? (
          <Small>
            Sul web le notifiche del telefono non sono disponibili: le scadenze
            restano visibili in Oggi. Nell’app sul telefono puoi attivare le
            notifiche locali.
          </Small>
        ) : (
          <Toggle
            label="Notifiche locali per le scadenze"
            value={notificationsEnabled}
            description="Generate dal telefono, senza server. Gli avvisi WhatsApp restano da confermare a mano."
            onChange={(enabled) => {
              void store.setNotificationsEnabled(enabled).then((ok) => {
                if (enabled && !ok) {
                  setFeedback('Permesso notifiche non concesso: puoi attivarlo dalle impostazioni del telefono.');
                } else {
                  setFeedback(enabled ? 'Notifiche attive.' : 'Notifiche spente.');
                }
              });
            }}
          />
        )}
      </Card>

      <SectionTitle>Privacy e AI</SectionTitle>
      <Card>
        <Toggle
          label="Prompt AI senza nomi (predefinito)"
          value={aiNoNames}
          description="In “Chiedi all’AI” il prompt parte senza nomi di genitore e familiari. I dati si includono solo accendendo gli interruttori, uno a uno."
          onChange={(value) => {
            void store.setSetting('aiNoNames', value ? '1' : '0');
          }}
        />
        <Body muted>
          I dati restano su questo telefono: niente account e niente
          sincronizzazione per ora. Escono solo se li copi o condividi tu,
          per esempio incollando un prompt nella tua AI o inviando un
          messaggio WhatsApp preparato dall’app.
        </Body>
      </Card>

      <SectionTitle>Dati</SectionTitle>
      <Card>
        {hasDemo ? (
          <View style={styles.row}>
            <Badge label="Dati di esempio presenti" tone="warn" />
          </View>
        ) : null}
        <Button label="Esporta dati (JSON)" kind="secondary" onPress={openExport} />
        <Small>
          Una copia completa dei dati in formato JSON, da salvare o condividere
          tu. Contiene anche anamnesi e referti: trattala come un documento
          sanitario.
        </Small>
        <Button
          label="Ricarica dati di esempio" kind="secondary"
          onPress={() => ask({
            title: 'Ricaricare gli esempi?',
            message: 'I dati attuali su questo telefono verranno sostituiti dai dati di esempio inventati. Se hai già inserito dati veri, esportali prima.',
            confirmLabel: 'Ricarica esempi',
            danger: true,
            onConfirm: () => {
              void store.reset('demo').then(() => setFeedback('Dati di esempio ricaricati.'));
            },
          })}
        />
        <Button
          label="Parti da zero" kind="danger"
          onPress={() => ask({
            title: 'Partire da zero?',
            message: 'Verrà cancellato TUTTO su questo telefono: genitori, familiari, diario, visite, farmaci, piani, anamnesi, referti, scadenze e impostazioni. Non si può annullare. Se ti serve una copia, esporta prima i dati.',
            confirmLabel: 'Cancella tutto',
            danger: true,
            requireText: 'CANCELLA',
            onConfirm: () => {
              void store.reset('empty').then(() => {
                setFeedback('Fatto: tutto cancellato. Aggiungi genitore e familiari in Famiglia per ricominciare.');
              });
            },
          })}
        />
      </Card>

      <SectionTitle>Informazioni</SectionTitle>
      <Card>
        <Body>Diario di famiglia · Versione {version}</Body>
        <Body muted>
          App per figli e familiari che assistono i genitori: tiene in un
          unico posto diario, visite, farmaci, piani terapeutici, anamnesi e
          referti. Non dà consigli medici e non sostituisce medico o
          farmacista: per dosi, compatibilità e sintomi chiedi sempre a loro.
        </Body>
        <Small>{AIFA_NOTE}</Small>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/famiglia')}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: colors.primaryDark, fontWeight: '700', fontSize: 15 }}>
            Familiari e schede genitori sono in Famiglia ›
          </Text>
        </Pressable>
      </Card>

      <FormModal
        visible={exportVisible} title="Esporta dati (JSON)" saveLabel="Chiudi"
        onClose={() => setExportVisible(false)} onSave={() => setExportVisible(false)}
      >
        <Body muted>
          Copia o condividi questo testo e salvalo in un posto sicuro:
          contiene dati sanitari.
        </Body>
        <Field
          label="Dati JSON" value={exportText} onChangeText={setExportText} multiline
        />
        <Button
          label="Copia JSON" kind="secondary"
          onPress={() => {
            void copyText(exportText).then((copied) => setFeedback(copied
              ? 'JSON copiato.'
              : 'Sul telefono si è aperta la condivisione: scegli dove salvare il JSON.'));
          }}
        />
        <Button
          label="Condividi JSON"
          onPress={() => void shareText('Diario di famiglia — esportazione dati', exportText)}
        />
      </FormModal>
      {confirmModal}
      <UndoToast />
    </Screen>
  );
}
