import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, Platform, Share } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Directory, File, Paths } from 'expo-file-system';
import {
  deleteRow, loadData, newId, nowIso, replaceAllData, resetDatabase, saveRow, setSetting as dbSetSetting,
} from './db';
import type {
  AppData, Appointment, Deadline, Medication, TreatmentPlan,
} from './types';
import { emptyData } from './types';
import { addMonths, cleanPhone, formatDateTime } from './utils';

interface StoreValue {
  data: AppData;
  loading: boolean;
  error: string | null;
  currentMemberId: string | null;
  refresh: () => Promise<void>;
  save: (table: string, row: Record<string, unknown>) => Promise<void>;
  remove: (table: string, id: string) => Promise<void>;
  addDiaryNote: (parentId: string | null, title: string, body: string) => Promise<void>;
  completeDeadline: (deadline: Deadline) => Promise<void>;
  completeVisitBooking: (
    deadline: Deadline,
    appointment: Omit<Appointment, 'id' | 'isDemo' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  ensureMedicationDeadline: (medication: Medication) => Promise<void>;
  ensurePlanDeadline: (plan: TreatmentPlan) => Promise<void>;
  ensureAppointmentDeadline: (appointment: Appointment) => Promise<void>;
  openWhatsAppAlert: (deadline: Deadline, message: string) => Promise<void>;
  copyAttachmentLocally: (uri: string, name: string) => Promise<string>;
  deleteLocalFile: (uri?: string | null) => Promise<void>;
  setNotificationsEnabled: (enabled: boolean) => Promise<boolean>;
  reset: (mode: 'demo' | 'empty') => Promise<void>;
  undoLast: () => Promise<void>;
  undoLabel: string | null;
  clearUndo: () => void;
  postponeDeadline: (deadline: Deadline) => Promise<void>;
  setSetting: (key: string, value: string) => Promise<void>;
  setCurrentMember: (id: string) => Promise<void>;
  exportJson: () => string;
  parentName: (id?: string | null) => string;
  memberName: (id?: string | null) => string;
}

const StoreContext = createContext<StoreValue | null>(null);

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('Store non disponibile');
  return value;
}

