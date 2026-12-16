export type DisabilityType = 'A' | 'I' | 'SP' | 'T' | 'Dys' | 'H';
export type DisabilitySeverity = 'عميقة' | 'متوسطة' | 'خفيفة';
export type Gender = 'ذكر' | 'أنثى';
export type ReceiptType = 'supplier' | 'staff_indemnity';
export type StaffContractType = 'دائم' | 'حصص محددة' | 'رهن الإشارة' | 'متطوع';
export type StaffCategory = 'طبي وشبه طبي' | 'تربوي' | 'إداري وتقني' | 'دعم وخدمات';
export const STAFF_CATEGORIES: StaffCategory[] = ['طبي وشبه طبي', 'تربوي', 'إداري وتقني', 'دعم وخدمات'];

export type AttendanceStatus = 'present' | 'absent' | 'excused' | 'late' | 'leave';
export type AttendancePeriod = 'morning' | 'evening';
export type AttendancePersonType = 'beneficiary' | 'staff';

export const ATTENDANCE_STATUS_META: Record<
  AttendanceStatus,
  { label: string; short: string; colorClass: string; activeBg: string }
> = {
  present: { label: 'حاضر', short: 'ح', colorClass: 'text-[#0F766E]', activeBg: 'bg-[#0F766E] text-white border-[#0F766E]' },
  absent: { label: 'غائب', short: 'غ', colorClass: 'text-rose-700', activeBg: 'bg-rose-700 text-white border-rose-700' },
  excused: { label: 'مبرر', short: 'م', colorClass: 'text-amber-700', activeBg: 'bg-amber-600 text-white border-amber-600' },
  late: { label: 'متأخر', short: 'ت', colorClass: 'text-sky-700', activeBg: 'bg-sky-700 text-white border-sky-700' },
  leave: { label: 'رخصة', short: 'ر', colorClass: 'text-slate-700', activeBg: 'bg-slate-600 text-white border-slate-600' },
};

export type ServiceKey =
  | 'specialEducation'
  | 'ortho'
  | 'kine'
  | 'psychomot'
  | 'ergo'
  | 'psychologicalSupport'
  | 'vocationalTraining'
  | 'transport';

export interface ServiceDefinition {
  key: ServiceKey;
  labelAr: string;
  shortAr: string;
  codeFr: string;
  officialFr: string;
}

export const SERVICE_DEFINITIONS: ServiceDefinition[] = [
  { key: 'specialEducation', labelAr: 'التربية الخاصة', shortAr: 'تربية خاصة', codeFr: 'Éd. Spéc.', officialFr: 'Éducation spécialisée' },
  { key: 'ortho', labelAr: 'تصحيح النطق', shortAr: 'تصحيح النطق', codeFr: 'Ortho', officialFr: 'Orthophonie' },
  { key: 'kine', labelAr: 'الترويض الطبي', shortAr: 'ترويض طبي', codeFr: 'Kiné', officialFr: 'Kinésithérapie' },
  { key: 'psychomot', labelAr: 'النفس حركي', shortAr: 'نفسي حركي', codeFr: 'Psychomot', officialFr: 'Psychomotricité' },
  { key: 'ergo', labelAr: 'العلاج الوظيفي', shortAr: 'علاج وظيفي', codeFr: 'Ergo', officialFr: 'Ergothérapie' },
  { key: 'psychologicalSupport', labelAr: 'الدعم والمواكبة النفسية', shortAr: 'دعم نفسي', codeFr: 'Soutien Psy.', officialFr: 'Soutien psychologique' },
  { key: 'vocationalTraining', labelAr: 'التأهيل المهني', shortAr: 'تأهيل مهني', codeFr: 'Form. Prof.', officialFr: 'Formation professionnelle' },
  { key: 'transport', labelAr: 'النقل', shortAr: 'النقل', codeFr: 'Transport', officialFr: 'Transport' },
];

export const OFFICIAL_DISABILITY_CODES: DisabilityType[] = ['A', 'I', 'SP', 'T', 'Dys', 'H'];

