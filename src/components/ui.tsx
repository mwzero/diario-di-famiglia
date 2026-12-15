import React from 'react';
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

export function Button({ label, onPress, kind = 'primary', disabled }: {
  label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger' | 'ghost'; disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        kind === 'secondary' && styles.buttonSecondary,
        kind === 'danger' && styles.buttonDanger,
        kind === 'ghost' && styles.buttonGhost,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, (kind === 'secondary' || kind === 'ghost') && styles.buttonTextDark]}>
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

export function Field({ label, value, onChangeText, placeholder, multiline, keyboardType, secureTextEntry }: {
  label: string; value: string; onChangeText: (value: string) => void;
  placeholder?: string; multiline?: boolean;
  keyboardType?: 'default' | 'numeric' | 'phone-pad' | 'email-address';
  secureTextEntry?: boolean;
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
        style={[styles.input, multiline && styles.inputMultiline]}
      />
    </View>
  );
}

export function Toggle({ label, value, onChange }: {
  label: string; value: boolean; onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <Text style={[styles.body, { flex: 1 }]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#C9D2CC', true: colors.primary }}
      />
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return <Card tone="soft"><Body muted>{text}</Body></Card>;
}

export function FormModal({ visible, title, onClose, onSave, saveLabel = 'Salva', children }: {
  visible: boolean; title: string; onClose: () => void; onSave: () => void;
  saveLabel?: string; children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{title}</Text>
          {children}
          <Button label={saveLabel} onPress={onSave} />
          <Button label="Annulla" kind="ghost" onPress={onClose} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14 },
  content: { padding: 18, paddingBottom: 110, gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { fontSize: 32, lineHeight: 38, fontWeight: '800', color: colors.ink },
  subtitle: { fontSize: 17, lineHeight: 24, color: colors.muted, marginTop: 4 },
  sectionTitle: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: colors.ink, marginTop: 8 },
  body: { fontSize: 17, lineHeight: 24, color: colors.ink },
  muted: { color: colors.muted },
  small: { fontSize: 14, lineHeight: 20, color: colors.muted },
  card: {
    backgroundColor: colors.card, borderRadius: 18, padding: 16, gap: 9,
    borderWidth: 1, borderColor: colors.line,
  },
  cardWarn: { backgroundColor: colors.warn, borderColor: '#EBCB96' },
  cardSoft: { backgroundColor: colors.soft },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.soft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  badgeWarn: { backgroundColor: colors.warn },
  badgeDanger: { backgroundColor: '#F9DEDC' },
  badgePrimary: { backgroundColor: colors.primary },
  badgeText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  button: {
    minHeight: 54, borderRadius: 14, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 12,
  },
  buttonSecondary: { backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.primary },
  buttonDanger: { backgroundColor: colors.danger },
  buttonGhost: { backgroundColor: 'transparent' },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '800', textAlign: 'center' },
  buttonTextDark: { color: colors.primaryDark },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: {
    minHeight: 46, justifyContent: 'center', borderRadius: 999, paddingHorizontal: 16,
    backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 16, fontWeight: '700', color: colors.ink },
  chipTextSelected: { color: '#fff' },
  fieldWrap: { gap: 6 },
  label: { fontSize: 16, fontWeight: '700', color: colors.ink },
  input: {
    minHeight: 54, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 17, color: colors.ink,
  },
  inputMultiline: { minHeight: 96, textAlignVertical: 'top' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
});
