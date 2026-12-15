export type ParentId = string;
export type MemberRole = 'Amministratore' | 'Familiare' | 'Sola lettura';
export type DeadlineType =
  | 'Attività'
  | 'Cosa da fare'
  | 'Farmaco da comprare'
  | 'Visita da prenotare'
  | 'Piano da rinnovare'
  | 'Ricetta'
  | 'Controllo'
  | 'Altro';
export type DeadlineStatus = 'Da fare' | 'Fatta';

export interface Parent {
  id: ParentId;
  name: string;
  notes: string;
  communication: string;
  isDemo: number;
  createdAt: string;
  updatedAt: string;
}

export interface Member {
  id: string;
  name: string;
  phone: string;
  role: MemberRole;
  isMe: number;
  isDemo: number;
  createdAt: string;
  updatedAt: string;
}

export interface DiaryNote {
  id: string;
  parentId: string | null;
  authorId: string | null;
  title: string;
  body: string;
  isDemo: number;
  createdAt: string;
  updatedAt: string;
}

export interface Appointment {
  id: string;
  parentId: string;
  title: string;
  kind: string;
  startsAt: string;
  location: string;
  accompanierId: string | null;
  responsibleId: string | null;
  reminderDays: number;
  notes: string;
  isDemo: number;
  createdAt: string;
  updatedAt: string;
}

export interface Deadline {
  id: string;
  type: DeadlineType;
  parentId: string | null;
  title: string;
  dueAt: string;
  responsibleId: string | null;
  reminderDays: number;
  status: DeadlineStatus;
  linkedType: string | null;
  linkedId: string | null;
  notes: string;
  notificationId: string | null;
  completedAt: string | null;
  isDemo: number;
  createdAt: string;
  updatedAt: string;
}

export interface Medication {
  id: string;
  parentId: string;
  name: string;
  dose: string;
  schedule: string;
  stock: number;
  stockUnit: string;
  lowThreshold: number;
  purchaseQuantity: number;
  notes: string;
  activeIngredient: string;
  packageInfo: string;
  aic: string;
  atc: string;
  leafletUrl: string;
  active: number;
  lastPurchasedAt: string | null;
  isDemo: number;
  createdAt: string;
  updatedAt: string;
}

export interface TreatmentPlan {
  id: string;
  parentId: string;
  title: string;
  doctor: string;
  facility: string;
  controls: string;
  startsAt: string;
  expiresAt: string;
  renewalMonths: number;
  medicationIds: string;
  notes: string;
  attachmentUri: string | null;
  attachmentName: string | null;
  attachmentMime: string | null;
  isDemo: number;
  createdAt: string;
  updatedAt: string;
}

export type AnamnesisCategory =
  | 'Patologia'
  | 'Allergia'
  | 'Intervento o ricovero'
  | 'Esame rilevante'
  | 'Ausilio o dispositivo'
  | 'Medico'
  | 'Nota';

export interface AnamnesisEntry {
  id: string;
  parentId: string;
  category: AnamnesisCategory;
  title: string;
  detail: string;
  eventDate: string;
  doctor: string;
  updatedById: string | null;
  isDemo: number;
  createdAt: string;
  updatedAt: string;
}

export interface MedicalReport {
  id: string;
  parentId: string;
  title: string;
  category: string;
  reportDate: string;
  facility: string;
  doctor: string;
  notes: string;
  fileUri: string | null;
  fileName: string | null;
  mimeType: string | null;
  showToDoctor: number;
  linkedPlanId: string | null;
  isDemo: number;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppAlert {
  id: string;
  deadlineId: string | null;
  memberId: string | null;
  recipientName: string;
  message: string;
  channel: string;
  openedAt: string;
}

export interface AppData {
  parents: Parent[];
  members: Member[];
  notes: DiaryNote[];
  appointments: Appointment[];
  deadlines: Deadline[];
  medications: Medication[];
  plans: TreatmentPlan[];
  anamnesis: AnamnesisEntry[];
  reports: MedicalReport[];
  whatsappAlerts: WhatsAppAlert[];
  settings: Record<string, string>;
}

export const emptyData: AppData = {
  parents: [],
  members: [],
  notes: [],
  appointments: [],
  deadlines: [],
  medications: [],
  plans: [],
  anamnesis: [],
  reports: [],
  whatsappAlerts: [],
  settings: {},
};