export const DISABILITY_TYPE_LABELS: Record<DisabilityType, { ar: string; short: string; fr: string; footnote: string }> = {
  A: {
    ar: 'اضطراب طيف التوحد',
    short: 'توحد (A)',
    fr: 'TSA (A)',
    footnote: 'رمز (A) : بالنسبة لإعاقة التوحد',
  },
  I: {
    ar: 'الشلل الدماغي',
    short: 'شلل دماغي (I)',
    fr: 'IMC (I)',
    footnote: 'رمز (I) : بالنسبة للشلل الدماغي',
  },
  SP: {
    ar: 'الصمم العميق',
    short: 'صمم عميق (SP)',
    fr: 'Surdité profonde (SP)',
    footnote: 'رمز (SP) : بالنسبة لذوي الصمم العميق',
  },
  T: {
    ar: 'التثلث الصبغي 21',
    short: 'تثلث صبغي (T)',
    fr: 'Trisomie 21 (T)',
    footnote: 'رمز (T) : بالنسبة للتثلث الصبغي 21',
  },
  Dys: {
    ar: 'اضطرابات التعلم الخاصة (دسليكسيا)',
    short: 'دسليكسيا (Dys)',
    fr: 'Dyslexie (Dys)',
    footnote: 'رمز (Dys) : بالنسبة لاضطرابات التعلم الخاصة (دسليكسيا)',
  },
  H: {
    ar: 'باقي الإعاقات',
    short: 'إعاقات أخرى (H)',
    fr: 'Autres (H)',
    footnote: 'رمز (H) : بالنسبة لباقي الإعاقات',
  },
};

export const DISABILITY_SEVERITIES: DisabilitySeverity[] = ['عميقة', 'متوسطة', 'خفيفة'];

export const WORK_DAYS = [
  { key: 'mon', label: 'الإثنين' },
  { key: 'tue', label: 'الثلاثاء' },
  { key: 'wed', label: 'الأربعاء' },
  { key: 'thu', label: 'الخميس' },
  { key: 'fri', label: 'الجمعة' },
  { key: 'sat', label: 'السبت' },
] as const;

export const PLAN_DAYS = [
  { key: 'mon', label: 'الإثنين' },
  { key: 'tue', label: 'الثلاثاء' },
  { key: 'wed', label: 'الأربعاء' },
  { key: 'thu', label: 'الخميس' },
  { key: 'fri', label: 'الجمعة' },
] as const;

export type WorkDayKey = (typeof WORK_DAYS)[number]['key'];
export type PlanDayKey = (typeof PLAN_DAYS)[number]['key'];

export const STAFF_SPECIALTIES = [
  'التربية الخاصة',
  'تصحيح النطق',
  'الترويض الطبي',
  'الترويض النفسي حركي',
  'العلاج الوظيفي',
  'الدعم والمواكبة النفسية',
  'التأهيل المهني',
  'مدير(ة) المركز',
  'كاتب(ة) إداري(ة) ومنسق(ة)',
  'سائق النقل المدرسي',
  'مرافق(ة) النقل / نظافة',
] as const;

export const FINANCIAL_PURPOSES = [
  'وقود وزيوت',
  'مواد النظافة والتعقيم',
  'اقتناء معدات ولوازم',
  'خدمات إعلامية وتقنية',
  'صيانة وإصلاح حافلة النقل',
  'تأمين المستفيدين من النقل',
  'تغذية وإطعام',
  'أدوات تربوية وشبه طبية',
] as const;

export const MONTHS_AR = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'ماي',
  'يونيو',
  'يوليوز',
  'غشت',
  'شتنبر',
  'أكتوبر',
  'نونبر',
  'دجنبر',
] as const;

export const SCHOOL_YEAR_MONTHS = [
  'شتنبر',
  'أكتوبر',
  'نونبر',
  'دجنبر',
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'ماي',
  'يونيو',
  'يوليوز',
  'غشت',
] as const;

/* ==================== Attachment 2: Skill Assessment Catalog ==================== */
export interface SkillItemDef {
  id: string;
  label: string;
}

export interface SkillDomainDef {
  key: string;
  title: string;
  items: SkillItemDef[];
}

