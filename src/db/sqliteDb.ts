import initSqlJs, { Database, SqlValue } from 'sql.js';
import type {
  AdminConfigStatus,
  AdminProtectedZones,
  AppUser,
  AssessmentStage,
  AssociationSettings,
  AttendancePeriod,
  AttendancePersonType,
  AttendanceRecord,
  AttendanceStatus,
  AuditLogEntry,
  Beneficiary,
  CorrespondenceKind,
  CorrespondenceRecord,
  DaySchedule,
  DigitalAttachment,
  DisabilityType,
  FinancialReceipt,
  FinancialTransaction,
  FollowUpLog,
  IndividualProject,
  InventoryCategory,
  InventoryCondition,
  InventoryItem,
  IssuedCertificate,
  LegalDocCategory,
  LegalDocumentRecord,
  LiteraryEducatorBox,
  LiteraryReport,
  LiteraryReportPhoto,
  MedicalStaff,
  MeetingSchedule,
  PeriodicActivity,
  PeriodicReport,
  ServiceKey,
  SkillAssessment,
  SkillEntry,
  StaffCategory,
  StaffContractType,
  VisitMinute,
  WeeklyPlan,
  WeeklyPlanRow,
  WorkDayKey,
  WriterDocument,
  UserRole,
} from '../types';
import { DEFAULT_ADMIN_ZONES } from '../types';
import { createPasswordCredential, verifyPasswordCredential } from '../utils/adminAuth';
import { amountToArabicWords } from '../utils/tafqeet';

export const DEFAULT_LOGO_PATH = './assets/aistudio/Gemini_Generated_Image_dcjicqdcjicqdcji_70787321.jpeg';
const LEGACY_LOGO_SNIPPET = 'lmddh_inspired_emblem';

const IDB_NAME = 'agdz_association_sqlite_v2';
const IDB_STORE = 'database';
const IDB_KEY = 'sqlite_binary';

let dbInstance: Database | null = null;
let initPromise: Promise<Database> | null = null;

