import React, { useState } from 'react';
import {
  ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch,
  Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const colors = {
  bg: '#F7F3EC', card: '#FFFFFF', ink: '#21312B', muted: '#5E6F68',
  primary: '#176B5B', primaryDark: '#0F4F43', accent: '#E8A33D',
  danger: '#B3261E', soft: '#E7F0EC', warn: '#FFF0D6', line: '#DCE3DE',
  mamma: '#8A4B7A', papa: '#315F8C',
};

/** Schermata con header compatto: titolo piccolo, niente sottotitolo lungo. */
export function Screen({ title, subtitle, children, action }: {
  title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} accessibilityRole="header">{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          {action}
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function LoadingScreen() {
  return (
    <SafeAreaView style={[styles.safe, styles.center]}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.body}>Apro il diario…</Text>
    </SafeAreaView>
  );
}

export function Card({ children, tone }: { children: React.ReactNode; tone?: 'warn' | 'soft' }) {
  return <View style={[styles.card, tone === 'warn' && styles.cardWarn, tone === 'soft' && styles.cardSoft]}>{children}</View>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

export function Body({ children, muted }: { children: React.ReactNode; muted?: boolean }) {
  return <Text style={[styles.body, muted && styles.muted]}>{children}</Text>;
}

export function Small({ children }: { children: React.ReactNode }) {
  return <Text style={styles.small}>{children}</Text>;
}

export function Badge({ label, tone = 'soft' }: { label: string; tone?: 'soft' | 'warn' | 'danger' | 'primary' }) {
  return (
    <View style={[styles.badge, tone === 'warn' && styles.badgeWarn, tone === 'danger' && styles.badgeDanger, tone === 'primary' && styles.badgePrimary]}>
      <Text style={[styles.badgeText, tone === 'primary' && { color: '#fff' }]}>{label}</Text>
    </View>
  );
}

export function Button({ label, onPress, kind = 'primary', disabled, small }: {
  label: string; onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost'; disabled?: boolean; small?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, small && styles.buttonSmall,
        kind === 'secondary' && styles.buttonSecondary,
        kind === 'danger' && styles.buttonDanger,
        kind === 'ghost' && styles.buttonGhost,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[
        styles.buttonText, small && styles.buttonTextSmall,
        (kind === 'secondary' || kind === 'ghost') && styles.buttonTextDark,
      ]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipRow<T extends string>({ options, value, onChange }: {
  options: { label: string; value: T }[]; value: T; onChange: (value: T) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.chip, selected && styles.chipSelected]}
          >
            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Selettore a segmenti (due/tre viste) con conteggi facoltativi nell'etichetta. */
export function Segmented<T extends string>({ options, value, onChange }: {
  options: { label: string; value: T }[]; value: T; onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({ label, value, onChangeText, placeholder, multiline, keyboardType, secureTextEntry, hint, error, editable = true }: {
  label: string; value: string; onChangeText: (value: string) => void;
  placeholder?: string; multiline?: boolean;
  keyboardType?: 'default' | 'numeric' | 'phone-pad' | 'email-address';
  secureTextEntry?: boolean; hint?: string; error?: string; editable?: boolean;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#8A978F"
        multiline={multiline}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        editable={editable}
        style={[styles.input, multiline && styles.inputMultiline, error ? styles.inputError : null]}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : hint ? <Text style={styles.small}>{hint}</Text> : null}
    </View>
  );
}

export function Toggle({ label, value, onChange, description }: {
  label: string; value: boolean; onChange: (value: boolean) => void; description?: string;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.body}>{label}</Text>
        {description ? <Text style={styles.small}>{description}</Text> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#C9D2CC', true: colors.primary }}
      />
    </View>
  );
}

export function Empty({ text, actionLabel, onAction }: {
  text: string; actionLabel?: string; onAction?: () => void;
}) {
  return (
    <Card tone="soft">
      <Body muted>{text}</Body>
      {actionLabel && onAction ? <Button label={actionLabel} kind="secondary" small onPress={onAction} /> : null}
    </Card>
  );
}

/** Sezione collassabile "Altre opzioni" per i form: chiusa di base. */
export function MoreOptions({ children, label = 'Altre opzioni', defaultOpen = false }: {
  children: React.ReactNode; label?: string; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={styles.moreWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.moreHeader}
      >
        <Text style={styles.moreLabel}>{open ? '▾' : '▸'} {label}</Text>
      </Pressable>
      {open ? <View style={{ gap: 12 }}>{children}</View> : null}
    </View>
  );
}

export function FormModal({ visible, title, onClose, onSave, saveLabel = 'Salva', error, children }: {
  visible: boolean; title: string; onClose: () => void; onSave: () => void;
  saveLabel?: string; error?: string | null; children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>{title}</Text>
          {error ? (
            <View style={styles.errorBox} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
          {children}
          <Button label={saveLabel} onPress={onSave} />
          <Button label="Annulla" kind="ghost" onPress={onClose} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

/**
 * Conferma in-app (niente Alert.alert: su web React Native è limitato).
 * Con requireText la conferma forte chiede di scrivere una parola.
 */
export function ConfirmModal({ visible, title, message, confirmLabel = 'Conferma', danger, requireText, onCancel, onConfirm }: {
  visible: boolean; title: string; message: string; confirmLabel?: string;
  danger?: boolean; requireText?: string;
  onCancel: () => void; onConfirm: () => void;
}) {
  const [typed, setTyped] = useState('');
  const blocked = requireText ? typed.trim().toUpperCase() !== requireText.toUpperCase() : false;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.confirmBackdrop}>
        <View style={styles.confirmBox}>
          <Text style={styles.modalTitle}>{title}</Text>
          <Text style={styles.body}>{message}</Text>
          {requireText ? (
            <Field
              label={`Scrivi ${requireText} per confermare`}
              value={typed}
              onChangeText={setTyped}
              placeholder={requireText}
            />
          ) : null}
          <Button
            label={confirmLabel}
            kind={danger ? 'danger' : 'primary'}
            disabled={blocked}
            onPress={() => { setTyped(''); onConfirm(); }}
          />
          <Button label="Annulla" kind="ghost" onPress={() => { setTyped(''); onCancel(); }} />
        </View>
      </View>
    </Modal>
  );
}

/** Toast in basso con azione Annulla (completamenti reversibili). */
export function Toast({ label, onUndo, onClose }: {
  label: string; onUndo?: () => void; onClose: () => void;
}) {
  return (
    <View style={styles.toast} accessibilityLiveRegion="polite">
      <Text style={styles.toastText} numberOfLines={2}>{label}</Text>
      {onUndo ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Annulla" onPress={onUndo} style={styles.toastAction}>
          <Text style={styles.toastActionText}>Annulla</Text>
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Chiudi avviso" onPress={onClose} style={styles.toastAction}>
        <Text style={styles.toastActionText}>✕</Text>
      </Pressable>
    </View>
  );
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14 },
  content: { padding: 16, paddingBottom: 110, gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: colors.ink },
  subtitle: { fontSize: 14, lineHeight: 19, color: colors.muted, marginTop: 2 },
  modalTitle: { fontSize: 21, lineHeight: 27, fontWeight: '800', color: colors.ink },
  sectionTitle: { fontSize: 18, lineHeight: 24, fontWeight: '800', color: colors.ink, marginTop: 8 },
  body: { fontSize: 16, lineHeight: 22, color: colors.ink },
  muted: { color: colors.muted },
  small: { fontSize: 13, lineHeight: 18, color: colors.muted },
  card: {
    backgroundColor: colors.card, borderRadius: 16, padding: 14, gap: 8,
    borderWidth: 1, borderColor: colors.line,
  },
  cardWarn: { backgroundColor: colors.warn, borderColor: '#EBCB96' },
  cardSoft: { backgroundColor: colors.soft },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.soft, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  badgeWarn: { backgroundColor: colors.warn },
  badgeDanger: { backgroundColor: '#F9DEDC' },
  badgePrimary: { backgroundColor: colors.primary },
  badgeText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  button: {
    minHeight: 50, borderRadius: 13, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 11,
  },
  buttonSmall: { minHeight: 42, paddingVertical: 8, paddingHorizontal: 14 },
  buttonSecondary: { backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.primary },
  buttonDanger: { backgroundColor: colors.danger },
  buttonGhost: { backgroundColor: 'transparent' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  buttonTextSmall: { fontSize: 15 },
  buttonTextDark: { color: colors.primaryDark },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: {
    minHeight: 42, justifyContent: 'center', borderRadius: 999, paddingHorizontal: 15,
    backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  chipTextSelected: { color: '#fff' },
  segmented: {
    flexDirection: 'row', backgroundColor: colors.soft, borderRadius: 13, padding: 4, gap: 4,
  },
  segment: {
    flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 8,
  },
  segmentSelected: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line },
  segmentText: { fontSize: 15, fontWeight: '700', color: colors.muted, textAlign: 'center' },
  segmentTextSelected: { color: colors.primaryDark },
  fieldWrap: { gap: 5 },
  label: { fontSize: 15, fontWeight: '700', color: colors.ink },
  input: {
    minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: '#fff', paddingHorizontal: 13, paddingVertical: 11,
    fontSize: 16, color: colors.ink,
  },
  inputMultiline: { minHeight: 92, textAlignVertical: 'top' },
  inputError: { borderColor: colors.danger },
  errorText: { fontSize: 14, lineHeight: 19, color: colors.danger, fontWeight: '600' },
  errorBox: {
    backgroundColor: '#F9DEDC', borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: '#E5B4B0',
  },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  moreWrap: {
    borderWidth: 1, borderColor: colors.line, borderRadius: 13,
    backgroundColor: '#fff', paddingHorizontal: 13, paddingVertical: 6,
  },
  moreHeader: { minHeight: 44, justifyContent: 'center' },
  moreLabel: { fontSize: 15, fontWeight: '700', color: colors.primaryDark },
  confirmBackdrop: {
    flex: 1, backgroundColor: 'rgba(33,49,43,0.45)', justifyContent: 'center', padding: 22,
  },
  confirmBox: {
    backgroundColor: '#fff', borderRadius: 18, padding: 18, gap: 12,
  },
  toast: {
    position: 'absolute', left: 14, right: 14, bottom: 92, zIndex: 50,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.ink, borderRadius: 14, paddingHorizontal: 15, paddingVertical: 12,
  },
  toastText: { flex: 1, color: '#fff', fontSize: 15, lineHeight: 20, fontWeight: '600' },
  toastAction: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 6 },
  toastActionText: { color: '#F5C877', fontSize: 15, fontWeight: '800' },
});