export const SKILL_ASSESSMENT_DOMAINS: SkillDomainDef[] = [
  {
    key: 'language',
    title: 'المهارات اللغوية والتواصلية',
    items: [
      { id: 'lang_1', label: 'فهم التعليمات البسيطة' },
      { id: 'lang_2', label: 'الاستجابة لنداء الاسم' },
      { id: 'lang_3', label: 'الإشارة إلى الأغراض المطلوبة' },
      { id: 'lang_4', label: 'إنتاج كلمات بسيطة' },
      { id: 'lang_5', label: 'استخدام إشارات للتعبير' },
      { id: 'lang_6', label: 'بدء المحادثة' },
      { id: 'lang_7', label: 'الحفاظ على التواصل البصري' },
      { id: 'lang_8', label: 'الإجابة على الأسئلة البسيطة' },
    ],
  },
  {
    key: 'social',
    title: 'المهارات الاجتماعية',
    items: [
      { id: 'soc_1', label: 'اللعب الجماعي' },
      { id: 'soc_2', label: 'التفاعل مع الأقران' },
      { id: 'soc_3', label: 'فهم القواعد الاجتماعية' },
      { id: 'soc_4', label: 'التكيف مع التغيرات' },
      { id: 'soc_5', label: 'إظهار التعاطف' },
      { id: 'soc_6', label: 'التعبير عن الاحتياجات' },
    ],
  },
  {
    key: 'cognitive',
    title: 'المهارات المعرفية',
    items: [
      { id: 'cog_1', label: 'التعرف على الألوان' },
      { id: 'cog_2', label: 'التعرف على الأشكال' },
      { id: 'cog_3', label: 'العد إلى 10 أو أكثر' },
      { id: 'cog_4', label: 'إجراء عمليات بسيطة' },
      { id: 'cog_5', label: 'إكمال الألغاز' },
      { id: 'cog_6', label: 'إيجاد الحلول للألعاب' },
    ],
  },
  {
    key: 'motor',
    title: 'المهارات الحركية',
    items: [
      { id: 'mot_1', label: 'المشي، الجري، القفز' },
      { id: 'mot_2', label: 'التسلق' },
      { id: 'mot_3', label: 'استخدام الأدوات البسيطة' },
      { id: 'mot_4', label: 'الإمساك بالقلم' },
    ],
  },
  {
    key: 'autonomy',
    title: 'المهارات الذاتية والاستقلالية',
    items: [
      { id: 'aut_1', label: 'غسل اليدين' },
      { id: 'aut_2', label: 'استخدام الحمام' },
      { id: 'aut_3', label: 'ارتداء الملابس' },
      { id: 'aut_4', label: 'تناول الطعام باستخدام أدوات' },
    ],
  },
  {
    key: 'behavior',
    title: 'السلوكيات والتصرفات',
    items: [
      { id: 'beh_1', label: 'الالتزام بالأنشطة' },
      { id: 'beh_2', label: 'تجنب نوبات الغضب' },
      { id: 'beh_3', label: 'تقليل العدوانية' },
      { id: 'beh_4', label: 'التركيز لفترة محددة' },
    ],
  },
];

/* ==================== Entities ==================== */
export interface AssociationSettings {
  id: number;
  associationNameAr: string;
  associationNameFr: string;
  centerNameAr: string;
  centerNameFr: string;
  city: string;
  region: string;
  province: string;
  address: string;
  schoolYear: string;
  presidentName: string;
  directorName: string;
  psychologistName: string;
  phone: string;
  email: string;
  logoUrl: string;
  archiveFolderPath?: string;
  updatedAt: string;
}

export interface Beneficiary {
  id: number;
  fullName: string;
  gender: Gender;
  age: number;
  birthDate: string;
  disabilityType: DisabilityType;
  disabilitySeverity: DisabilitySeverity;
  guardianName: string;
  guardianCin: string;
  guardianPhone: string;
  fatherName: string;
  motherName: string;
  address: string;
  diagnosis: string;
  services: Record<ServiceKey, boolean>;
  enrollmentDate: string;
  photoUrl?: string;
  isArchived?: boolean;
  archivedAt?: string;
  archiveReason?: string;
  attachments?: DigitalAttachment[];
  notes: string;
}

export interface DigitalAttachment {
  id: string;
  label: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  uploadedAt: string;
}

export interface DaySchedule {
  morning: boolean;
  evening: boolean;
}

export interface MedicalStaff {
  id: number;
  fullName: string;
  specialty: string;
  staffCategory: StaffCategory;
  cin: string;
  diploma: string;
  experienceYears: number;
  cnssDeclared: boolean;
  cnssReason: string;
  contractType: StaffContractType;
  contractEndDate?: string;
  phone: string;
  schedule: Record<WorkDayKey, DaySchedule>;
  isArchived?: boolean;
  archivedAt?: string;
  archiveReason?: string;
  attachments?: DigitalAttachment[];
  notes: string;
}