/* ==================== IndexedDB Persistence ==================== */
function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadBinaryFromIDB(): Promise<Uint8Array | null> {
  try {
    const idb = await openIDB();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        const res = req.result;
        if (res instanceof Uint8Array) resolve(res);
        else if (res instanceof ArrayBuffer) resolve(new Uint8Array(res));
        else resolve(null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function saveBinaryToIDB(data: Uint8Array): Promise<void> {
  try {
    const idb = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.put(data, IDB_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage quota errors
  }
}

async function persistDb(): Promise<void> {
  if (!dbInstance) return;
  const binary = dbInstance.export();
  await saveBinaryToIDB(binary);
}

/* ==================== Safe Column Helper for Migrations ==================== */
function ensureColumn(db: Database, table: string, column: string, definition: string): void {
  const res = db.exec(`PRAGMA table_info(${table})`);
  if (res.length === 0) return;
  const cols = res[0].values.map((row) => String(row[1]));
  if (!cols.includes(column)) {
    db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

/* ==================== Schema & Seed ==================== */
function createSchema(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS association_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      association_name_ar TEXT NOT NULL,
      association_name_fr TEXT NOT NULL,
      center_name_ar TEXT NOT NULL,
      center_name_fr TEXT NOT NULL,
      city TEXT NOT NULL,
      region TEXT DEFAULT 'درعة - تافيلالت',
      province TEXT NOT NULL,
      address TEXT DEFAULT 'حي النخيل، أكدز، إقليم زاكورة',
      school_year TEXT NOT NULL,
      president_name TEXT NOT NULL,
      director_name TEXT NOT NULL,
      psychologist_name TEXT DEFAULT 'إلياس كريم',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      logo_url TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS beneficiaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      gender TEXT NOT NULL,
      age INTEGER NOT NULL,
      birth_date TEXT DEFAULT '',
      disability_type TEXT NOT NULL,
      disability_severity TEXT NOT NULL,
      guardian_name TEXT NOT NULL,
      guardian_cin TEXT NOT NULL,
      guardian_phone TEXT DEFAULT '',
      father_name TEXT DEFAULT '',
      mother_name TEXT DEFAULT '',
      address TEXT DEFAULT '',
      diagnosis TEXT DEFAULT '',
      services_json TEXT NOT NULL,
      enrollment_date TEXT DEFAULT '',
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS medical_staff (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      specialty TEXT NOT NULL,
      staff_category TEXT DEFAULT 'طبي وشبه طبي',
      cin TEXT DEFAULT '',
      diploma TEXT DEFAULT '',
      experience_years INTEGER DEFAULT 0,
      cnss_declared INTEGER DEFAULT 0,
      cnss_reason TEXT DEFAULT '',
      contract_type TEXT DEFAULT 'دائم',
      phone TEXT DEFAULT '',
      schedule_json TEXT NOT NULL,
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS financial_receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_type TEXT DEFAULT 'supplier',
      receipt_number TEXT NOT NULL,
      beneficiary_name TEXT NOT NULL,
      identifier TEXT NOT NULL,
      amount REAL NOT NULL,
      amount_in_words TEXT NOT NULL,
      check_number TEXT NOT NULL,
      bank_name TEXT DEFAULT '',
      purpose TEXT NOT NULL,
      months_covered TEXT DEFAULT '',
      staff_role TEXT DEFAULT '',
      receipt_date TEXT NOT NULL,
      city TEXT NOT NULL,
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS visit_minutes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      minute_number TEXT NOT NULL,
      visit_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      staff_ids_json TEXT NOT NULL,
      observations TEXT NOT NULL,
      recommendations TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS periodic_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cycle TEXT NOT NULL,
      months_covered TEXT NOT NULL,
      report_date TEXT NOT NULL,
      summary TEXT DEFAULT '',
      activities_json TEXT NOT NULL,
      staff_notes TEXT DEFAULT '',
      medical_team_notes TEXT DEFAULT '',
      beneficiaries_notes TEXT DEFAULT '',
      guardians_notes TEXT DEFAULT '',
      humanitarian_quote TEXT DEFAULT '',
      conclusions TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS weekly_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      center_name TEXT NOT NULL,
      school_year TEXT NOT NULL,
      week_number TEXT NOT NULL,
      start_date TEXT DEFAULT '',
      end_date TEXT DEFAULT '',
      specialty TEXT NOT NULL,
      specialist_name TEXT DEFAULT '',
      rows_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS skill_assessments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      beneficiary_id INTEGER DEFAULT 0,
      child_name TEXT NOT NULL,
      age INTEGER NOT NULL,
      gender TEXT NOT NULL,
      diagnosis TEXT DEFAULT '',
      educator_name TEXT DEFAULT '',
      assessor_name TEXT DEFAULT 'إلياس كريم',
      assessment_date TEXT NOT NULL,
      entries_json TEXT NOT NULL,
      general_notes TEXT DEFAULT '',
      short_term_goals TEXT DEFAULT '',
      long_term_goals TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS individual_projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      beneficiary_id INTEGER NOT NULL,
      school_year TEXT NOT NULL,
      disability_description TEXT DEFAULT '',
      space_of_schooling TEXT DEFAULT 'specialized',
      obj_education TEXT DEFAULT '',
      obj_social TEXT DEFAULT '',
      obj_communication TEXT DEFAULT '',
      obj_motor TEXT DEFAULT '',
      obj_vocational TEXT DEFAULT '',
      inclusion_hours_per_week TEXT DEFAULT '',
      cert_exam_candidate TEXT DEFAULT 'لا',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meeting_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      year_label TEXT NOT NULL,
      multidisciplinary_json TEXT NOT NULL,
      families_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_type TEXT NOT NULL,
      person_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      period TEXT NOT NULL,
      status TEXT NOT NULL,
      arrival_time TEXT DEFAULT '',
      departure_time TEXT DEFAULT '',
      reason TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      recorded_by TEXT DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(person_type, person_id, date, period)
    );

    CREATE TABLE IF NOT EXISTS follow_up_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_type TEXT NOT NULL,
      person_id INTEGER NOT NULL,
      log_date TEXT NOT NULL,
      period_type TEXT DEFAULT 'daily',
      behavior_mood TEXT DEFAULT '',
      progress_note TEXT DEFAULT '',
      guardian_feedback TEXT DEFAULT '',
      guardian_contacted INTEGER DEFAULT 0,
      recorded_by TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS literary_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_number TEXT NOT NULL,
      cycle TEXT NOT NULL,
      period_label TEXT NOT NULL,
      school_year TEXT NOT NULL,
      report_date TEXT NOT NULL,
      prepared_place TEXT DEFAULT '',
      title TEXT NOT NULL,
      creation_mode TEXT DEFAULT 'boxes',
      intro_context TEXT DEFAULT '',
      objectives TEXT DEFAULT '',
      educational_activities TEXT DEFAULT '',
      medical_rehab_activities TEXT DEFAULT '',
      parallel_social_activities TEXT DEFAULT '',
      partnerships_governance TEXT DEFAULT '',
      constraints_challenges TEXT DEFAULT '',
      recommendations_prospects TEXT DEFAULT '',
      director_notes TEXT DEFAULT '',
      educator_boxes_json TEXT DEFAULT '[]',
      rich_body_html TEXT DEFAULT '',
      stats_beneficiaries INTEGER DEFAULT 0,
      stats_females INTEGER DEFAULT 0,
      stats_staff INTEGER DEFAULT 0,
      stats_attendance_rate TEXT DEFAULT '—',
      secretary_name TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      protected_zones_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS financial_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
      category TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      party_name TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL DEFAULT 0,
      has_receipt INTEGER NOT NULL DEFAULT 0,
      receipt_ref TEXT DEFAULT '',
      payment_method TEXT NOT NULL DEFAULT 'شيك',
      tx_date TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS writer_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      doc_number TEXT DEFAULT '',
      doc_date TEXT NOT NULL,
      with_header INTEGER NOT NULL DEFAULT 1,
      body_html TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'المدير',
      pin_code TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action_type TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_label TEXT NOT NULL,
      details TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS issued_certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_number TEXT NOT NULL UNIQUE,
      doc_type TEXT NOT NULL,
      doc_type_label TEXT NOT NULL,
      beneficiary_id INTEGER,
      beneficiary_name TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      school_year TEXT DEFAULT '',
      summary TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS correspondence_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reg_number TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'وارد',
      reg_date TEXT NOT NULL,
      party TEXT NOT NULL,
      subject TEXT NOT NULL,
      notes TEXT DEFAULT '',
      attachments_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS legal_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      issue_date TEXT DEFAULT '',
      expiry_date TEXT DEFAULT '',
      authority TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      attachments_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      condition TEXT NOT NULL DEFAULT 'جيدة',
      acquisition_date TEXT DEFAULT '',
      estimated_value REAL DEFAULT 0,
      location TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  // Safe migrations for imported v1/v2 backups
  ensureColumn(db, 'association_settings', 'region', "TEXT DEFAULT 'درعة - تافيلالت'");
  ensureColumn(db, 'association_settings', 'address', "TEXT DEFAULT 'حي النخيل، أكدز، إقليم زاكورة'");
  ensureColumn(db, 'association_settings', 'psychologist_name', "TEXT DEFAULT 'إلياس كريم'");
  ensureColumn(db, 'association_settings', 'archive_folder_path', "TEXT DEFAULT ''");

  ensureColumn(db, 'beneficiaries', 'father_name', "TEXT DEFAULT ''");
  ensureColumn(db, 'beneficiaries', 'mother_name', "TEXT DEFAULT ''");
  ensureColumn(db, 'beneficiaries', 'address', "TEXT DEFAULT ''");
  ensureColumn(db, 'beneficiaries', 'diagnosis', "TEXT DEFAULT ''");
  ensureColumn(db, 'beneficiaries', 'photo_url', "TEXT DEFAULT ''");
  ensureColumn(db, 'beneficiaries', 'is_archived', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'beneficiaries', 'archived_at', "TEXT DEFAULT ''");
  ensureColumn(db, 'beneficiaries', 'archive_reason', "TEXT DEFAULT ''");
  ensureColumn(db, 'beneficiaries', 'attachments_json', "TEXT DEFAULT '[]'");

  ensureColumn(db, 'medical_staff', 'staff_category', "TEXT DEFAULT 'طبي وشبه طبي'");
  ensureColumn(db, 'medical_staff', 'cin', "TEXT DEFAULT ''");
  ensureColumn(db, 'medical_staff', 'diploma', "TEXT DEFAULT ''");
  ensureColumn(db, 'medical_staff', 'experience_years', 'INTEGER DEFAULT 0');
  ensureColumn(db, 'medical_staff', 'cnss_declared', 'INTEGER DEFAULT 0');
  ensureColumn(db, 'medical_staff', 'cnss_reason', "TEXT DEFAULT ''");
  ensureColumn(db, 'medical_staff', 'contract_type', "TEXT DEFAULT 'دائم'");
  ensureColumn(db, 'medical_staff', 'contract_end_date', "TEXT DEFAULT ''");
  ensureColumn(db, 'medical_staff', 'is_archived', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'medical_staff', 'archived_at', "TEXT DEFAULT ''");
  ensureColumn(db, 'medical_staff', 'archive_reason', "TEXT DEFAULT ''");
  ensureColumn(db, 'medical_staff', 'attachments_json', "TEXT DEFAULT '[]'");

  ensureColumn(db, 'financial_receipts', 'receipt_type', "TEXT DEFAULT 'supplier'");
  ensureColumn(db, 'financial_receipts', 'months_covered', "TEXT DEFAULT ''");
  ensureColumn(db, 'financial_receipts', 'staff_role', "TEXT DEFAULT ''");

  ensureColumn(db, 'periodic_reports', 'staff_notes', "TEXT DEFAULT ''");
  ensureColumn(db, 'periodic_reports', 'medical_team_notes', "TEXT DEFAULT ''");
  ensureColumn(db, 'periodic_reports', 'beneficiaries_notes', "TEXT DEFAULT ''");
  ensureColumn(db, 'periodic_reports', 'guardians_notes', "TEXT DEFAULT ''");
  ensureColumn(db, 'periodic_reports', 'humanitarian_quote', "TEXT DEFAULT ''");

  ensureColumn(db, 'literary_reports', 'creation_mode', "TEXT DEFAULT 'boxes'");
  ensureColumn(db, 'literary_reports', 'director_notes', "TEXT DEFAULT ''");
  ensureColumn(db, 'literary_reports', 'educator_boxes_json', "TEXT DEFAULT '[]'");
  ensureColumn(db, 'literary_reports', 'rich_body_html', "TEXT DEFAULT ''");
  ensureColumn(db, 'literary_reports', 'photos_json', "TEXT DEFAULT '[]'");
  ensureColumn(db, 'skill_assessments', 'assessment_stage', "TEXT DEFAULT 'أولي'");
}

function seedDatabase(db: Database): void {
  const now = new Date().toISOString().slice(0, 10);

  db.run(
    `INSERT OR REPLACE INTO association_settings (
      id, association_name_ar, association_name_fr, center_name_ar, center_name_fr,
      city, region, province, address, school_year, president_name, director_name, psychologist_name,
      phone, email, logo_url, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      1,
      'جمعية أكدز لذوي الاحتياجات الخاصة بأكدز',
      'Association Agdz pour les Personnes à Besoins Spécifiques',
      'المركز السوسيوتربوي للأطفال ذوي الإعاقة بأكدز',
      'Centre Socio-Éducatif pour Enfants en Situation de Handicap - Agdz',
      'أكدز',
      'درعة - تافيلالت',
      'إقليم زاكورة',
      'حي النخيل، أكدز، إقليم زاكورة',
      '2025/2026',
      'لطيفة لمقريش',
      'العرابي لعظيمي',
      'إلياس كريم',
      '0524840000',
      'contact@assagdz.ma',
      DEFAULT_LOGO_PATH,
      now,
    ]
  );

  // 5 Seed Beneficiaries using official PDF codes (A, I, SP, T, Dys, H)
  const seedBeneficiaries: Array<[string, string, number, string, DisabilityType, string, string, string, string, string, string, string, string, Record<ServiceKey, boolean>, string, string]> = [
    [
      'يوسف أيت لحسن',
      'ذكر',
      9,
      '2017-03-14',
      'A',
      'متوسطة',
      'الحسن أيت لحسن',
      'PB145820',
      '0661245890',
      'الحسن أيت لحسن',
      'خديجة أمغار',
      'أكدز - حي المسيرة',
      'اضطراب طيف التوحد (TSA)',
      { specialEducation: true, ortho: true, kine: false, psychomot: true, ergo: false, psychologicalSupport: true, vocationalTraining: false, transport: true },
      '2024-09-12',
      'تحسن ملحوظ في مهارات التواصل اللفظي والاندماج داخل الفصل.',
    ],
    [
      'سلمى بنعلي',
      'أنثى',
      11,
      '2015-07-22',
      'I',
      'عميقة',
      'محمد بنعلي',
      'PB198431',
      '0670451238',
      'محمد بنعلي',
      'فاطمة الزهراء الناصري',
      'أكدز - حي النخيل',
      'شلل دماغي (IMC)',
      { specialEducation: true, ortho: false, kine: true, psychomot: true, ergo: true, psychologicalSupport: true, vocationalTraining: false, transport: true },
      '2023-10-03',
      'تستفيد من حصص منتظمة في الترويض الطبي والعلاج الوظيفي.',
    ],
    [
      'آدم أمغار',
      'ذكر',
      7,
      '2019-01-08',
      'T',
      'خفيفة',
      'رشيد أمغار',
      'PB223104',
      '0652897412',
      'رشيد أمغار',
      'أمينة أيت سعيد',
      'أكدز - تامكروت طريق زاكورة',
      'التثلث الصبغي 21 (Trisomie 21)',
      { specialEducation: true, ortho: true, kine: false, psychomot: true, ergo: false, psychologicalSupport: false, vocationalTraining: false, transport: true },
      '2025-09-15',
      'استجابة إيجابية للأنشطة الحسية الحركية وتطوير التركيز.',
    ],
    [
      'فاطمة الزهراء إدريسي',
      'أنثى',
      13,
      '2013-11-02',
      'Dys',
      'متوسطة',
      'عبد الرحمان إدريسي',
      'PB112976',
      '0668334109',
      'عبد الرحمان إدريسي',
      'حليمة بناني',
      'أكدز - حي أيت حمدان',
      'اضطرابات التعلم الخاصة (Dyslexie)',
      { specialEducation: true, ortho: true, kine: false, psychomot: false, ergo: true, psychologicalSupport: true, vocationalTraining: true, transport: true },
      '2022-09-18',
      'مندمجة في ورشة التأهيل المهني (الأشغال اليدوية).',
    ],
    [
      'مريم أوحدو',
      'أنثى',
      10,
      '2016-05-19',
      'SP',
      'عميقة',
      'أحمد أوحدو',
      'PB167542',
      '0677901245',
      'أحمد أوحدو',
      'سعاد لمغاري',
      'أكدز - دوار تيزكي',
      'صمم عميق (Surdité profonde)',
      { specialEducation: true, ortho: true, kine: true, psychomot: true, ergo: false, psychologicalSupport: true, vocationalTraining: false, transport: true },
      '2024-09-10',
      'تحتاج إلى مواكبة فردية مكثفة وتنسيق مستمر مع ولي الأمر.',
    ],
  ];

  for (const b of seedBeneficiaries) {
    db.run(
      `INSERT INTO beneficiaries (
        full_name, gender, age, birth_date, disability_type, disability_severity,
        guardian_name, guardian_cin, guardian_phone, father_name, mother_name, address, diagnosis,
        services_json, enrollment_date, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], JSON.stringify(b[13]), b[14], b[15]]
    );
  }

  // 2 Seed Medical Staff + CIN/Diploma/CNSS (Model 9)
  const staff1Schedule: Record<WorkDayKey, DaySchedule> = {
    mon: { morning: true, evening: true },
    tue: { morning: true, evening: false },
    wed: { morning: true, evening: true },
    thu: { morning: false, evening: true },
    fri: { morning: true, evening: false },
    sat: { morning: false, evening: false },
  };

  const staff2Schedule: Record<WorkDayKey, DaySchedule> = {
    mon: { morning: true, evening: false },
    tue: { morning: true, evening: true },
    wed: { morning: false, evening: true },
    thu: { morning: true, evening: true },
    fri: { morning: true, evening: true },
    sat: { morning: true, evening: false },
  };

  const fullWeekSchedule: Record<WorkDayKey, DaySchedule> = {
    mon: { morning: true, evening: true },
    tue: { morning: true, evening: true },
    wed: { morning: true, evening: true },
    thu: { morning: true, evening: true },
    fri: { morning: true, evening: true },
    sat: { morning: true, evening: false },
  };

  db.run(
    `INSERT INTO medical_staff (full_name, specialty, staff_category, cin, diploma, experience_years, cnss_declared, cnss_reason, contract_type, phone, schedule_json, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['ذ. كريم المنصوري', 'تصحيح النطق', 'طبي وشبه طبي', 'PB132450', 'إجازة مهنية في تقويم النطق', 6, 1, '', 'دائم', '0661889941', JSON.stringify(staff1Schedule), 'مكلف بتشخيص وتتبع اضطرابات النطق واللغة.']
  );

  db.run(
    `INSERT INTO medical_staff (full_name, specialty, staff_category, cin, diploma, experience_years, cnss_declared, cnss_reason, contract_type, phone, schedule_json, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['ذة. نادية بوعلام', 'الترويض النفسي حركي', 'طبي وشبه طبي', 'PB184712', 'دبلوم الترويض النفسي حركي', 4, 1, '', 'حصص محددة', '0662334475', JSON.stringify(staff2Schedule), 'مسؤولة عن الجذاذات الأسبوعية للترويض النفسي حركي.']
  );

  db.run(
    `INSERT INTO medical_staff (full_name, specialty, staff_category, cin, diploma, experience_years, cnss_declared, cnss_reason, contract_type, phone, schedule_json, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['ذة. فاطمة الزهراء التازي', 'التربية الخاصة', 'تربوي', 'PB195320', 'دبلوم التربية المتخصصة', 5, 1, '', 'دائم', '0663412098', JSON.stringify(fullWeekSchedule), 'مشرفة على القسم التربوي وتنفيذ المشاريع الفردية.']
  );

  db.run(
    `INSERT INTO medical_staff (full_name, specialty, staff_category, cin, diploma, experience_years, cnss_declared, cnss_reason, contract_type, phone, schedule_json, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['ذة. وجدان اخلف', 'التربية الخاصة', 'تربوي', 'PB209145', 'إجازة في علوم التربية وتكوين المربيات', 4, 1, '', 'دائم', '0664821930', JSON.stringify(fullWeekSchedule), 'مكلفة بالمواكبة التربوية وتنمية المهارات التواصلية والحركية للأطفال.']
  );

  db.run(
    `INSERT INTO medical_staff (full_name, specialty, staff_category, cin, diploma, experience_years, cnss_declared, cnss_reason, contract_type, phone, schedule_json, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['العرابي لعظيمي', 'مدير(ة) المركز', 'إداري وتقني', 'PB104512', 'إجازة في التدبير الإداري والاجتماعي', 8, 1, '', 'دائم', '0661098745', JSON.stringify(fullWeekSchedule), 'التنسيق العام وتتبع الحضور والتقارير الدورية.']
  );

  db.run(
    `INSERT INTO medical_staff (full_name, specialty, staff_category, cin, diploma, experience_years, cnss_declared, cnss_reason, contract_type, phone, schedule_json, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['السيد لحسن أومغار', 'سائق النقل المدرسي', 'دعم وخدمات', 'PB154289', 'رخصة سياقة الصنف D', 7, 1, '', 'دائم', '0668741236', JSON.stringify(fullWeekSchedule), 'مكلف بنقل المستفيدين صباحاً ومساءً وتأمين سلامتهم.']
  );

  // 1 Seed Financial Receipt (Supplier)
  const seedAmount = 4250.5;
  db.run(
    `INSERT INTO financial_receipts (
      receipt_type, receipt_number, beneficiary_name, identifier, amount, amount_in_words,
      check_number, bank_name, purpose, months_covered, staff_role, receipt_date, city, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'supplier',
      '01/2026',
      'STE.HYTRAMINE sarl',
      'ICE: 001948273000045 / RC: 1428',
      seedAmount,
      amountToArabicWords(seedAmount),
      'CH-8452910',
      'البنك الشعبي - وكالة أكدز',
      'وقود وزيوت',
      '',
      '',
      '2026-01-18',
      'أكدز',
      'مقابل تزويد حافلة النقل المدرسي للمركز بالوقود والزيوت.',
    ]
  );

  // 1 Seed Visit Minute
  db.run(
    `INSERT INTO visit_minutes (
      minute_number, visit_date, start_time, end_time, staff_ids_json,
      observations, recommendations, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'PV-01/2026',
      '2026-01-22',
      '09:30',
      '12:15',
      JSON.stringify([1, 2]),
      'تمت معاينة حالات المستفيدين الجدد ومراجعة ملفات التتبع الفردي للترويض النفسي حركي وتقويم النطق، مع الوقوف على حاجيات التجهيزات شبه الطبية بالقاعات.',
      'تنظيم ورشات توجيهية لفائدة أولياء الأمور خلال الشهر المقبل، وتكثيف حصص النطق لفائدة الأطفال ذوي اضطراب التوحد.',
      now,
    ]
  );

  // 1 Seed Periodic Report
  const seedActivities: PeriodicActivity[] = [
    { date: '2025-10-15', title: 'حفل افتتاح الموسم الدراسي واستقبال الأسر', location: 'المركز السوسيوتربوي بأكدز', participants: 'الأطر التربوية وأولياء الأمور' },
    { date: '2025-11-20', title: 'اليوم التواصلي والتحسيسي حول الإعاقة الدامجة', location: 'دار الثقافة بأكدز', participants: 'فعاليات المجتمع المدني والأطر الطبية' },
    { date: '2025-12-18', title: 'الزيارة التفقدية للوفد الطبي وشبه الطبي', location: 'المركز السوسيوتربوي بأكدز', participants: 'الفريق الطبي والإداري' },
  ];

  db.run(
    `INSERT INTO periodic_reports (
      cycle, months_covered, report_date, summary, activities_json,
      staff_notes, medical_team_notes, beneficiaries_notes, guardians_notes, humanitarian_quote, conclusions
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'الدورة الأولى',
      'شتنبر - أكتوبر - نونبر - دجنبر 2025',
      '2026-01-05',
      'يستعرض هذا التقرير حصيلة الأنشطة التربوية والتأهيلية والخدمات شبه الطبية المقدمة للأطفال المستفيدين بالمركز خلال الدورة الأولى من الموسم الدراسي 2025/2026، بروح من الإنسانية والالتزام المشترك بين الفريق وأسر الأطفال.',
      JSON.stringify(seedActivities),
      'أبان الطاقم الإداري والتربوي والسائق عن التزام عالٍ بالمواظبة والتنسيق اليومي، مما ساهم في استقرار وتيرة الحصص وتوفير استقبال دافئ وآمن لجميع الأطفال كل صباح.',
      'أنجز الأطر الطبية وشبه الطبية (تصحيح النطق والترويض النفسي حركي) حصصاً فردية وجماعية منتظمة، مع تتبع دقيق لمؤشرات التحسن وتحيين الجذاذات الأسبوعية.',
      'سجلنا تحسناً ملموساً في تفاعل الأطفال واستقلاليتهم اليومية وثقتهم بأنفسهم داخل الورشات، مما يعكس الأثر الإيجابي للدعم المبكر والرعاية الفردية الحانية.',
      'شكّلت الأسر شريكاً أساسياً في إنجاح المسار التربوي عبر حضور الاجتماعات التواصلية والتفاعل المستمر مع توصيات الفريق داخل البيت، بما يعزز الاستقرار النفسي للطفل.',
      'وراء كل رقم في هذا التقرير حكاية طفل يتعلم خطوةً جديدة نحو الاستقلالية، وأسرة تجد في المركز سنداً وأملاً متجدداً.',
      'حققت الدورة الأولى نتائج إيجابية على مستوى انتظام الحصص وإشراك الأسر، مع توصية بتعزيز الموارد اللوجستية والنقل خلال الدورة الثانية.',
    ]
  );

  // 1 Seed Weekly Psychomotor Plan
  const seedRows: WeeklyPlanRow[] = [
    { dayKey: 'mon', dayLabel: 'الإثنين', session: 'تمارين التوازن الثابت والحركي', objectives: 'تطوير الوعي الجسدي وتحسين التوازن أثناء المشي على خطوط مستقيمة ومتعرجة.' },
    { dayKey: 'tue', dayLabel: 'الثلاثاء', session: 'أنشطة التآزر البصري الحركي', objectives: 'تعزيز دقة الحركات الدقيقة للأنامل عبر لضم الخرز واللعب التركيبية.' },
    { dayKey: 'wed', dayLabel: 'الأربعاء', session: 'الإدراك المكاني والزماني', objectives: 'تمييز الاتجاهات الأساسية (فوق/تحت، يمين/يسار) وترتيب تسلسل الأنشطة اليومية.' },
    { dayKey: 'thu', dayLabel: 'الخميس', session: 'الاسترخاء والتحكم في التنفس', objectives: 'تخفيف التوتر الحركي والانفعالي وتعزيز التركيز والهدوء داخل المجموعة.' },
    { dayKey: 'fri', dayLabel: 'الجمعة', session: 'ألعاب جماعية تفاعلية للتواصل', objectives: 'تقوية التفاعل الاجتماعي واحترام الدور والمبادرة الإيجابية مع الأقران.' },
  ];

  db.run(
    `INSERT INTO weekly_plans (
      center_name, school_year, week_number, start_date, end_date, specialty, specialist_name, rows_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'المركز السوسيوتربوي للأطفال ذوي الإعاقة بأكدز',
      '2025/2026',
      '12',
      '2026-01-19',
      '2026-01-23',
      'الترويض النفسي حركي',
      'ذة. نادية بوعلام',
      JSON.stringify(seedRows),
    ]
  );

  // 1 Seed Skill Assessment (Attachment 2 — جمعية أكدز - زاكورة / إلياس كريم)
  const seedEntries: Record<string, SkillEntry> = {
    lang_1: { status: 'pass', attempts: '4/5', notes: 'يستجيب للتعليمات القصيرة بشكل جيد' },
    lang_2: { status: 'pass', attempts: '5/5', notes: 'استجابة فورية' },
    lang_3: { status: 'pass', attempts: '3/5', notes: 'يحتاج لتحفيز بصري' },
    lang_4: { status: 'fail', attempts: '1/5', notes: 'محاولات متقطعة لنطق مقاطع بسيطة' },
    soc_1: { status: 'pass', attempts: '3/4', notes: 'يندمج تدريجياً مع المجموعة' },
    cog_1: { status: 'pass', attempts: '4/4', notes: 'يميز الألوان الأساسية' },
    cog_2: { status: 'pass', attempts: '3/4', notes: 'يميز الدائرة والمربع والمثلث' },
    mot_1: { status: 'pass', attempts: '5/5', notes: 'توازن حركي سليم' },
    mot_4: { status: 'fail', attempts: '2/5', notes: 'يحتاج تمارين تقوية مسكة القلم' },
    aut_1: { status: 'pass', attempts: '4/5', notes: 'بمساعدة توجيهية خفيفة' },
    beh_1: { status: 'pass', attempts: '4/5', notes: 'التزام جيد خلال الورشات الصباحية' },
  };

  db.run(
    `INSERT INTO skill_assessments (
      beneficiary_id, child_name, age, gender, diagnosis, educator_name, assessor_name,
      assessment_date, entries_json, general_notes, short_term_goals, long_term_goals
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      1,
      'يوسف أيت لحسن',
      9,
      'ذكر',
      'اضطراب طيف التوحد (TSA)',
      'ذة. فاطمة الزهراء التازي',
      'إلياس كريم',
      '2026-01-20',
      JSON.stringify(seedEntries),
      'يُظهر الطفل تجاوباً ملموساً مع الوسائل البصرية والأنشطة المنظمة داخل القسم.',
      'تعزيز إنتاج الكلمات الوظيفية اليومية وتحسين مسكة القلم خلال شهرين.',
      'تطوير التواصل التلقائي والاندماج الكلي في أنشطة الدمج المدرسي.',
    ]
  );

  // 1 Seed Individual Project (Model 12)
  db.run(
    `INSERT INTO individual_projects (
      beneficiary_id, school_year, disability_description, space_of_schooling,
      obj_education, obj_social, obj_communication, obj_motor, obj_vocational,
      inclusion_hours_per_week, cert_exam_candidate, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      1,
      '2025/2026',
      'اضطراب طيف التوحد (درجة متوسطة) مع قدرات بصرية جيدة وصعوبات محددة في التعبير اللفظي التلقائي.',
      'specialized',
      'التعرف على الحروف والأرقام الأساسية وتتبع أنشطة التلوين والفرز البصري.',
      'الاندماج في اللعب الجماعي واحترام قواعد القسم والتفاعل مع الأقران.',
      'استعمال البطاقات المصورة (PECS) وكلمات وظيفية بسيطة للتعبير عن الحاجيات.',
      'تطوير التآزر البصري الحركي وتقوية المهارات الدقيقة لليد ومسكة القلم.',
      'تهيئة أولية لأنشطة الأشغال اليدوية والترتيب المنظم.',
      '6 ساعات',
      'لا',
      now,
    ]
  );

  // 1 Seed Meeting Schedule (Model 18)
  db.run(
    `INSERT INTO meeting_schedules (mode, year_label, multidisciplinary_json, families_json) VALUES (?, ?, ?, ?)`,
    [
      'school',
      '2025/2026',
      JSON.stringify({ شتنبر: true, نونبر: true, يناير: true, مارس: true, ماي: true, يوليوز: true }),
      JSON.stringify({ أكتوبر: true, دجنبر: true, فبراير: true, أبريل: true, يونيو: true }),
    ]
  );

  // Seed Attendance Records for today & past 3 days so Dashboard & Matrix feel alive
  const todayObj = new Date();
  const formatDayOffset = (daysAgo: number) => {
    const d = new Date(todayObj);
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().slice(0, 10);
  };

  for (let offset = 0; offset <= 3; offset++) {
    const dayStr = formatDayOffset(offset);
    for (let bId = 1; bId <= 5; bId++) {
      const status: AttendanceStatus =
        offset === 0 && bId === 5 ? 'excused' : offset === 1 && bId === 3 ? 'absent' : offset === 2 && bId === 2 ? 'late' : 'present';
      const reason =
        status === 'excused' ? 'موعد طبي مسبق بإشعار ولي الأمر' : status === 'late' ? 'تأخر بسيط لحافلة النقل' : status === 'absent' ? 'وعكة صحية عابرة' : '';
      db.run(
        `INSERT OR IGNORE INTO attendance_records (person_type, person_id, date, period, status, arrival_time, departure_time, reason, notes, recorded_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ['beneficiary', bId, dayStr, 'morning', status, status === 'present' ? '08:45' : status === 'late' ? '09:20' : '', status === 'present' || status === 'late' ? '12:00' : '', reason, '', 'العرابي لعظيمي', now]
      );
    }
    for (let sId = 1; sId <= 6; sId++) {
      const status: AttendanceStatus = offset === 1 && sId === 2 ? 'late' : 'present';
      db.run(
        `INSERT OR IGNORE INTO attendance_records (person_type, person_id, date, period, status, arrival_time, departure_time, reason, notes, recorded_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ['staff', sId, dayStr, 'morning', status, status === 'late' ? '09:10' : '08:30', '12:30', status === 'late' ? 'ازدحام في الطريق' : '', '', 'العرابي لعظيمي', now]
      );
    }
  }

  // Seed Follow-up Logs (humanized daily/weekly notes involving guardians & team)
  db.run(
    `INSERT INTO follow_up_logs (person_type, person_id, log_date, period_type, behavior_mood, progress_note, guardian_feedback, guardian_contacted, recorded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'beneficiary',
      1,
      formatDayOffset(0),
      'daily',
      'هادئ ومتجاوب بابتسامة',
      'شارك بحماس في ورشة التآزر البصري الحركي واستعمل ثلاث بطاقات تواصلية جديدة بطلب المساعدة.',
      'تم التواصل هاتفياً مع الأب الحسن أيت لحسن وأشاد بتحسن هدوء يوسف في البيت.',
      1,
      'ذة. فاطمة الزهراء التازي',
      now,
    ]
  );

  db.run(
    `INSERT INTO follow_up_logs (person_type, person_id, log_date, period_type, behavior_mood, progress_note, guardian_feedback, guardian_contacted, recorded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'staff',
      1,
      formatDayOffset(0),
      'weekly',
      'التزام ممتاز وروح تعاون عالية',
      'أنجز جميع حصص تصحيح النطق المبرمجة لهذا الأسبوع وساهم في توجيه أسرتين حول تمارين التنفس المنزلية.',
      '',
      0,
      'العرابي لعظيمي',
      now,
    ]
  );
  seedLiteraryReportIfEmpty(db);
}

function ensureDefaultEducatorWijdane(db: Database): boolean {
  const existing = db.exec("SELECT COUNT(*) FROM medical_staff WHERE full_name LIKE '%وجدان%'");
  const count = existing.length > 0 ? Number(existing[0].values[0][0]) : 0;
  if (count > 0) return false;
  const fullWeekSchedule: Record<WorkDayKey, DaySchedule> = {
    mon: { morning: true, evening: true },
    tue: { morning: true, evening: true },
    wed: { morning: true, evening: true },
    thu: { morning: true, evening: true },
    fri: { morning: true, evening: true },
    sat: { morning: true, evening: false },
  };
  db.run(
    `INSERT INTO medical_staff (full_name, specialty, staff_category, cin, diploma, experience_years, cnss_declared, cnss_reason, contract_type, phone, schedule_json, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'ذة. وجدان اخلف',
      'التربية الخاصة',
      'تربوي',
      'PB209145',
      'إجازة في علوم التربية وتكوين المربيات',
      4,
      1,
      '',
      'دائم',
      '0664821930',
      JSON.stringify(fullWeekSchedule),
      'مكلفة بالمواكبة التربوية وتنمية المهارات التواصلية والحركية للأطفال.',
    ]
  );
  return true;
}

function seedLiteraryReportIfEmpty(db: Database): void {
  const res = db.exec('SELECT COUNT(*) FROM literary_reports');
  const count = res.length > 0 ? Number(res[0].values[0][0]) : 0;
  if (count > 0) return;
  const now = new Date().toISOString().slice(0, 10);
  const benCountRes = db.exec('SELECT COUNT(*) FROM beneficiaries');
  const femCountRes = db.exec("SELECT COUNT(*) FROM beneficiaries WHERE gender = 'أنثى'");
  const stCountRes = db.exec('SELECT COUNT(*) FROM medical_staff');
  const edRes = db.exec("SELECT id, full_name, specialty FROM medical_staff WHERE staff_category = 'تربوي' ORDER BY id ASC");
  const benCount = benCountRes.length > 0 ? Number(benCountRes[0].values[0][0]) : 5;
  const femCount = femCountRes.length > 0 ? Number(femCountRes[0].values[0][0]) : 2;
  const stCount = stCountRes.length > 0 ? Number(stCountRes[0].values[0][0]) : 6;
  const educatorBoxes: LiteraryEducatorBox[] =
    edRes.length > 0
      ? edRes[0].values.map((row) => ({
          staffId: Number(row[0]),
          educatorName: String(row[1] || ''),
          specialty: String(row[2] || 'التربية الخاصة'),
          content: `• تنزيل الأنشطة التربوية اليومية والمشاريع الفردية الخاصة بالأطفال بإشراف ${String(row[1] || '')}، مع تتبع المهارات التواصلية والحركية والاستقلالية والتنسيق المستمر مع الأسر.`,
        }))
      : [];

  db.run(
    `INSERT INTO literary_reports (
      report_number, cycle, period_label, school_year, report_date, prepared_place,
      title, creation_mode, intro_context, objectives, educational_activities, medical_rehab_activities,
      parallel_social_activities, partnerships_governance, constraints_challenges,
      recommendations_prospects, director_notes, educator_boxes_json, rich_body_html,
      stats_beneficiaries, stats_females, stats_staff,
      stats_attendance_rate, secretary_name, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'LA-2025/01',
      'فصلي',
      'الفصل الأول من الموسم الدراسي 2025/2026',
      '2025/2026',
      now,
      'أكدز',
      'التقرير الأدبي الدوري — حصيلة الأنشطة التربوية والتأهيلية والاجتماعية',
      'boxes',
      'في إطار تنزيل البرنامج السنوي لجمعية أكدز لذوي الاحتياجات الخاصة بأكدز، وتفعيلاً لاتفاقية الشراكة والتعاون مع التعاون الوطني وشركاء المؤسسة، يوثق هذا التقرير الأدبي الدوري مختلف التدخلات التربوية والتأهيلية والشبه طبية والاجتماعية المنجزة خلال الفترة المشمولة، بروح إنسانية تضع كرامة الطفل والأسرة في صلب الأولويات.',
      '• ضمان استمرارية وجودة خدمات التربية الخاصة والتأهيل الشبه طبي لجميع المستفيدين المسجلين.\n• تعزيز التواصل الإيجابي والمواكبة النفسية والاجتماعية لفائدة أسر الأطفال وأولياء أمورهم.\n• تتبع المواظبة اليومية والأسبوعية والشهرية للمستفيدين والأطر لضمان الانضباط والنجاعة التربوية.\n• توسيع قنوات الشراكة والانفتاح على المحيط التربوي والصحي والمدني بأكدز وإقليم زاكورة.',
      '• إنجاز وتحيين المشاريع التربوية الفردية للأطفال مع ملاءمتها لقدرات وخصوصيات كل مستفيد.\n• تنظيم حصص يومية في التربية الخاصة، تنمية التواصل، المهارات المعرفية والاستقلالية الذاتية.\n• تعبئة الجذاذات الأسبوعية وتتبع تقييم المهارات وفق الشبكات المعتمدة.\n• مواكبة الأطفال المعنيين بمسارات الإدماج المدرسي بالتنسيق مع المؤسسات التعليمية العمومية.',
      '• تقديم حصص منتظمة في تصحيح النطق (Orthophonie)، الترويض الطبي (Kinésithérapie)، الترويض النفسي حركي (Psychomotricité)، والعلاج الوظيفي (Ergothérapie).\n• تأمين جلسات الدعم والمواكبة النفسية الفردية للأطفال والإرشاد الأسري للوالدين.\n• عقد لقاءات تنسيقية دورية بين الأطر الطبية وشبه الطبية والمربيات لتكييف خطط التدخل.',
      '• تنظيم ورشات فنية وترفيهية وأنشطة دامجة بمناسبات الأيام الوطنية والدولية للأشخاص في وضعية إعاقة.\n• تأمين خدمة النقل المدرسي اليومي لفائدة الأطفال المستفيدين ومرافقتهم بأمان.\n• إجراء زيارات تواصلية ومقابلات فردية مع أولياء الأمور لرصد حاجيات الأسر وتذليل الصعوبات.',
      '• عقد اجتماعات منتظمة للفريق المتعدد التخصصات وللمكتب المسير وفق البرمجة الزمنية السنوية.\n• تحيين سجلات الحضور والغياب والمواظبة، وضبط اللوائح الاسمية وملفات الأطر والموظفين (CNSS).\n• تعزيز الشفافية الإدارية والمالية عبر توثيق المحاضر، الإشهادات، والتقارير الدورية والتواصل مع لجن الزيارة.',
      '• الحاجة المستمرة لتعزيز التجهيزات البيداغوجية وشبه الطبية وموارد العلاج الوظيفي والنطقي.\n• ارتفاع كلفة صيانة حافلة النقل المدرسي والمحروقات لتغطية الدواوير البعيدة بالمنطقة.\n• ضرورة تكثيف التكوين المستمر لفائدة المربيات والأطر في أحدث مقاربات التدخل المبكر والتوحد.',
      '• مواصلة توسيع قاعدة المستفيدين وتقوية برامج الدعم النفسي والإرشاد الأسري المنزلي.\n• الترافع لدى الشركاء والمؤسسات المنتخبة لدعم النقل المدرسي واقتناء تجهيزات تأهيلية حديثة.\n• إطلاق دورات تكوينية فصلية لفائدة الفريق التربوي والشبه طبي وأولياء الأمور خلال الفصل القادم.\n• تثمين التزام الأطر الطبية وشبه الطبية والمربيات والعاملات والإدارة تقديراً لعطائهم الإنساني المتواصل.',
      'تم السهر على التنسيق اليومي بين الأطر التربوية والطبية وشبه الطبية وضبط سجلات الحضور والمواظبة وتيسير استقبال الأسر ولجن الزيارة، مع حرص إدارة المركز على جودة الخدمات المقدمة لكل طفل.',
      JSON.stringify(educatorBoxes),
      '',
      benCount,
      femCount,
      stCount,
      '91.7',
      'الكاتب(ة) العام(ة) للجمعية',
      now,
    ]
  );
}

/* ==================== Initialization ==================== */
export async function getDb(): Promise<Database> {
  if (dbInstance) return dbInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const SQL = await initSqlJs({
      locateFile: () => './sql-wasm-browser.wasm',
    });

    const saved = await loadBinaryFromIDB();
    if (saved && saved.byteLength > 0) {
      try {
        const db = new SQL.Database(saved);
        createSchema(db);
        let dirty = false;
        const countRes = db.exec('SELECT COUNT(*) FROM association_settings');
        const hasSettings = countRes.length > 0 && Number(countRes[0].values[0][0]) > 0;
        if (!hasSettings) {
          seedDatabase(db);
          dirty = true;
        } else {
          // Auto-upgrade legacy default emblem to the new default logo while preserving custom uploaded logos
          const logoRes = db.exec('SELECT logo_url FROM association_settings WHERE id = 1');
          const currentLogo = logoRes.length > 0 ? String(logoRes[0].values[0][0] || '') : '';
          if (
            !currentLogo ||
            currentLogo.includes(LEGACY_LOGO_SNIPPET) ||
            currentLogo === '/assets/aistudio/Gemini_Generated_Image_dcjicqdcjicqdcji_70787321.jpeg'
          ) {
            db.run('UPDATE association_settings SET logo_url = ? WHERE id = 1', [DEFAULT_LOGO_PATH]);
            dirty = true;
          }
          if (ensureDefaultEducatorWijdane(db)) {
            dirty = true;
          }
          const lrBefore = db.exec('SELECT COUNT(*) FROM literary_reports');
          seedLiteraryReportIfEmpty(db);
          const lrAfter = db.exec('SELECT COUNT(*) FROM literary_reports');
          if (Number(lrBefore[0]?.values[0]?.[0] || 0) !== Number(lrAfter[0]?.values[0]?.[0] || 0)) {
            dirty = true;
          }
        }
        if (dirty) {
          await saveBinaryToIDB(db.export());
        }
        dbInstance = db;
        return db;
      } catch {
        // Rebuild clean DB if corrupted
      }
    }

    const db = new SQL.Database();
    createSchema(db);
    seedDatabase(db);
    dbInstance = db;
    await persistDb();
    return db;
  })();

  return initPromise;
}

/* ==================== Row Mapping Helpers ==================== */
function queryRows(sql: string, params: SqlValue[] = []): Record<string, SqlValue>[] {
  if (!dbInstance) throw new Error('قاعدة البيانات غير مهيأة');
  const stmt = dbInstance.prepare(sql);
  stmt.bind(params);
  const rows: Record<string, SqlValue>[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as Record<string, SqlValue>);
  }
  stmt.free();
  return rows;
}

function safeJsonParse<T>(value: unknown, fallback: T): T {
  try {
    return JSON.parse(String(value)) as T;
  } catch {
    return fallback;
  }
}

const DEFAULT_SERVICES: Record<ServiceKey, boolean> = {
  specialEducation: false,
  ortho: false,
  kine: false,
  psychomot: false,
  ergo: false,
  psychologicalSupport: false,
  vocationalTraining: false,
  transport: false,
};

const DEFAULT_SCHEDULE: Record<WorkDayKey, DaySchedule> = {
  mon: { morning: false, evening: false },
  tue: { morning: false, evening: false },
  wed: { morning: false, evening: false },
  thu: { morning: false, evening: false },
  fri: { morning: false, evening: false },
  sat: { morning: false, evening: false },
};

/* ==================== Settings ==================== */
export function fetchSettings(): AssociationSettings {
  const rows = queryRows('SELECT * FROM association_settings WHERE id = 1');
  if (rows.length === 0) {
    return {
      id: 1,
      associationNameAr: 'جمعية أكدز لذوي الاحتياجات الخاصة بأكدز',
      associationNameFr: 'Association Agdz pour les Personnes à Besoins Spécifiques',
      centerNameAr: 'المركز السوسيوتربوي للأطفال ذوي الإعاقة بأكدز',
      centerNameFr: 'Centre Socio-Éducatif pour Enfants en Situation de Handicap - Agdz',
      city: 'أكدز',
      region: 'درعة - تافيلالت',
      province: 'إقليم زاكورة',
      address: 'حي النخيل، أكدز، إقليم زاكورة',
      schoolYear: '2025/2026',
      presidentName: 'لطيفة لمقريش',
      directorName: 'العرابي لعظيمي',
      psychologistName: 'إلياس كريم',
      phone: '',
      email: '',
      logoUrl: DEFAULT_LOGO_PATH,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
  }
  const r = rows[0];
  return {
    id: 1,
    associationNameAr: String(r.association_name_ar || ''),
    associationNameFr: String(r.association_name_fr || ''),
    centerNameAr: String(r.center_name_ar || ''),
    centerNameFr: String(r.center_name_fr || ''),
    city: String(r.city || ''),
    region: String(r.region || 'درعة - تافيلالت'),
    province: String(r.province || ''),
    address: String(r.address || ''),
    schoolYear: String(r.school_year || ''),
    presidentName: String(r.president_name || ''),
    directorName: String(r.director_name || ''),
    psychologistName: String(r.psychologist_name || 'إلياس كريم'),
    phone: String(r.phone || ''),
    email: String(r.email || ''),
    logoUrl: String(r.logo_url || DEFAULT_LOGO_PATH),
    archiveFolderPath: String(r.archive_folder_path || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

export async function updateSettings(data: Omit<AssociationSettings, 'id' | 'updatedAt'>): Promise<void> {
  const db = await getDb();
  const updatedAt = new Date().toISOString().slice(0, 10);
  db.run(
    `UPDATE association_settings SET
      association_name_ar = ?, association_name_fr = ?, center_name_ar = ?, center_name_fr = ?,
      city = ?, region = ?, province = ?, address = ?, school_year = ?, president_name = ?,
      director_name = ?, psychologist_name = ?, phone = ?, email = ?, logo_url = ?, archive_folder_path = ?, updated_at = ?
    WHERE id = 1`,
    [
      data.associationNameAr,
      data.associationNameFr,
      data.centerNameAr,
      data.centerNameFr,
      data.city,
      data.region,
      data.province,
      data.address,
      data.schoolYear,
      data.presidentName,
      data.directorName,
      data.psychologistName,
      data.phone,
      data.email,
      data.logoUrl,
      data.archiveFolderPath || '',
      updatedAt,
    ]
  );
  await persistDb();
}


/* ==================== Beneficiaries ==================== */
export function fetchBeneficiaries(): Beneficiary[] {
  const rows = queryRows('SELECT * FROM beneficiaries ORDER BY id ASC');
  return rows.map((r) => ({
    id: Number(r.id),
    fullName: String(r.full_name),
    gender: r.gender as Beneficiary['gender'],
    age: Number(r.age),
    birthDate: String(r.birth_date || ''),
    disabilityType: (r.disability_type as DisabilityType) || 'H',
    disabilitySeverity: r.disability_severity as Beneficiary['disabilitySeverity'],
    guardianName: String(r.guardian_name),
    guardianCin: String(r.guardian_cin),
    guardianPhone: String(r.guardian_phone || ''),
    fatherName: String(r.father_name || ''),
    motherName: String(r.mother_name || ''),
    address: String(r.address || ''),
    diagnosis: String(r.diagnosis || ''),
    services: { ...DEFAULT_SERVICES, ...safeJsonParse<Partial<Record<ServiceKey, boolean>>>(r.services_json, {}) },
    enrollmentDate: String(r.enrollment_date || ''),
    photoUrl: String(r.photo_url || ''),
    isArchived: Number(r.is_archived || 0) === 1,
    archivedAt: String(r.archived_at || ''),
    archiveReason: String(r.archive_reason || ''),
    attachments: safeJsonParse<DigitalAttachment[]>(r.attachments_json, []),
    notes: String(r.notes || ''),
  }));
}

export async function saveBeneficiary(data: Omit<Beneficiary, 'id'>, id?: number): Promise<number> {
  const db = await getDb();
  let savedId = id ?? 0;
  if (id) {
    db.run(
      `UPDATE beneficiaries SET
        full_name = ?, gender = ?, age = ?, birth_date = ?, disability_type = ?,
        disability_severity = ?, guardian_name = ?, guardian_cin = ?, guardian_phone = ?,
        father_name = ?, mother_name = ?, address = ?, diagnosis = ?,
        services_json = ?, enrollment_date = ?, photo_url = ?, is_archived = ?, archived_at = ?, archive_reason = ?, attachments_json = ?, notes = ?
      WHERE id = ?`,
      [
        data.fullName,
        data.gender,
        data.age,
        data.birthDate,
        data.disabilityType,
        data.disabilitySeverity,
        data.guardianName,
        data.guardianCin,
        data.guardianPhone,
        data.fatherName,
        data.motherName,
        data.address,
        data.diagnosis,
        JSON.stringify(data.services),
        data.enrollmentDate,
        data.photoUrl || '',
        data.isArchived ? 1 : 0,
        data.archivedAt || '',
        data.archiveReason || '',
        JSON.stringify(data.attachments || []),
        data.notes,
        id,
      ]
    );
  } else {
    db.run(
      `INSERT INTO beneficiaries (
        full_name, gender, age, birth_date, disability_type, disability_severity,
        guardian_name, guardian_cin, guardian_phone, father_name, mother_name, address, diagnosis,
        services_json, enrollment_date, photo_url, is_archived, archived_at, archive_reason, attachments_json, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.fullName,
        data.gender,
        data.age,
        data.birthDate,
        data.disabilityType,
        data.disabilitySeverity,
        data.guardianName,
        data.guardianCin,
        data.guardianPhone,
        data.fatherName,
        data.motherName,
        data.address,
        data.diagnosis,
        JSON.stringify(data.services),
        data.enrollmentDate,
        data.photoUrl || '',
        data.isArchived ? 1 : 0,
        data.archivedAt || '',
        data.archiveReason || '',
        JSON.stringify(data.attachments || []),
        data.notes,
      ]
    );
    const idRes = db.exec('SELECT last_insert_rowid()');
    if (idRes.length > 0 && idRes[0].values.length > 0) {
      savedId = Number(idRes[0].values[0][0]);
    }
  }
  await persistDb();
  return savedId;
}

export async function deleteBeneficiary(id: number): Promise<void> {
  const db = await getDb();
  db.run("DELETE FROM attendance_records WHERE person_type = 'beneficiary' AND person_id = ?", [id]);
  db.run("DELETE FROM follow_up_logs WHERE person_type = 'beneficiary' AND person_id = ?", [id]);
  db.run('DELETE FROM skill_assessments WHERE beneficiary_id = ?', [id]);
  db.run('DELETE FROM individual_projects WHERE beneficiary_id = ?', [id]);
  db.run('DELETE FROM beneficiaries WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Medical Staff & Center Personnel ==================== */
export function fetchStaff(): MedicalStaff[] {
  const rows = queryRows('SELECT * FROM medical_staff ORDER BY id ASC');
  return rows.map((r) => ({
    id: Number(r.id),
    fullName: String(r.full_name),
    specialty: String(r.specialty),
    staffCategory: (String(r.staff_category || 'طبي وشبه طبي') as StaffCategory),
    cin: String(r.cin || ''),
    diploma: String(r.diploma || ''),
    experienceYears: Number(r.experience_years || 0),
    cnssDeclared: Number(r.cnss_declared || 0) === 1,
    cnssReason: String(r.cnss_reason || ''),
    contractType: (String(r.contract_type || 'دائم') as StaffContractType),
    contractEndDate: String(r.contract_end_date || ''),
    phone: String(r.phone || ''),
    schedule: { ...DEFAULT_SCHEDULE, ...safeJsonParse<Partial<Record<WorkDayKey, DaySchedule>>>(r.schedule_json, {}) },
    isArchived: Number(r.is_archived || 0) === 1,
    archivedAt: String(r.archived_at || ''),
    archiveReason: String(r.archive_reason || ''),
    attachments: safeJsonParse<DigitalAttachment[]>(r.attachments_json, []),
    notes: String(r.notes || ''),
  }));
}

export async function saveStaff(data: Omit<MedicalStaff, 'id'>, id?: number): Promise<number> {
  const db = await getDb();
  let savedId = id ?? 0;
  if (id) {
    db.run(
      `UPDATE medical_staff SET
        full_name = ?, specialty = ?, staff_category = ?, cin = ?, diploma = ?, experience_years = ?,
        cnss_declared = ?, cnss_reason = ?, contract_type = ?, contract_end_date = ?, phone = ?, schedule_json = ?,
        is_archived = ?, archived_at = ?, archive_reason = ?, attachments_json = ?, notes = ?
      WHERE id = ?`,
      [
        data.fullName,
        data.specialty,
        data.staffCategory || 'طبي وشبه طبي',
        data.cin,
        data.diploma,
        data.experienceYears,
        data.cnssDeclared ? 1 : 0,
        data.cnssReason,
        data.contractType,
        data.contractEndDate || '',
        data.phone,
        JSON.stringify(data.schedule),
        data.isArchived ? 1 : 0,
        data.archivedAt || '',
        data.archiveReason || '',
        JSON.stringify(data.attachments || []),
        data.notes,
        id,
      ]
    );
  } else {
    db.run(
      `INSERT INTO medical_staff (
        full_name, specialty, staff_category, cin, diploma, experience_years,
        cnss_declared, cnss_reason, contract_type, contract_end_date, phone, schedule_json,
        is_archived, archived_at, archive_reason, attachments_json, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.fullName,
        data.specialty,
        data.staffCategory || 'طبي وشبه طبي',
        data.cin,
        data.diploma,
        data.experienceYears,
        data.cnssDeclared ? 1 : 0,
        data.cnssReason,
        data.contractType,
        data.contractEndDate || '',
        data.phone,
        JSON.stringify(data.schedule),
        data.isArchived ? 1 : 0,
        data.archivedAt || '',
        data.archiveReason || '',
        JSON.stringify(data.attachments || []),
        data.notes,
      ]
    );
    const idRes = db.exec('SELECT last_insert_rowid()');
    if (idRes.length > 0 && idRes[0].values.length > 0) {
      savedId = Number(idRes[0].values[0][0]);
    }
  }
  await persistDb();
  return savedId;
}

export async function deleteStaff(id: number): Promise<void> {
  const db = await getDb();
  db.run("DELETE FROM attendance_records WHERE person_type = 'staff' AND person_id = ?", [id]);
  db.run("DELETE FROM follow_up_logs WHERE person_type = 'staff' AND person_id = ?", [id]);
  db.run('DELETE FROM medical_staff WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Financial Receipts ==================== */
export function fetchReceipts(): FinancialReceipt[] {
  const rows = queryRows('SELECT * FROM financial_receipts ORDER BY receipt_date DESC, id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    receiptType: (String(r.receipt_type || 'supplier') as FinancialReceipt['receiptType']),
    receiptNumber: String(r.receipt_number),
    beneficiaryName: String(r.beneficiary_name),
    identifier: String(r.identifier),
    amount: Number(r.amount),
    amountInWords: String(r.amount_in_words),
    checkNumber: String(r.check_number),
    bankName: String(r.bank_name || ''),
    purpose: String(r.purpose),
    monthsCovered: String(r.months_covered || ''),
    staffRole: String(r.staff_role || ''),
    receiptDate: String(r.receipt_date),
    city: String(r.city),
    notes: String(r.notes || ''),
  }));
}

export async function saveReceipt(data: Omit<FinancialReceipt, 'id'>, id?: number): Promise<void> {
  const db = await getDb();
  if (id) {
    db.run(
      `UPDATE financial_receipts SET
        receipt_type = ?, receipt_number = ?, beneficiary_name = ?, identifier = ?, amount = ?,
        amount_in_words = ?, check_number = ?, bank_name = ?, purpose = ?, months_covered = ?,
        staff_role = ?, receipt_date = ?, city = ?, notes = ?
      WHERE id = ?`,
      [
        data.receiptType,
        data.receiptNumber,
        data.beneficiaryName,
        data.identifier,
        data.amount,
        data.amountInWords,
        data.checkNumber,
        data.bankName,
        data.purpose,
        data.monthsCovered,
        data.staffRole,
        data.receiptDate,
        data.city,
        data.notes,
        id,
      ]
    );
  } else {
    db.run(
      `INSERT INTO financial_receipts (
        receipt_type, receipt_number, beneficiary_name, identifier, amount,
        amount_in_words, check_number, bank_name, purpose, months_covered,
        staff_role, receipt_date, city, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.receiptType,
        data.receiptNumber,
        data.beneficiaryName,
        data.identifier,
        data.amount,
        data.amountInWords,
        data.checkNumber,
        data.bankName,
        data.purpose,
        data.monthsCovered,
        data.staffRole,
        data.receiptDate,
        data.city,
        data.notes,
      ]
    );
  }
  await persistDb();
}


export async function deleteReceipt(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM financial_receipts WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Visit Minutes ==================== */
export function fetchVisitMinutes(): VisitMinute[] {
  const rows = queryRows('SELECT * FROM visit_minutes ORDER BY visit_date DESC, id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    minuteNumber: String(r.minute_number),
    visitDate: String(r.visit_date),
    startTime: String(r.start_time),
    endTime: String(r.end_time),
    staffIds: safeJsonParse<number[]>(r.staff_ids_json, []),
    observations: String(r.observations),
    recommendations: String(r.recommendations || ''),
    createdAt: String(r.created_at || ''),
  }));
}

export async function saveVisitMinute(data: Omit<VisitMinute, 'id' | 'createdAt'>, id?: number): Promise<void> {
  const db = await getDb();
  if (id) {
    db.run(
      `UPDATE visit_minutes SET
        minute_number = ?, visit_date = ?, start_time = ?, end_time = ?,
        staff_ids_json = ?, observations = ?, recommendations = ?
      WHERE id = ?`,
      [
        data.minuteNumber,
        data.visitDate,
        data.startTime,
        data.endTime,
        JSON.stringify(data.staffIds),
        data.observations,
        data.recommendations,
        id,
      ]
    );
  } else {
    db.run(
      `INSERT INTO visit_minutes (
        minute_number, visit_date, start_time, end_time, staff_ids_json,
        observations, recommendations, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.minuteNumber,
        data.visitDate,
        data.startTime,
        data.endTime,
        JSON.stringify(data.staffIds),
        data.observations,
        data.recommendations,
        new Date().toISOString().slice(0, 10),
      ]
    );
  }
  await persistDb();
}


export async function deleteVisitMinute(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM visit_minutes WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Periodic Reports ==================== */
export function fetchPeriodicReports(): PeriodicReport[] {
  const rows = queryRows('SELECT * FROM periodic_reports ORDER BY report_date DESC, id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    cycle: String(r.cycle),
    monthsCovered: String(r.months_covered),
    reportDate: String(r.report_date),
    summary: String(r.summary || ''),
    activities: safeJsonParse<PeriodicActivity[]>(r.activities_json, []),
    staffNotes: String(r.staff_notes || ''),
    medicalTeamNotes: String(r.medical_team_notes || ''),
    beneficiariesNotes: String(r.beneficiaries_notes || ''),
    guardiansNotes: String(r.guardians_notes || ''),
    humanitarianQuote: String(r.humanitarian_quote || ''),
    conclusions: String(r.conclusions || ''),
  }));
}

export async function savePeriodicReport(data: Omit<PeriodicReport, 'id'>, id?: number): Promise<void> {
  const db = await getDb();
  if (id) {
    db.run(
      `UPDATE periodic_reports SET
        cycle = ?, months_covered = ?, report_date = ?, summary = ?, activities_json = ?,
        staff_notes = ?, medical_team_notes = ?, beneficiaries_notes = ?, guardians_notes = ?,
        humanitarian_quote = ?, conclusions = ?
      WHERE id = ?`,
      [
        data.cycle,
        data.monthsCovered,
        data.reportDate,
        data.summary,
        JSON.stringify(data.activities),
        data.staffNotes || '',
        data.medicalTeamNotes || '',
        data.beneficiariesNotes || '',
        data.guardiansNotes || '',
        data.humanitarianQuote || '',
        data.conclusions,
        id,
      ]
    );
  } else {
    db.run(
      `INSERT INTO periodic_reports (
        cycle, months_covered, report_date, summary, activities_json,
        staff_notes, medical_team_notes, beneficiaries_notes, guardians_notes,
        humanitarian_quote, conclusions
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.cycle,
        data.monthsCovered,
        data.reportDate,
        data.summary,
        JSON.stringify(data.activities),
        data.staffNotes || '',
        data.medicalTeamNotes || '',
        data.beneficiariesNotes || '',
        data.guardiansNotes || '',
        data.humanitarianQuote || '',
        data.conclusions,
      ]
    );
  }
  await persistDb();
}


export async function deletePeriodicReport(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM periodic_reports WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Weekly Psychomotor Plans ==================== */
export function fetchWeeklyPlans(): WeeklyPlan[] {
  const rows = queryRows('SELECT * FROM weekly_plans ORDER BY id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    centerName: String(r.center_name),
    schoolYear: String(r.school_year),
    weekNumber: String(r.week_number),
    startDate: String(r.start_date || ''),
    endDate: String(r.end_date || ''),
    specialty: String(r.specialty),
    specialistName: String(r.specialist_name || ''),
    rows: safeJsonParse<WeeklyPlanRow[]>(r.rows_json, []),
  }));
}

export async function saveWeeklyPlan(data: Omit<WeeklyPlan, 'id'>, id?: number): Promise<void> {
  const db = await getDb();
  if (id) {
    db.run(
      `UPDATE weekly_plans SET
        center_name = ?, school_year = ?, week_number = ?, start_date = ?, end_date = ?,
        specialty = ?, specialist_name = ?, rows_json = ?
      WHERE id = ?`,
      [
        data.centerName,
        data.schoolYear,
        data.weekNumber,
        data.startDate,
        data.endDate,
        data.specialty,
        data.specialistName,
        JSON.stringify(data.rows),
        id,
      ]
    );
  } else {
    db.run(
      `INSERT INTO weekly_plans (
        center_name, school_year, week_number, start_date, end_date, specialty, specialist_name, rows_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.centerName,
        data.schoolYear,
        data.weekNumber,
        data.startDate,
        data.endDate,
        data.specialty,
        data.specialistName,
        JSON.stringify(data.rows),
      ]
    );
  }
  await persistDb();
}


export async function deleteWeeklyPlan(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM weekly_plans WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Skill Assessments (Attachment 2) ==================== */
export function fetchSkillAssessments(): SkillAssessment[] {
  const rows = queryRows('SELECT * FROM skill_assessments ORDER BY assessment_date DESC, id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    beneficiaryId: Number(r.beneficiary_id || 0),
    childName: String(r.child_name),
    age: Number(r.age),
    gender: r.gender as SkillAssessment['gender'],
    diagnosis: String(r.diagnosis || ''),
    educatorName: String(r.educator_name || ''),
    assessorName: String(r.assessor_name || 'إلياس كريم'),
    assessmentDate: String(r.assessment_date),
    assessmentStage: (String(r.assessment_stage || 'أولي') as AssessmentStage),
    entries: safeJsonParse<Record<string, SkillEntry>>(r.entries_json, {}),
    generalNotes: String(r.general_notes || ''),
    shortTermGoals: String(r.short_term_goals || ''),
    longTermGoals: String(r.long_term_goals || ''),
  }));
}

export async function saveSkillAssessment(data: Omit<SkillAssessment, 'id'>, id?: number): Promise<void> {
  const db = await getDb();
  if (id) {
    db.run(
      `UPDATE skill_assessments SET
        beneficiary_id = ?, child_name = ?, age = ?, gender = ?, diagnosis = ?,
        educator_name = ?, assessor_name = ?, assessment_date = ?, assessment_stage = ?, entries_json = ?,
        general_notes = ?, short_term_goals = ?, long_term_goals = ?
      WHERE id = ?`,
      [
        data.beneficiaryId,
        data.childName,
        data.age,
        data.gender,
        data.diagnosis,
        data.educatorName,
        data.assessorName,
        data.assessmentDate,
        data.assessmentStage || 'أولي',
        JSON.stringify(data.entries),
        data.generalNotes,
        data.shortTermGoals,
        data.longTermGoals,
        id,
      ]
    );
  } else {
    db.run(
      `INSERT INTO skill_assessments (
        beneficiary_id, child_name, age, gender, diagnosis, educator_name, assessor_name,
        assessment_date, assessment_stage, entries_json, general_notes, short_term_goals, long_term_goals
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.beneficiaryId,
        data.childName,
        data.age,
        data.gender,
        data.diagnosis,
        data.educatorName,
        data.assessorName,
        data.assessmentDate,
        data.assessmentStage || 'أولي',
        JSON.stringify(data.entries),
        data.generalNotes,
        data.shortTermGoals,
        data.longTermGoals,
      ]
    );
  }
  await persistDb();
}


export async function deleteSkillAssessment(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM skill_assessments WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Individual Projects (Model 12) ==================== */
export function fetchIndividualProjects(): IndividualProject[] {
  const rows = queryRows('SELECT * FROM individual_projects ORDER BY updated_at DESC, id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    beneficiaryId: Number(r.beneficiary_id),
    schoolYear: String(r.school_year),
    disabilityDescription: String(r.disability_description || ''),
    spaceOfSchooling: (String(r.space_of_schooling || 'specialized') as IndividualProject['spaceOfSchooling']),
    objEducation: String(r.obj_education || ''),
    objSocial: String(r.obj_social || ''),
    objCommunication: String(r.obj_communication || ''),
    objMotor: String(r.obj_motor || ''),
    objVocational: String(r.obj_vocational || ''),
    inclusionHoursPerWeek: String(r.inclusion_hours_per_week || ''),
    certExamCandidate: String(r.cert_exam_candidate || 'لا'),
    updatedAt: String(r.updated_at || ''),
  }));
}

export async function saveIndividualProject(data: Omit<IndividualProject, 'id' | 'updatedAt'>, id?: number): Promise<void> {
  const db = await getDb();
  const updatedAt = new Date().toISOString().slice(0, 10);
  if (id) {
    db.run(
      `UPDATE individual_projects SET
        beneficiary_id = ?, school_year = ?, disability_description = ?, space_of_schooling = ?,
        obj_education = ?, obj_social = ?, obj_communication = ?, obj_motor = ?, obj_vocational = ?,
        inclusion_hours_per_week = ?, cert_exam_candidate = ?, updated_at = ?
      WHERE id = ?`,
      [
        data.beneficiaryId,
        data.schoolYear,
        data.disabilityDescription,
        data.spaceOfSchooling,
        data.objEducation,
        data.objSocial,
        data.objCommunication,
        data.objMotor,
        data.objVocational,
        data.inclusionHoursPerWeek,
        data.certExamCandidate,
        updatedAt,
        id,
      ]
    );
  } else {
    db.run(
      `INSERT INTO individual_projects (
        beneficiary_id, school_year, disability_description, space_of_schooling,
        obj_education, obj_social, obj_communication, obj_motor, obj_vocational,
        inclusion_hours_per_week, cert_exam_candidate, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.beneficiaryId,
        data.schoolYear,
        data.disabilityDescription,
        data.spaceOfSchooling,
        data.objEducation,
        data.objSocial,
        data.objCommunication,
        data.objMotor,
        data.objVocational,
        data.inclusionHoursPerWeek,
        data.certExamCandidate,
        updatedAt,
      ]
    );
  }
  await persistDb();
}


export async function deleteIndividualProject(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM individual_projects WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Meeting Schedules (Model 18) ==================== */
export function fetchMeetingSchedule(): MeetingSchedule {
  const rows = queryRows('SELECT * FROM meeting_schedules ORDER BY id ASC LIMIT 1');
  if (rows.length === 0) {
    return {
      id: 1,
      mode: 'school',
      yearLabel: '2025/2026',
      multidisciplinary: {},
      families: {},
    };
  }
  const r = rows[0];
  return {
    id: Number(r.id),
    mode: (String(r.mode || 'school') as MeetingSchedule['mode']),
    yearLabel: String(r.year_label || '2025/2026'),
    multidisciplinary: safeJsonParse<Record<string, boolean>>(r.multidisciplinary_json, {}),
    families: safeJsonParse<Record<string, boolean>>(r.families_json, {}),
  };
}

export async function saveMeetingSchedule(data: Omit<MeetingSchedule, 'id'>): Promise<void> {
  const db = await getDb();
  const rows = queryRows('SELECT id FROM meeting_schedules LIMIT 1');
  if (rows.length > 0) {
    db.run(
      `UPDATE meeting_schedules SET mode = ?, year_label = ?, multidisciplinary_json = ?, families_json = ? WHERE id = ?`,
      [data.mode, data.yearLabel, JSON.stringify(data.multidisciplinary), JSON.stringify(data.families), Number(rows[0].id)]
    );
  } else {
    db.run(
      `INSERT INTO meeting_schedules (mode, year_label, multidisciplinary_json, families_json) VALUES (?, ?, ?, ?)`,
      [data.mode, data.yearLabel, JSON.stringify(data.multidisciplinary), JSON.stringify(data.families)]
    );
  }
  await persistDb();
}


/* ==================== Attendance Records ==================== */
export function fetchAttendanceRecords(): AttendanceRecord[] {
  const rows = queryRows('SELECT * FROM attendance_records ORDER BY date DESC, period ASC, id ASC');
  return rows.map((r) => ({
    id: Number(r.id),
    personType: String(r.person_type) as AttendancePersonType,
    personId: Number(r.person_id),
    date: String(r.date),
    period: String(r.period) as AttendancePeriod,
    status: String(r.status) as AttendanceStatus,
    arrivalTime: String(r.arrival_time || ''),
    departureTime: String(r.departure_time || ''),
    reason: String(r.reason || ''),
    notes: String(r.notes || ''),
    recordedBy: String(r.recorded_by || ''),
    updatedAt: String(r.updated_at || ''),
  }));
}

export async function upsertAttendanceRecord(
  data: Omit<AttendanceRecord, 'id' | 'updatedAt'>
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  db.run(
    `INSERT INTO attendance_records (
      person_type, person_id, date, period, status, arrival_time, departure_time, reason, notes, recorded_by, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(person_type, person_id, date, period) DO UPDATE SET
      status = excluded.status,
      arrival_time = excluded.arrival_time,
      departure_time = excluded.departure_time,
      reason = excluded.reason,
      notes = excluded.notes,
      recorded_by = excluded.recorded_by,
      updated_at = excluded.updated_at`,
    [
      data.personType,
      data.personId,
      data.date,
      data.period,
      data.status,
      data.arrivalTime || '',
      data.departureTime || '',
      data.reason || '',
      data.notes || '',
      data.recordedBy || '',
      now,
    ]
  );
  await persistDb();
}


export async function bulkMarkAttendance(
  entries: Array<Omit<AttendanceRecord, 'id' | 'updatedAt'>>
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  for (const data of entries) {
    db.run(
      `INSERT INTO attendance_records (
        person_type, person_id, date, period, status, arrival_time, departure_time, reason, notes, recorded_by, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(person_type, person_id, date, period) DO UPDATE SET
        status = excluded.status,
        arrival_time = excluded.arrival_time,
        departure_time = excluded.departure_time,
        reason = excluded.reason,
        notes = excluded.notes,
        recorded_by = excluded.recorded_by,
        updated_at = excluded.updated_at`,
      [
        data.personType,
        data.personId,
        data.date,
        data.period,
        data.status,
        data.arrivalTime || '',
        data.departureTime || '',
        data.reason || '',
        data.notes || '',
        data.recordedBy || '',
        now,
      ]
    );
  }
  await persistDb();
}


export async function deleteAttendanceRecord(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM attendance_records WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Follow-up Logs ==================== */
export function fetchFollowUpLogs(): FollowUpLog[] {
  const rows = queryRows('SELECT * FROM follow_up_logs ORDER BY log_date DESC, id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    personType: String(r.person_type) as AttendancePersonType,
    personId: Number(r.person_id),
    logDate: String(r.log_date),
    periodType: (String(r.period_type || 'daily') as FollowUpLog['periodType']),
    behaviorMood: String(r.behavior_mood || ''),
    progressNote: String(r.progress_note || ''),
    guardianFeedback: String(r.guardian_feedback || ''),
    guardianContacted: Number(r.guardian_contacted || 0) === 1,
    recordedBy: String(r.recorded_by || ''),
    createdAt: String(r.created_at || ''),
  }));
}

export async function saveFollowUpLog(
  data: Omit<FollowUpLog, 'id' | 'createdAt'>,
  id?: number
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString().slice(0, 10);
  if (id) {
    db.run(
      `UPDATE follow_up_logs SET
        person_type = ?, person_id = ?, log_date = ?, period_type = ?,
        behavior_mood = ?, progress_note = ?, guardian_feedback = ?, guardian_contacted = ?, recorded_by = ?
      WHERE id = ?`,
      [
        data.personType,
        data.personId,
        data.logDate,
        data.periodType,
        data.behaviorMood,
        data.progressNote,
        data.guardianFeedback,
        data.guardianContacted ? 1 : 0,
        data.recordedBy,
        id,
      ]
    );
  } else {
    db.run(
      `INSERT INTO follow_up_logs (
        person_type, person_id, log_date, period_type,
        behavior_mood, progress_note, guardian_feedback, guardian_contacted, recorded_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.personType,
        data.personId,
        data.logDate,
        data.periodType,
        data.behaviorMood,
        data.progressNote,
        data.guardianFeedback,
        data.guardianContacted ? 1 : 0,
        data.recordedBy,
        now,
      ]
    );
  }
  await persistDb();
}


export async function deleteFollowUpLog(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM follow_up_logs WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Backup / Restore / Reset ==================== */
/* ==================== Literary Reports ==================== */
export function fetchLiteraryReports(): LiteraryReport[] {
  const rows = queryRows('SELECT * FROM literary_reports ORDER BY report_date DESC, id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    reportNumber: String(r.report_number || ''),
    cycle: String(r.cycle || 'فصلي'),
    periodLabel: String(r.period_label || ''),
    schoolYear: String(r.school_year || ''),
    reportDate: String(r.report_date || ''),
    preparedPlace: String(r.prepared_place || ''),
    title: String(r.title || ''),
    creationMode: (String(r.creation_mode || 'boxes') === 'smart_editor' ? 'smart_editor' : 'boxes'),
    introContext: String(r.intro_context || ''),
    objectives: String(r.objectives || ''),
    educationalActivities: String(r.educational_activities || ''),
    medicalRehabActivities: String(r.medical_rehab_activities || ''),
    parallelSocialActivities: String(r.parallel_social_activities || ''),
    partnershipsGovernance: String(r.partnerships_governance || ''),
    constraintsChallenges: String(r.constraints_challenges || ''),
    recommendationsProspects: String(r.recommendations_prospects || ''),
    directorNotes: String(r.director_notes || ''),
    educatorBoxes: safeJsonParse<LiteraryEducatorBox[]>(r.educator_boxes_json, []),
    richBodyHtml: String(r.rich_body_html || ''),
    photos: safeJsonParse<LiteraryReportPhoto[]>(r.photos_json, []),
    statsBeneficiaries: Number(r.stats_beneficiaries || 0),
    statsFemales: Number(r.stats_females || 0),
    statsStaff: Number(r.stats_staff || 0),
    statsAttendanceRate: String(r.stats_attendance_rate || '—'),
    secretaryName: String(r.secretary_name || ''),
    createdAt: String(r.created_at || ''),
  }));
}

export async function saveLiteraryReport(
  data: Omit<LiteraryReport, 'id' | 'createdAt'>,
  id?: number
): Promise<number> {
  const db = await getDb();
  let savedId = id ?? 0;
  if (id) {
    db.run(
      `UPDATE literary_reports SET
        report_number = ?, cycle = ?, period_label = ?, school_year = ?, report_date = ?,
        prepared_place = ?, title = ?, creation_mode = ?, intro_context = ?, objectives = ?,
        educational_activities = ?, medical_rehab_activities = ?, parallel_social_activities = ?,
        partnerships_governance = ?, constraints_challenges = ?, recommendations_prospects = ?,
        director_notes = ?, educator_boxes_json = ?, rich_body_html = ?, photos_json = ?,
        stats_beneficiaries = ?, stats_females = ?, stats_staff = ?, stats_attendance_rate = ?,
        secretary_name = ?
      WHERE id = ?`,
      [
        data.reportNumber,
        data.cycle,
        data.periodLabel,
        data.schoolYear,
        data.reportDate,
        data.preparedPlace,
        data.title,
        data.creationMode || 'boxes',
        data.introContext,
        data.objectives,
        data.educationalActivities,
        data.medicalRehabActivities,
        data.parallelSocialActivities,
        data.partnershipsGovernance,
        data.constraintsChallenges,
        data.recommendationsProspects,
        data.directorNotes || '',
        JSON.stringify(data.educatorBoxes || []),
        data.richBodyHtml || '',
        JSON.stringify(data.photos || []),
        data.statsBeneficiaries,
        data.statsFemales,
        data.statsStaff,
        data.statsAttendanceRate,
        data.secretaryName,
        id,
      ]
    );
  } else {
    const createdAt = new Date().toISOString().slice(0, 10);
    db.run(
      `INSERT INTO literary_reports (
        report_number, cycle, period_label, school_year, report_date, prepared_place,
        title, creation_mode, intro_context, objectives, educational_activities, medical_rehab_activities,
        parallel_social_activities, partnerships_governance, constraints_challenges,
        recommendations_prospects, director_notes, educator_boxes_json, rich_body_html, photos_json,
        stats_beneficiaries, stats_females, stats_staff,
        stats_attendance_rate, secretary_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.reportNumber,
        data.cycle,
        data.periodLabel,
        data.schoolYear,
        data.reportDate,
        data.preparedPlace,
        data.title,
        data.creationMode || 'boxes',
        data.introContext,
        data.objectives,
        data.educationalActivities,
        data.medicalRehabActivities,
        data.parallelSocialActivities,
        data.partnershipsGovernance,
        data.constraintsChallenges,
        data.recommendationsProspects,
        data.directorNotes || '',
        JSON.stringify(data.educatorBoxes || []),
        data.richBodyHtml || '',
        JSON.stringify(data.photos || []),
        data.statsBeneficiaries,
        data.statsFemales,
        data.statsStaff,
        data.statsAttendanceRate,
        data.secretaryName,
        createdAt,
      ]
    );
    const idRes = db.exec('SELECT last_insert_rowid()');
    if (idRes.length > 0 && idRes[0].values.length > 0) {
      savedId = Number(idRes[0].values[0][0]);
    }
  }
  await persistDb();
  return savedId;
}

export async function deleteLiteraryReport(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM literary_reports WHERE id = ?', [id]);
  await persistDb();
}


export async function exportSqliteBinary(): Promise<Uint8Array> {
  const db = await getDb();
  return db.export();
}

export async function importSqliteBinary(bytes: Uint8Array): Promise<void> {
  const SQL = await initSqlJs({
    locateFile: () => './sql-wasm-browser.wasm',
  });
  const nextDb = new SQL.Database(bytes);
  createSchema(nextDb);
  nextDb.exec('SELECT COUNT(*) FROM association_settings');
  if (dbInstance) dbInstance.close();
  dbInstance = nextDb;
  await persistDb();
}


export interface JsonBackupPayload {
  version: number;
  exportedAt: string;
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
  staff: MedicalStaff[];
  receipts: FinancialReceipt[];
  visitMinutes: VisitMinute[];
  periodicReports: PeriodicReport[];
  literaryReports?: LiteraryReport[];
  weeklyPlans: WeeklyPlan[];
  skillAssessments?: SkillAssessment[];
  individualProjects?: IndividualProject[];
  meetingSchedule?: MeetingSchedule;
  attendanceRecords?: AttendanceRecord[];
  followUpLogs?: FollowUpLog[];
}

export async function exportJsonBackup(): Promise<JsonBackupPayload> {
  await getDb();
  return {
    version: 4,
    exportedAt: new Date().toISOString(),
    settings: fetchSettings(),
    beneficiaries: fetchBeneficiaries(),
    staff: fetchStaff(),
    receipts: fetchReceipts(),
    visitMinutes: fetchVisitMinutes(),
    periodicReports: fetchPeriodicReports(),
    literaryReports: fetchLiteraryReports(),
    weeklyPlans: fetchWeeklyPlans(),
    skillAssessments: fetchSkillAssessments(),
    individualProjects: fetchIndividualProjects(),
    meetingSchedule: fetchMeetingSchedule(),
    attendanceRecords: fetchAttendanceRecords(),
    followUpLogs: fetchFollowUpLogs(),
  };
}

export async function importJsonBackup(payload: JsonBackupPayload): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM beneficiaries');
  db.run('DELETE FROM medical_staff');
  db.run('DELETE FROM financial_receipts');
  db.run('DELETE FROM visit_minutes');
  db.run('DELETE FROM periodic_reports');
  db.run('DELETE FROM literary_reports');
  db.run('DELETE FROM weekly_plans');
  db.run('DELETE FROM skill_assessments');
  db.run('DELETE FROM individual_projects');
  db.run('DELETE FROM meeting_schedules');
  db.run('DELETE FROM attendance_records');
  db.run('DELETE FROM follow_up_logs');

  if (payload.settings) {
    await updateSettings({
      associationNameAr: payload.settings.associationNameAr,
      associationNameFr: payload.settings.associationNameFr,
      centerNameAr: payload.settings.centerNameAr,
      centerNameFr: payload.settings.centerNameFr,
      city: payload.settings.city,
      region: payload.settings.region || 'درعة - تافيلالت',
      province: payload.settings.province,
      address: payload.settings.address || '',
      schoolYear: payload.settings.schoolYear,
      presidentName: payload.settings.presidentName,
      directorName: payload.settings.directorName,
      psychologistName: payload.settings.psychologistName || 'إلياس كريم',
      phone: payload.settings.phone || '',
      email: payload.settings.email || '',
      logoUrl: payload.settings.logoUrl || DEFAULT_LOGO_PATH,
    });
  }

  for (const b of payload.beneficiaries || []) {
    db.run(
      `INSERT INTO beneficiaries (
        id, full_name, gender, age, birth_date, disability_type, disability_severity,
        guardian_name, guardian_cin, guardian_phone, father_name, mother_name, address, diagnosis,
        services_json, enrollment_date, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.id,
        b.fullName,
        b.gender,
        b.age,
        b.birthDate || '',
        b.disabilityType,
        b.disabilitySeverity,
        b.guardianName,
        b.guardianCin,
        b.guardianPhone || '',
        b.fatherName || '',
        b.motherName || '',
        b.address || '',
        b.diagnosis || '',
        JSON.stringify(b.services),
        b.enrollmentDate || '',
        b.notes || '',
      ]
    );
  }

  for (const s of payload.staff || []) {
    db.run(
      `INSERT INTO medical_staff (
        id, full_name, specialty, staff_category, cin, diploma, experience_years,
        cnss_declared, cnss_reason, contract_type, phone, schedule_json, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        s.id,
        s.fullName,
        s.specialty,
        s.staffCategory || 'طبي وشبه طبي',
        s.cin || '',
        s.diploma || '',
        s.experienceYears || 0,
        s.cnssDeclared ? 1 : 0,
        s.cnssReason || '',
        s.contractType || 'دائم',
        s.phone || '',
        JSON.stringify(s.schedule),
        s.notes || '',
      ]
    );
  }

  for (const r of payload.receipts || []) {
    db.run(
      `INSERT INTO financial_receipts (
        id, receipt_type, receipt_number, beneficiary_name, identifier, amount,
        amount_in_words, check_number, bank_name, purpose, months_covered,
        staff_role, receipt_date, city, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        r.id,
        r.receiptType || 'supplier',
        r.receiptNumber,
        r.beneficiaryName,
        r.identifier,
        r.amount,
        r.amountInWords,
        r.checkNumber,
        r.bankName || '',
        r.purpose,
        r.monthsCovered || '',
        r.staffRole || '',
        r.receiptDate,
        r.city,
        r.notes || '',
      ]
    );
  }

  for (const v of payload.visitMinutes || []) {
    db.run(
      `INSERT INTO visit_minutes (
        id, minute_number, visit_date, start_time, end_time, staff_ids_json,
        observations, recommendations, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [v.id, v.minuteNumber, v.visitDate, v.startTime, v.endTime, JSON.stringify(v.staffIds), v.observations, v.recommendations || '', v.createdAt || '']
    );
  }

  for (const p of payload.periodicReports || []) {
    db.run(
      `INSERT INTO periodic_reports (
        id, cycle, months_covered, report_date, summary, activities_json,
        staff_notes, medical_team_notes, beneficiaries_notes, guardians_notes, humanitarian_quote, conclusions
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.id,
        p.cycle,
        p.monthsCovered,
        p.reportDate,
        p.summary || '',
        JSON.stringify(p.activities),
        p.staffNotes || '',
        p.medicalTeamNotes || '',
        p.beneficiariesNotes || '',
        p.guardiansNotes || '',
        p.humanitarianQuote || '',
        p.conclusions || '',
      ]
    );
  }

  for (const w of payload.weeklyPlans || []) {
    db.run(
      `INSERT INTO weekly_plans (
        id, center_name, school_year, week_number, start_date, end_date, specialty, specialist_name, rows_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [w.id, w.centerName, w.schoolYear, w.weekNumber, w.startDate || '', w.endDate || '', w.specialty, w.specialistName || '', JSON.stringify(w.rows)]
    );
  }

  for (const sa of payload.skillAssessments || []) {
    db.run(
      `INSERT INTO skill_assessments (
        id, beneficiary_id, child_name, age, gender, diagnosis, educator_name, assessor_name,
        assessment_date, entries_json, general_notes, short_term_goals, long_term_goals
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [sa.id, sa.beneficiaryId, sa.childName, sa.age, sa.gender, sa.diagnosis, sa.educatorName, sa.assessorName, sa.assessmentDate, JSON.stringify(sa.entries), sa.generalNotes, sa.shortTermGoals, sa.longTermGoals]
    );
  }

  for (const ip of payload.individualProjects || []) {
    db.run(
      `INSERT INTO individual_projects (
        id, beneficiary_id, school_year, disability_description, space_of_schooling,
        obj_education, obj_social, obj_communication, obj_motor, obj_vocational,
        inclusion_hours_per_week, cert_exam_candidate, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [ip.id, ip.beneficiaryId, ip.schoolYear, ip.disabilityDescription, ip.spaceOfSchooling, ip.objEducation, ip.objSocial, ip.objCommunication, ip.objMotor, ip.objVocational, ip.inclusionHoursPerWeek, ip.certExamCandidate, ip.updatedAt]
    );
  }

  for (const ar of payload.attendanceRecords || []) {
    db.run(
      `INSERT OR REPLACE INTO attendance_records (
        id, person_type, person_id, date, period, status, arrival_time, departure_time, reason, notes, recorded_by, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [ar.id, ar.personType, ar.personId, ar.date, ar.period, ar.status, ar.arrivalTime || '', ar.departureTime || '', ar.reason || '', ar.notes || '', ar.recordedBy || '', ar.updatedAt || '']
    );
  }

  for (const fl of payload.followUpLogs || []) {
    db.run(
      `INSERT INTO follow_up_logs (
        id, person_type, person_id, log_date, period_type, behavior_mood, progress_note, guardian_feedback, guardian_contacted, recorded_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [fl.id, fl.personType, fl.personId, fl.logDate, fl.periodType, fl.behaviorMood || '', fl.progressNote || '', fl.guardianFeedback || '', fl.guardianContacted ? 1 : 0, fl.recordedBy || '', fl.createdAt || '']
    );
  }

  for (const lr of payload.literaryReports || []) {
    db.run(
      `INSERT INTO literary_reports (
        id, report_number, cycle, period_label, school_year, report_date, prepared_place,
        title, creation_mode, intro_context, objectives, educational_activities, medical_rehab_activities,
        parallel_social_activities, partnerships_governance, constraints_challenges,
        recommendations_prospects, director_notes, educator_boxes_json, rich_body_html,
        stats_beneficiaries, stats_females, stats_staff,
        stats_attendance_rate, secretary_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        lr.id,
        lr.reportNumber,
        lr.cycle,
        lr.periodLabel,
        lr.schoolYear,
        lr.reportDate,
        lr.preparedPlace || '',
        lr.title,
        lr.creationMode || 'boxes',
        lr.introContext || '',
        lr.objectives || '',
        lr.educationalActivities || '',
        lr.medicalRehabActivities || '',
        lr.parallelSocialActivities || '',
        lr.partnershipsGovernance || '',
        lr.constraintsChallenges || '',
        lr.recommendationsProspects || '',
        lr.directorNotes || '',
        JSON.stringify(lr.educatorBoxes || []),
        lr.richBodyHtml || '',
        lr.statsBeneficiaries || 0,
        lr.statsFemales || 0,
        lr.statsStaff || 0,
        lr.statsAttendanceRate || '—',
        lr.secretaryName || '',
        lr.createdAt || '',
      ]
    );
  }

  if (payload.meetingSchedule) {
    await saveMeetingSchedule({
      mode: payload.meetingSchedule.mode,
      yearLabel: payload.meetingSchedule.yearLabel,
      multidisciplinary: payload.meetingSchedule.multidisciplinary,
      families: payload.meetingSchedule.families,
    });
  }

  await persistDb();
}


export async function resetDatabaseToSeed(): Promise<void> {
  const SQL = await initSqlJs({
    locateFile: () => './sql-wasm-browser.wasm',
  });
  if (dbInstance) dbInstance.close();
  const db = new SQL.Database();
  createSchema(db);
  seedDatabase(db);
  dbInstance = db;
  await persistDb();
}


/* ==================== Admin Credentials & Control Zones ==================== */
function parseZonesJson(raw: string | undefined): AdminProtectedZones {
  try {
    const parsed = JSON.parse(raw || '{}');
    return {
      directorSpace: parsed.directorSpace !== false,
      staffManagement: parsed.staffManagement !== false,
      attendanceControl: parsed.attendanceControl !== false,
      settingsControl: parsed.settingsControl !== false,
    };
  } catch {
    return { ...DEFAULT_ADMIN_ZONES };
  }
}

export async function getAdminConfigStatus(): Promise<AdminConfigStatus> {
  const db = await getDb();
  const res = db.exec(
    'SELECT username, protected_zones_json, updated_at FROM admin_config WHERE id = 1'
  );
  if (res.length === 0 || res[0].values.length === 0) {
    return {
      isConfigured: false,
      username: 'admin',
      protectedZones: { ...DEFAULT_ADMIN_ZONES },
      updatedAt: '',
    };
  }
  const row = res[0].values[0];
  return {
    isConfigured: true,
    username: String(row[0] ?? 'admin'),
    protectedZones: parseZonesJson(String(row[1] ?? '{}')),
    updatedAt: String(row[2] ?? ''),
  };
}

export async function setupAdminCredentials(
  username: string,
  password: string,
  protectedZones: AdminProtectedZones = DEFAULT_ADMIN_ZONES
): Promise<AdminConfigStatus> {
  const cleanUser = username.trim() || 'admin';
  if (password.length < 6) {
    throw new Error('كلمة المرور يجب أن تتكون من 6 أحرف على الأقل.');
  }
  const db = await getDb();
  const existing = db.exec('SELECT id FROM admin_config WHERE id = 1');
  if (existing.length > 0 && existing[0].values.length > 0) {
    throw new Error('حساب المشرف مُعدّ مسبقاً. يرجى تسجيل الدخول أولاً.');
  }
  const { hashHex, saltHex } = await createPasswordCredential(password);
  const now = new Date().toISOString();
  db.run(
    `INSERT INTO admin_config (id, username, password_hash, password_salt, protected_zones_json, updated_at)
     VALUES (1, ?, ?, ?, ?, ?)`,
    [cleanUser, hashHex, saltHex, JSON.stringify(protectedZones), now]
  );
  await persistDb();
  return {
    isConfigured: true,
    username: cleanUser,
    protectedZones: { ...protectedZones },
    updatedAt: now,
  };
}

export async function verifyAdminLogin(username: string, password: string): Promise<boolean> {
  const db = await getDb();
  const res = db.exec(
    'SELECT username, password_hash, password_salt FROM admin_config WHERE id = 1'
  );
  if (res.length === 0 || res[0].values.length === 0) return false;
  const row = res[0].values[0];
  const storedUser = String(row[0] ?? '').trim();
  const expectedHash = String(row[1] ?? '');
  const saltHex = String(row[2] ?? '');
  if (username.trim() && username.trim().toLowerCase() !== storedUser.toLowerCase()) {
    return false;
  }
  return verifyPasswordCredential(password, expectedHash, saltHex);
}

export async function changeAdminPassword(
  currentPassword: string,
  newUsername: string,
  newPassword: string
): Promise<AdminConfigStatus> {
  const db = await getDb();
  const res = db.exec(
    'SELECT username, password_hash, password_salt, protected_zones_json FROM admin_config WHERE id = 1'
  );
  if (res.length === 0 || res[0].values.length === 0) {
    throw new Error('حساب المشرف غير مُعدّ بعد.');
  }
  const row = res[0].values[0];
  const valid = await verifyPasswordCredential(
    currentPassword,
    String(row[1] ?? ''),
    String(row[2] ?? '')
  );
  if (!valid) {
    throw new Error('كلمة المرور الحالية غير صحيحة.');
  }
  if (newPassword && newPassword.length < 6) {
    throw new Error('كلمة المرور الجديدة يجب أن تتكون من 6 أحرف على الأقل.');
  }
  const cleanUser = newUsername.trim() || String(row[0] ?? 'admin');
  const now = new Date().toISOString();
  if (newPassword) {
    const { hashHex, saltHex } = await createPasswordCredential(newPassword);
    db.run(
      `UPDATE admin_config
       SET username = ?, password_hash = ?, password_salt = ?, updated_at = ?
       WHERE id = 1`,
      [cleanUser, hashHex, saltHex, now]
    );
  } else {
    db.run(`UPDATE admin_config SET username = ?, updated_at = ? WHERE id = 1`, [cleanUser, now]);
  }
  await persistDb();
  return {
    isConfigured: true,
    username: cleanUser,
    protectedZones: parseZonesJson(String(row[3] ?? '{}')),
    updatedAt: now,
  };
}

export async function updateAdminProtectedZones(
  protectedZones: AdminProtectedZones
): Promise<AdminConfigStatus> {
  const db = await getDb();
  const now = new Date().toISOString();
  db.run(`UPDATE admin_config SET protected_zones_json = ?, updated_at = ? WHERE id = 1`, [
    JSON.stringify(protectedZones),
    now,
  ]);
  await persistDb();
  return getAdminConfigStatus();
}

/* ==================== Financial Transactions (Income & Expenses) ==================== */
export function fetchFinancialTransactions(): FinancialTransaction[] {
  const rows = queryRows('SELECT * FROM financial_transactions ORDER BY tx_date DESC, id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    kind: (String(r.kind) === 'income' ? 'income' : 'expense') as FinancialTransaction['kind'],
    category: String(r.category || ''),
    title: String(r.title || ''),
    partyName: String(r.party_name || ''),
    amount: Number(r.amount || 0),
    hasReceipt: Boolean(Number(r.has_receipt || 0)),
    receiptRef: String(r.receipt_ref || ''),
    paymentMethod: (String(r.payment_method || 'شيك') as FinancialTransaction['paymentMethod']),
    txDate: String(r.tx_date || ''),
    notes: String(r.notes || ''),
    createdAt: String(r.created_at || ''),
  }));
}

export async function saveFinancialTransaction(
  data: Omit<FinancialTransaction, 'id' | 'createdAt'>,
  id?: number
): Promise<number> {
  const db = await getDb();
  let savedId = id ?? 0;
  if (id) {
    db.run(
      `UPDATE financial_transactions SET
        kind = ?, category = ?, title = ?, party_name = ?, amount = ?,
        has_receipt = ?, receipt_ref = ?, payment_method = ?, tx_date = ?, notes = ?
      WHERE id = ?`,
      [
        data.kind,
        data.category,
        data.title,
        data.partyName,
        Number(data.amount),
        data.hasReceipt ? 1 : 0,
        data.receiptRef || '',
        data.paymentMethod || 'شيك',
        data.txDate,
        data.notes || '',
        id,
      ]
    );
  } else {
    const createdAt = new Date().toISOString().slice(0, 10);
    db.run(
      `INSERT INTO financial_transactions (
        kind, category, title, party_name, amount, has_receipt, receipt_ref, payment_method, tx_date, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.kind,
        data.category,
        data.title,
        data.partyName,
        Number(data.amount),
        data.hasReceipt ? 1 : 0,
        data.receiptRef || '',
        data.paymentMethod || 'شيك',
        data.txDate,
        data.notes || '',
        createdAt,
      ]
    );
    const idRes = db.exec('SELECT last_insert_rowid()');
    if (idRes.length > 0 && idRes[0].values.length > 0) {
      savedId = Number(idRes[0].values[0][0]);
    }
  }
  await persistDb();
  return savedId;
}

export async function deleteFinancialTransaction(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM financial_transactions WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Writer Studio Documents ==================== */
export function fetchWriterDocuments(): WriterDocument[] {
  const rows = queryRows('SELECT * FROM writer_documents ORDER BY updated_at DESC, id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    title: String(r.title || ''),
    docNumber: String(r.doc_number || ''),
    docDate: String(r.doc_date || ''),
    withHeader: Boolean(Number(r.with_header ?? 1)),
    bodyHtml: String(r.body_html || ''),
    updatedAt: String(r.updated_at || ''),
  }));
}

export async function saveWriterDocument(
  data: Omit<WriterDocument, 'id' | 'updatedAt'>,
  id?: number
): Promise<number> {
  const db = await getDb();
  const updatedAt = new Date().toISOString().slice(0, 10);
  let savedId = id ?? 0;
  if (id) {
    db.run(
      `UPDATE writer_documents SET title = ?, doc_number = ?, doc_date = ?, with_header = ?, body_html = ?, updated_at = ?
       WHERE id = ?`,
      [data.title, data.docNumber || '', data.docDate, data.withHeader ? 1 : 0, data.bodyHtml, updatedAt, id]
    );
  } else {
    db.run(
      `INSERT INTO writer_documents (title, doc_number, doc_date, with_header, body_html, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [data.title, data.docNumber || '', data.docDate, data.withHeader ? 1 : 0, data.bodyHtml, updatedAt]
    );
    const idRes = db.exec('SELECT last_insert_rowid()');
    if (idRes.length > 0 && idRes[0].values.length > 0) {
      savedId = Number(idRes[0].values[0][0]);
    }
  }
  await persistDb();
  return savedId;
}

export async function deleteWriterDocument(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM writer_documents WHERE id = ?', [id]);
  await persistDb();
}


/* ==================== Independent JSON Archive Snapshot ==================== */
export async function exportArchiveJson(): Promise<string> {
  await getDb();
  const payload = {
    version: 3,
    exportedAt: new Date().toISOString(),
    settings: fetchSettings(),
    beneficiaries: fetchBeneficiaries(),
    staff: fetchStaff(),
    receipts: fetchReceipts(),
    financialTransactions: fetchFinancialTransactions(),
    visitMinutes: fetchVisitMinutes(),
    periodicReports: fetchPeriodicReports(),
    literaryReports: fetchLiteraryReports(),
    weeklyPlans: fetchWeeklyPlans(),
    assessments: fetchSkillAssessments(),
    projects: fetchIndividualProjects(),
    attendanceRecords: fetchAttendanceRecords(),
    followUpLogs: fetchFollowUpLogs(),
    writerDocuments: fetchWriterDocuments(),
  };
  return JSON.stringify(payload, null, 2);
}

export async function importArchiveJson(jsonStr: string): Promise<void> {
  const parsed = JSON.parse(jsonStr);
  if (!parsed || typeof parsed !== 'object' || !parsed.settings || !Array.isArray(parsed.beneficiaries)) {
    throw new Error('ملف الأرشيف غير صالح أو تالف.');
  }
  if (parsed.settings) {
    await updateSettings(parsed.settings);
  }
  const db = await getDb();
  if (Array.isArray(parsed.financialTransactions)) {
    db.run('DELETE FROM financial_transactions');
    for (const tx of parsed.financialTransactions) {
      db.run(
        `INSERT INTO financial_transactions (kind, category, title, party_name, amount, has_receipt, receipt_ref, payment_method, tx_date, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tx.kind,
          tx.category,
          tx.title,
          tx.partyName,
          Number(tx.amount),
          tx.hasReceipt ? 1 : 0,
          tx.receiptRef || '',
          tx.paymentMethod || 'شيك',
          tx.txDate,
          tx.notes || '',
          tx.createdAt || new Date().toISOString().slice(0, 10),
        ]
      );
    }
  }
  if (Array.isArray(parsed.writerDocuments)) {
    db.run('DELETE FROM writer_documents');
    for (const wd of parsed.writerDocuments) {
      db.run(
        `INSERT INTO writer_documents (title, doc_number, doc_date, with_header, body_html, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [wd.title, wd.docNumber || '', wd.docDate, wd.withHeader ? 1 : 0, wd.bodyHtml || '', wd.updatedAt || new Date().toISOString().slice(0, 10)]
      );
    }
  }
  await persistDb();
}


/* ==================== Archive / Restore (Beneficiaries & Staff) ==================== */
export async function archiveBeneficiary(id: number, reason = ''): Promise<void> {
  const db = await getDb();
  const today = new Date().toISOString().slice(0, 10);
  db.run('UPDATE beneficiaries SET is_archived = 1, archived_at = ?, archive_reason = ? WHERE id = ?', [today, reason, id]);
  await persistDb();
}

export async function restoreBeneficiary(id: number): Promise<void> {
  const db = await getDb();
  db.run("UPDATE beneficiaries SET is_archived = 0, archived_at = '', archive_reason = '' WHERE id = ?", [id]);
  await persistDb();
}

export async function archiveStaff(id: number, reason = ''): Promise<void> {
  const db = await getDb();
  const today = new Date().toISOString().slice(0, 10);
  db.run('UPDATE medical_staff SET is_archived = 1, archived_at = ?, archive_reason = ? WHERE id = ?', [today, reason, id]);
  await persistDb();
}

export async function restoreStaff(id: number): Promise<void> {
  const db = await getDb();
  db.run("UPDATE medical_staff SET is_archived = 0, archived_at = '', archive_reason = '' WHERE id = ?", [id]);
  await persistDb();
}

/* ==================== App Users & Roles (RBAC) ==================== */
export function fetchAppUsers(): AppUser[] {
  const rows = queryRows('SELECT * FROM app_users ORDER BY id ASC');
  if (rows.length === 0) {
    return [
      { id: 1, fullName: 'العرابي لعظيمي', role: 'المدير', pinCode: '', active: true },
      { id: 2, fullName: 'الكاتب الإداري', role: 'الكاتب الإداري', pinCode: '', active: true },
      { id: 3, fullName: 'حليمة العباسي', role: 'المربية', pinCode: '', active: true },
      { id: 4, fullName: 'أمين المال', role: 'أمين المال', pinCode: '', active: true },
    ];
  }
  return rows.map((r) => ({
    id: Number(r.id),
    fullName: String(r.full_name || ''),
    role: String(r.role || 'المدير') as UserRole,
    pinCode: String(r.pin_code || ''),
    active: Number(r.active ?? 1) === 1,
  }));
}

export async function saveAppUser(data: Omit<AppUser, 'id'>, id?: number): Promise<number> {
  const db = await getDb();
  const existing = queryRows('SELECT id FROM app_users');
  if (existing.length === 0) {
    const defaults: Array<[string, UserRole, string, number]> = [
      ['العرابي لعظيمي', 'المدير', '', 1],
      ['الكاتب الإداري', 'الكاتب الإداري', '', 1],
      ['حليمة العباسي', 'المربية', '', 1],
      ['أمين المال', 'أمين المال', '', 1],
    ];
    for (const d of defaults) {
      db.run('INSERT INTO app_users (full_name, role, pin_code, active) VALUES (?, ?, ?, ?)', d);
    }
  }
  let savedId = id ?? 0;
  if (id) {
    db.run('UPDATE app_users SET full_name = ?, role = ?, pin_code = ?, active = ? WHERE id = ?', [
      data.fullName,
      data.role,
      data.pinCode || '',
      data.active ? 1 : 0,
      id,
    ]);
  } else {
    db.run('INSERT INTO app_users (full_name, role, pin_code, active) VALUES (?, ?, ?, ?)', [
      data.fullName,
      data.role,
      data.pinCode || '',
      data.active ? 1 : 0,
    ]);
    const idRes = db.exec('SELECT last_insert_rowid()');
    if (idRes.length > 0 && idRes[0].values.length > 0) {
      savedId = Number(idRes[0].values[0][0]);
    }
  }
  await persistDb();
  return savedId;
}

export async function deleteAppUser(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM app_users WHERE id = ?', [id]);
  await persistDb();
}

/* ==================== Audit Log (سجل التتبع) ==================== */
export function fetchAuditLogs(): AuditLogEntry[] {
  const rows = queryRows('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200');
  return rows.map((r) => ({
    id: Number(r.id),
    actorName: String(r.actor_name || ''),
    actorRole: String(r.actor_role || ''),
    actionType: String(r.action_type || ''),
    entityType: String(r.entity_type || ''),
    entityLabel: String(r.entity_label || ''),
    details: String(r.details || ''),
    createdAt: String(r.created_at || ''),
  }));
}

export async function recordAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): Promise<void> {
  const db = await getDb();
  const createdAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
  db.run(
    `INSERT INTO audit_logs (actor_name, actor_role, action_type, entity_type, entity_label, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [entry.actorName, entry.actorRole, entry.actionType, entry.entityType, entry.entityLabel, entry.details || '', createdAt]
  );
  await persistDb();
}

/* ==================== Issued Certificates Registry ==================== */
export function fetchIssuedCertificates(): IssuedCertificate[] {
  const rows = queryRows('SELECT * FROM issued_certificates ORDER BY id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    referenceNumber: String(r.reference_number || ''),
    docType: String(r.doc_type || ''),
    docTypeLabel: String(r.doc_type_label || ''),
    beneficiaryId: r.beneficiary_id !== null && r.beneficiary_id !== undefined ? Number(r.beneficiary_id) : null,
    beneficiaryName: String(r.beneficiary_name || ''),
    issueDate: String(r.issue_date || ''),
    schoolYear: String(r.school_year || ''),
    summary: String(r.summary || ''),
    createdAt: String(r.created_at || ''),
  }));
}

export function getNextCertificateRef(yearHint?: string): string {
  const year = (yearHint || String(new Date().getFullYear())).replace(/[^0-9/]/g, '');
  const prefix = `AGDZ-${year}-`;
  const rows = queryRows('SELECT reference_number FROM issued_certificates');
  let maxSeq = 0;
  for (const r of rows) {
    const ref = String(r.reference_number || '');
    const m = ref.match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export async function recordIssuedCertificate(
  cert: Omit<IssuedCertificate, 'id' | 'createdAt'>
): Promise<IssuedCertificate> {
  const db = await getDb();
  const createdAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const existing = queryRows('SELECT * FROM issued_certificates WHERE reference_number = ?', [cert.referenceNumber]);
  const finalRef = existing.length > 0 ? getNextCertificateRef(cert.schoolYear) : cert.referenceNumber;
  db.run(
    `INSERT INTO issued_certificates (
      reference_number, doc_type, doc_type_label, beneficiary_id, beneficiary_name, issue_date, school_year, summary, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      finalRef,
      cert.docType,
      cert.docTypeLabel,
      cert.beneficiaryId,
      cert.beneficiaryName,
      cert.issueDate,
      cert.schoolYear,
      cert.summary,
      createdAt,
    ]
  );
  const idRes = db.exec('SELECT last_insert_rowid()');
  const id = idRes.length > 0 && idRes[0].values.length > 0 ? Number(idRes[0].values[0][0]) : 0;
  await persistDb();
  return { ...cert, id, referenceNumber: finalRef, createdAt };
}

export async function deleteIssuedCertificate(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM issued_certificates WHERE id = ?', [id]);
  await persistDb();
}

/* ==================== Bureau d'Ordre & Legal Docs ==================== */
export function fetchCorrespondenceRecords(): CorrespondenceRecord[] {
  const rows = queryRows('SELECT * FROM correspondence_records ORDER BY reg_date DESC, id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    regNumber: String(r.reg_number || ''),
    kind: (String(r.kind || 'وارد') as CorrespondenceKind),
    regDate: String(r.reg_date || ''),
    party: String(r.party || ''),
    subject: String(r.subject || ''),
    notes: String(r.notes || ''),
    attachments: safeJsonParse<DigitalAttachment[]>(r.attachments_json, []),
    createdAt: String(r.created_at || ''),
  }));
}

export function getNextCorrespondenceRegNumber(kind: CorrespondenceKind): string {
  const year = new Date().getFullYear();
  const prefix = kind === 'صادر' ? `OUT-${year}-` : `IN-${year}-`;
  const rows = queryRows('SELECT reg_number FROM correspondence_records WHERE kind = ?', [kind]);
  let maxSeq = 0;
  for (const r of rows) {
    const m = String(r.reg_number || '').match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export async function saveCorrespondenceRecord(
  data: Omit<CorrespondenceRecord, 'id' | 'createdAt'>,
  id?: number
): Promise<number> {
  const db = await getDb();
  const createdAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
  if (id) {
    db.run(
      `UPDATE correspondence_records SET
        reg_number = ?, kind = ?, reg_date = ?, party = ?, subject = ?, notes = ?, attachments_json = ?
      WHERE id = ?`,
      [data.regNumber, data.kind, data.regDate, data.party, data.subject, data.notes || '', JSON.stringify(data.attachments || []), id]
    );
    await persistDb();
    return id;
  }
  db.run(
    `INSERT INTO correspondence_records (reg_number, kind, reg_date, party, subject, notes, attachments_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [data.regNumber, data.kind, data.regDate, data.party, data.subject, data.notes || '', JSON.stringify(data.attachments || []), createdAt]
  );
  const res = db.exec('SELECT last_insert_rowid()');
  const newId = res.length > 0 && res[0].values.length > 0 ? Number(res[0].values[0][0]) : 0;
  await persistDb();
  return newId;
}

export async function deleteCorrespondenceRecord(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM correspondence_records WHERE id = ?', [id]);
  await persistDb();
}

export function fetchLegalDocuments(): LegalDocumentRecord[] {
  const rows = queryRows('SELECT * FROM legal_documents ORDER BY id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    category: (String(r.category || 'وثيقة قانونية أخرى') as LegalDocCategory),
    title: String(r.title || ''),
    issueDate: String(r.issue_date || ''),
    expiryDate: String(r.expiry_date || ''),
    authority: String(r.authority || ''),
    notes: String(r.notes || ''),
    attachments: safeJsonParse<DigitalAttachment[]>(r.attachments_json, []),
    createdAt: String(r.created_at || ''),
  }));
}

export async function saveLegalDocument(
  data: Omit<LegalDocumentRecord, 'id' | 'createdAt'>,
  id?: number
): Promise<number> {
  const db = await getDb();
  const createdAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
  if (id) {
    db.run(
      `UPDATE legal_documents SET
        category = ?, title = ?, issue_date = ?, expiry_date = ?, authority = ?, notes = ?, attachments_json = ?
      WHERE id = ?`,
      [data.category, data.title, data.issueDate || '', data.expiryDate || '', data.authority || '', data.notes || '', JSON.stringify(data.attachments || []), id]
    );
    await persistDb();
    return id;
  }
  db.run(
    `INSERT INTO legal_documents (category, title, issue_date, expiry_date, authority, notes, attachments_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [data.category, data.title, data.issueDate || '', data.expiryDate || '', data.authority || '', data.notes || '', JSON.stringify(data.attachments || []), createdAt]
  );
  const res = db.exec('SELECT last_insert_rowid()');
  const newId = res.length > 0 && res[0].values.length > 0 ? Number(res[0].values[0][0]) : 0;
  await persistDb();
  return newId;
}

export async function deleteLegalDocument(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM legal_documents WHERE id = ?', [id]);
  await persistDb();
}

/* ==================== Inventory & Assets (الجرد والممتلكات) ==================== */
export function fetchInventoryItems(): InventoryItem[] {
  const rows = queryRows('SELECT * FROM inventory_items ORDER BY id DESC');
  return rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name || ''),
    category: (String(r.category || 'تجهيزات أخرى') as InventoryCategory),
    quantity: Number(r.quantity || 1),
    condition: (String(r.condition || 'جيدة') as InventoryCondition),
    acquisitionDate: String(r.acquisition_date || ''),
    estimatedValue: Number(r.estimated_value || 0),
    location: String(r.location || ''),
    notes: String(r.notes || ''),
    createdAt: String(r.created_at || ''),
  }));
}

export async function saveInventoryItem(
  data: Omit<InventoryItem, 'id' | 'createdAt'>,
  id?: number
): Promise<number> {
  const db = await getDb();
  const createdAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
  if (id) {
    db.run(
      `UPDATE inventory_items SET
        name = ?, category = ?, quantity = ?, condition = ?, acquisition_date = ?, estimated_value = ?, location = ?, notes = ?
      WHERE id = ?`,
      [data.name, data.category, data.quantity, data.condition, data.acquisitionDate || '', data.estimatedValue || 0, data.location || '', data.notes || '', id]
    );
    await persistDb();
    return id;
  }
  db.run(
    `INSERT INTO inventory_items (name, category, quantity, condition, acquisition_date, estimated_value, location, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [data.name, data.category, data.quantity, data.condition, data.acquisitionDate || '', data.estimatedValue || 0, data.location || '', data.notes || '', createdAt]
  );
  const res = db.exec('SELECT last_insert_rowid()');
  const newId = res.length > 0 && res[0].values.length > 0 ? Number(res[0].values[0][0]) : 0;
  await persistDb();
  return newId;
}

export async function deleteInventoryItem(id: number): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM inventory_items WHERE id = ?', [id]);
  await persistDb();
}