async function syncNotifications(data: AppData, requestPermission: boolean): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('scadenze', {
        name: 'Scadenze Diario di famiglia',
        importance: 6, // AndroidImportance.HIGH
        vibrationPattern: [0, 200, 100, 200],
      });
    }
    let permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted' && requestPermission) {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (permission.status !== 'granted') return false;
    if (data.settings.notificationsEnabled === '0') {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      await Promise.all(
        scheduled
          .filter((n) => n.content.data?.source === 'diario-di-famiglia')
          .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
      );
      return true;
    }

    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((n) => n.content.data?.source === 'diario-di-famiglia')
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );

    const now = Date.now();
    for (const deadline of data.deadlines.filter((d) => d.status === 'Da fare')) {
      const due = new Date(deadline.dueAt);
      const reminder = new Date(due);
      reminder.setDate(reminder.getDate() - Math.max(0, deadline.reminderDays || 0));
      reminder.setHours(9, 0, 0, 0);
      const when = reminder.getTime() > now
        ? reminder
        : due.getTime() > now
          ? new Date(now + 60 * 1000)
          : null;
      if (!when) continue;
      const parent = data.parents.find((p) => p.id === deadline.parentId);
      const responsible = data.members.find((m) => m.id === deadline.responsibleId);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Scadenza: ${deadline.title}`,
          body: `${parent ? `${parent.name} · ` : ''}${formatDateTime(deadline.dueAt)}${responsible ? ` · Responsabile: ${responsible.name}` : ''}. Apri l'app per gestirla o avvisare su WhatsApp.`,
          data: { source: 'diario-di-famiglia', deadlineId: deadline.id },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: when,
          channelId: Platform.OS === 'android' ? 'scadenze' : undefined,
        },
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<{ label: string; data: AppData } | null>(null);
  const dataRef = useRef(data);
  useEffect(() => { dataRef.current = data; }, [data]);

  const refresh = useCallback(async () => {
    try {
      const next = await loadData();
      setData(next);
      dataRef.current = next;
      setError(null);
      void syncNotifications(next, false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Impossibile aprire i dati locali.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => { if (!cancelled) await refresh(); })();
    return () => { cancelled = true; };
  }, [refresh]);

  const currentMemberId = useMemo(
    () => data.members.find((m) => m.isMe === 1)?.id ?? data.members[0]?.id ?? null,
    [data.members],
  );

  const save = useCallback(async (table: string, row: Record<string, unknown>) => {
    await saveRow(table, row);
    await refresh();
  }, [refresh]);

  const remove = useCallback(async (table: string, id: string) => {
    setUndoSnapshot({ label: 'Eliminazione annullata', data: dataRef.current });
    await deleteRow(table, id);
    await refresh();
  }, [refresh]);

  const addDiaryNote = useCallback(async (parentId: string | null, title: string, body: string) => {
    const now = nowIso();
    await saveRow('diary_notes', {
      id: newId('note'), parentId, authorId: currentMemberId,
      title, body, isDemo: 0, createdAt: now, updatedAt: now,
    });
    await refresh();
  }, [currentMemberId, refresh]);

  const ensureDeadline = useCallback(async (deadline: Deadline) => {
    const existing = dataRef.current.deadlines.find(
      (d) => d.status === 'Da fare' && d.linkedType === deadline.linkedType && d.linkedId === deadline.linkedId,
    );
    await saveRow('deadlines', {
      ...deadline,
      id: existing?.id ?? deadline.id,
      createdAt: existing?.createdAt ?? deadline.createdAt,
      updatedAt: nowIso(),
    });
    await refresh();
  }, [refresh]);

  const ensureMedicationDeadline = useCallback(async (medication: Medication) => {
    if (!medication.active || medication.stock > medication.lowThreshold) return;
    const now = nowIso();
    const due = new Date();
    due.setDate(due.getDate() + 2);
    due.setHours(18, 0, 0, 0);
    await ensureDeadline({
      id: newId('deadline'), type: 'Farmaco da comprare', parentId: medication.parentId,
      title: `Comprare ${medication.name}`, dueAt: due.toISOString(),
      responsibleId: currentMemberId, reminderDays: 1, status: 'Da fare',
      linkedType: 'medication', linkedId: medication.id,
      notes: `Scorta: ${medication.stock} ${medication.stockUnit}.`,
      notificationId: null, completedAt: null, isDemo: medication.isDemo,
      createdAt: now, updatedAt: now,
    });
  }, [currentMemberId, ensureDeadline]);

  const ensurePlanDeadline = useCallback(async (plan: TreatmentPlan) => {
    if (!plan.expiresAt) return;
    const now = nowIso();
    await ensureDeadline({
      id: newId('deadline'), type: 'Piano da rinnovare', parentId: plan.parentId,
      title: `Rinnovare ${plan.title}`, dueAt: plan.expiresAt,
      responsibleId: currentMemberId, reminderDays: 7, status: 'Da fare',
      linkedType: 'plan', linkedId: plan.id, notes: plan.notes,
      notificationId: null, completedAt: null, isDemo: plan.isDemo,
      createdAt: now, updatedAt: now,
    });
  }, [currentMemberId, ensureDeadline]);

  const ensureAppointmentDeadline = useCallback(async (appointment: Appointment) => {
    const now = nowIso();
    await ensureDeadline({
      id: newId('deadline'), type: 'Controllo', parentId: appointment.parentId,
      title: appointment.title, dueAt: appointment.startsAt,
      responsibleId: appointment.responsibleId ?? appointment.accompanierId ?? currentMemberId,
      reminderDays: appointment.reminderDays, status: 'Da fare',
      linkedType: 'appointment', linkedId: appointment.id,
      notes: appointment.location, notificationId: null, completedAt: null,
      isDemo: appointment.isDemo, createdAt: now, updatedAt: now,
    });
  }, [currentMemberId, ensureDeadline]);

  const completeDeadline = useCallback(async (deadline: Deadline) => {
    setUndoSnapshot({ label: `Annullato: ${deadline.title}`, data: dataRef.current });
    const now = nowIso();
    const current = dataRef.current;
    if (deadline.linkedType === 'medication' && deadline.linkedId) {
      const med = current.medications.find((m) => m.id === deadline.linkedId);
      if (med) {
        await saveRow('medications', {
          ...med, stock: med.stock + (med.purchaseQuantity || 0),
          lastPurchasedAt: now, updatedAt: now,
        });
      }
    }
    if (deadline.linkedType === 'plan' && deadline.linkedId) {
      const plan = current.plans.find((p) => p.id === deadline.linkedId);
      if (plan) {
        const base = new Date(plan.expiresAt).getTime() > Date.now() ? plan.expiresAt : now;
        const nextExpiry = addMonths(base, plan.renewalMonths || 6);
        const updatedPlan = { ...plan, expiresAt: nextExpiry, updatedAt: now };
        await saveRow('treatment_plans', updatedPlan);
        await saveRow('deadlines', {
          id: newId('deadline'), type: 'Piano da rinnovare', parentId: plan.parentId,
          title: `Rinnovare ${plan.title}`, dueAt: nextExpiry,
          responsibleId: deadline.responsibleId ?? currentMemberId, reminderDays: 7,
          status: 'Da fare', linkedType: 'plan', linkedId: plan.id, notes: plan.notes,
          notificationId: null, completedAt: null, isDemo: plan.isDemo,
          createdAt: now, updatedAt: now,
        });
      }
    }
    await saveRow('deadlines', {
      ...deadline, status: 'Fatta', completedAt: now, updatedAt: now,
    });
    await saveRow('diary_notes', {
      id: newId('note'), parentId: deadline.parentId, authorId: currentMemberId,
      title: `Fatto: ${deadline.title}`,
      body: `Scadenza completata il ${formatDateTime(now)}.`,
      isDemo: 0, createdAt: now, updatedAt: now,
    });
    await refresh();
  }, [currentMemberId, refresh]);

  const completeVisitBooking: StoreValue['completeVisitBooking'] = useCallback(async (deadline, appointment) => {
    setUndoSnapshot({ label: `Annullato: ${deadline.title}`, data: dataRef.current });
    const now = nowIso();
    const appt: Appointment = {
      ...appointment, id: newId('appointment'), isDemo: 0, createdAt: now, updatedAt: now,
    };
    await saveRow('appointments', appt as unknown as Record<string, unknown>);
    await saveRow('deadlines', {
      ...deadline, status: 'Fatta', completedAt: now, updatedAt: now,
      linkedType: 'appointment', linkedId: appt.id,
    });
    await saveRow('diary_notes', {
      id: newId('note'), parentId: appt.parentId, authorId: currentMemberId,
      title: `Visita prenotata: ${appt.title}`,
      body: `${formatDateTime(appt.startsAt)}${appt.location ? ` · ${appt.location}` : ''}`,
      isDemo: 0, createdAt: now, updatedAt: now,
    });
    await refresh();
    await ensureAppointmentDeadline(appt);
  }, [currentMemberId, ensureAppointmentDeadline, refresh]);

  const openWhatsAppAlert = useCallback(async (deadline: Deadline, message: string) => {
    const member = dataRef.current.members.find((m) => m.id === deadline.responsibleId);
    const phone = cleanPhone(member?.phone ?? '');
    let channel = 'Condivisione di sistema';
    try {
      if (phone.length >= 8) {
        channel = 'WhatsApp';
        await Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
      } else if (Platform.OS === 'web') {
        channel = 'WhatsApp Web';
        await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`);
      } else {
        await Share.share({ title: 'Avviso Diario di famiglia', message });
      }
      await saveRow('whatsapp_alerts', {
        id: newId('whatsapp'), deadlineId: deadline.id, memberId: member?.id ?? null,
        recipientName: member?.name ?? 'Destinatario scelto in condivisione',
        message, channel, openedAt: nowIso(),
      });
      await refresh();
    } catch {
      Alert.alert('WhatsApp non aperto', 'Controlla che WhatsApp sia installato o usa la condivisione di sistema.');
    }
  }, [refresh]);

  const copyAttachmentLocally = useCallback(async (uri: string, name: string) => {
    if (Platform.OS === 'web') return uri; // su web niente copia locale: solo metadati
    const dir = new Directory(Paths.document, 'referti');
    dir.create({ idempotent: true, intermediates: true });
    const safeName = name.replace(/[^\w.\-]+/g, '_') || 'allegato';
    const destination = new File(dir, `${Date.now()}-${safeName}`);
    await new File(uri).copy(destination);
    return destination.uri;
  }, []);

  const deleteLocalFile = useCallback(async (uri?: string | null) => {
    if (!uri || Platform.OS === 'web') return;
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // Il riferimento nel database viene comunque rimosso dal chiamante.
    }
  }, []);

  const setNotificationsEnabled = useCallback(async (enabled: boolean) => {
    await dbSetSetting('notificationsEnabled', enabled ? '1' : '0');
    const next = await loadData();
    setData(next);
    dataRef.current = next;
    return syncNotifications(next, enabled);
  }, []);

  const reset = useCallback(async (mode: 'demo' | 'empty') => {
    await resetDatabase(mode);
    await refresh();
  }, [refresh]);

  const undoLast = useCallback(async () => {
    if (!undoSnapshot) return;
    await replaceAllData(undoSnapshot.data);
    setUndoSnapshot(null);
    await refresh();
  }, [undoSnapshot, refresh]);

  const postponeDeadline = useCallback(async (deadline: Deadline) => {
    setUndoSnapshot({ label: `Annullato rinvio: ${deadline.title}`, data: dataRef.current });
    const due = new Date(deadline.dueAt);
    due.setDate(due.getDate() + 1);
    await saveRow('deadlines', { ...deadline, dueAt: due.toISOString(), updatedAt: nowIso() });
    await refresh();
  }, [refresh]);

  const setSetting = useCallback(async (key: string, value: string) => {
    await dbSetSetting(key, value);
    await refresh();
  }, [refresh]);

  const setCurrentMember = useCallback(async (id: string) => {
    for (const m of dataRef.current.members) {
      const isMe = m.id === id ? 1 : 0;
      if (m.isMe !== isMe) await saveRow('members', { ...m, isMe, updatedAt: nowIso() });
    }
    await refresh();
  }, [refresh]);

  const value: StoreValue = {
    data, loading, error, currentMemberId, refresh, save, remove, addDiaryNote,
    completeDeadline, completeVisitBooking, ensureMedicationDeadline,
    ensurePlanDeadline, ensureAppointmentDeadline, openWhatsAppAlert,
    copyAttachmentLocally, deleteLocalFile, setNotificationsEnabled, reset,
    undoLast, undoLabel: undoSnapshot?.label ?? null, clearUndo: () => setUndoSnapshot(null),
    postponeDeadline, setSetting, setCurrentMember,
    exportJson: () => JSON.stringify(dataRef.current, null, 2),
    parentName: (id) => data.parents.find((p) => p.id === id)?.name ?? 'Famiglia',
    memberName: (id) => data.members.find((m) => m.id === id)?.name ?? 'Non assegnato',
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