export interface FinancialReceipt {
  id: number;
  receiptType: ReceiptType;
  receiptNumber: string;
  beneficiaryName: string;
  identifier: string;
  amount: number;
  amountInWords: string;
  checkNumber: string;
  bankName: string;
  purpose: string;
  monthsCovered: string;
  staffRole: string;
  receiptDate: string;
  city: string;
  notes: string;
}

export interface VisitMinute {
  id: number;
  minuteNumber: string;
  visitDate: string;
  startTime: string;
  endTime: string;
  staffIds: number[];
  observations: string;
  recommendations: string;
  createdAt: string;
}

export interface PeriodicActivity {
  date: string;
  title: string;
  location: string;
  participants: string;
}

export interface PeriodicReport {
  id: number;
  cycle: string;
  monthsCovered: string;
  reportDate: string;
  summary: string;
  activities: PeriodicActivity[];
  staffNotes: string;
  medicalTeamNotes: string;
  beneficiariesNotes: string;
  guardiansNotes: string;
  humanitarianQuote: string;
  conclusions: string;
}

export interface WeeklyPlanRow {
  dayKey: PlanDayKey;
  dayLabel: string;
  session: string;
  objectives: string;
}

export interface WeeklyPlan {
  id: number;
  centerName: string;
  schoolYear: string;
  weekNumber: string;
  startDate: string;
  endDate: string;
  specialty: string;
  specialistName: string;
  rows: WeeklyPlanRow[];
}

export interface SkillEntry {
  status: 'pass' | 'fail' | '';
  attempts: string;
  notes: string;
}

export type AssessmentStage = 'أولي' | 'مرحلي' | 'نهائي';

export interface SkillAssessment {
  id: number;
  beneficiaryId: number;
  childName: string;
  age: number;
  gender: Gender;
  diagnosis: string;
  educatorName: string;
  assessorName: string;
  assessmentDate: string;
  assessmentStage?: AssessmentStage;
  entries: Record<string, SkillEntry>;
  generalNotes: string;
  shortTermGoals: string;
  longTermGoals: string;
}

export interface IndividualProject {
  id: number;
  beneficiaryId: number;
  schoolYear: string;
  disabilityDescription: string;
  spaceOfSchooling: 'specialized' | 'inclusive';
  objEducation: string;
  objSocial: string;
  objCommunication: string;
  objMotor: string;
  objVocational: string;
  inclusionHoursPerWeek: string;
  certExamCandidate: string;
  updatedAt: string;
}

export interface MeetingSchedule {
  id: number;
  mode: 'school' | 'fiscal';
  yearLabel: string;
  multidisciplinary: Record<string, boolean>;
  families: Record<string, boolean>;
}

export interface AttendanceRecord {
  id: number;
  personType: AttendancePersonType;
  personId: number;
  date: string;
  period: AttendancePeriod;
  status: AttendanceStatus;
  arrivalTime: string;
  departureTime: string;
  reason: string;
  notes: string;
  recordedBy: string;
  updatedAt: string;
}

export interface FollowUpLog {
  id: number;
  personType: AttendancePersonType;
  personId: number;
  logDate: string;
  periodType: 'daily' | 'weekly' | 'monthly';
  behaviorMood: string;
  progressNote: string;
  guardianFeedback: string;
  guardianContacted: boolean;
  recordedBy: string;
  createdAt: string;
}

export interface LiteraryEducatorBox {
  staffId: number;
  educatorName: string;
  specialty: string;
  content: string;
}

export interface LiteraryReportPhoto {
  id: string;
  dataUrl: string;
  caption: string;
}

export interface LiteraryReport {
  id: number;
  reportNumber: string;
  cycle: string;
  periodLabel: string;
  schoolYear: string;
  reportDate: string;
  preparedPlace: string;
  title: string;
  creationMode: 'boxes' | 'smart_editor';
  introContext: string;
  objectives: string;
  educationalActivities: string;
  medicalRehabActivities: string;
  parallelSocialActivities: string;
  partnershipsGovernance: string;
  constraintsChallenges: string;
  recommendationsProspects: string;
  directorNotes: string;
  educatorBoxes: LiteraryEducatorBox[];
  richBodyHtml: string;
  photos?: LiteraryReportPhoto[];
  statsBeneficiaries: number;
  statsFemales: number;
  statsStaff: number;
  statsAttendanceRate: string;
  secretaryName: string;
  createdAt: string;
}

export type FinancialTxKind = 'income' | 'expense';

export interface FinancialTransaction {
  id: number;
  kind: FinancialTxKind;
  category: string;
  title: string;
  partyName: string;
  amount: number;
  hasReceipt: boolean;
  receiptRef: string;
  paymentMethod: 'شيك' | 'نقداً' | 'تحويل بنكي';
  txDate: string;
  notes: string;
  createdAt: string;
}

export interface WriterDocument {
  id: number;
  title: string;
  docNumber: string;
  docDate: string;
  withHeader: boolean;
  bodyHtml: string;
  updatedAt: string;
}

export type UserRole = 'المدير' | 'الكاتب الإداري' | 'المربية' | 'أمين المال';

export interface AppUser {
  id: number;
  fullName: string;
  role: UserRole;
  pinCode: string;
  active: boolean;
}

export interface AuditLogEntry {
  id: number;
  actorName: string;
  actorRole: string;
  actionType: string;
  entityType: string;
  entityLabel: string;
  details: string;
  createdAt: string;
}

export interface IssuedCertificate {
  id: number;
  referenceNumber: string;
  docType: string;
  docTypeLabel: string;
  beneficiaryId: number | null;
  beneficiaryName: string;
  issueDate: string;
  schoolYear: string;
  summary: string;
  createdAt: string;
}

export type CorrespondenceKind = 'صادر' | 'وارد';

export interface CorrespondenceRecord {
  id: number;
  regNumber: string;
  kind: CorrespondenceKind;
  regDate: string;
  party: string;
  subject: string;
  notes: string;
  attachments: DigitalAttachment[];
  createdAt: string;
}

export type LegalDocCategory =
  | 'القانون الأساسي'
  | 'وصل الإيداع'
  | 'محضر الجمع العام'
  | 'اتفاقية شراكة'
  | 'وثيقة قانونية أخرى';

export interface LegalDocumentRecord {
  id: number;
  category: LegalDocCategory;
  title: string;
  issueDate: string;
  expiryDate: string;
  authority: string;
  notes: string;
  attachments: DigitalAttachment[];
  createdAt: string;
}

export type InventoryCategory =
  | 'المعدات شبه الطبية'
  | 'الحواسيب والمعلوميات'
  | 'الأثاث والتجهيزات'
  | 'اللوازم التربوية'
  | 'تجهيزات أخرى';

export type InventoryCondition = 'جيدة' | 'تحتاج صيانة' | 'متلفة';

export interface InventoryItem {
  id: number;
  name: string;
  category: InventoryCategory;
  quantity: number;
  condition: InventoryCondition;
  acquisitionDate: string;
  estimatedValue: number;
  location: string;
  notes: string;
  createdAt: string;
}

export const ROLE_ALLOWED_ROUTES: Record<UserRole, AppRoute[]> = {
  المدير: ['dashboard', 'beneficiaries', 'staff', 'attendance', 'certificates', 'education', 'finance', 'registry', 'inventory', 'settings'],
  'الكاتب الإداري': ['dashboard', 'beneficiaries', 'attendance', 'certificates', 'registry', 'inventory'],
  المربية: ['dashboard', 'attendance', 'education'],
  'أمين المال': ['dashboard', 'certificates', 'finance'],
};

declare global {
  interface Window {
    desktopInfo?: {
      isElectron: boolean;
      platform: string;
      chooseArchiveDir?: () => Promise<{ canceled: boolean; path: string }>;
      writeArchiveSnapshot?: (folderPath: string, jsonContent: string) => Promise<{ success: boolean; mainFile?: string; datedFile?: string; error?: string }>;
      readArchiveSnapshot?: (folderPath?: string) => Promise<{ success: boolean; canceled?: boolean; content?: string; filePath?: string; error?: string }>;
      openArchiveDir?: (folderPath: string) => Promise<{ success: boolean }>;
    };
  }
}

export type AppRoute =
  | 'dashboard'
  | 'beneficiaries'
  | 'staff'
  | 'attendance'
  | 'certificates'
  | 'education'
  | 'finance'
  | 'registry'
  | 'inventory'
  | 'settings';

export interface AdminProtectedZones {
  directorSpace: boolean;
  staffManagement: boolean;
  attendanceControl: boolean;
  settingsControl: boolean;
}

export const DEFAULT_ADMIN_ZONES: AdminProtectedZones = {
  directorSpace: true,
  staffManagement: true,
  attendanceControl: true,
  settingsControl: true,
};

export interface AdminConfigStatus {
  isConfigured: boolean;
  username: string;
  protectedZones: AdminProtectedZones;
  updatedAt: string;
}
