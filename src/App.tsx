import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Award,
  BookOpen,
  Bot,
  CalendarCheck,
  ChevronDown,
  FileBadge,
  LayoutDashboard,
  Lock,
  Menu,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  DEFAULT_ADMIN_ZONES,
  ROLE_ALLOWED_ROUTES,
  type AdminConfigStatus,
  type AdminProtectedZones,
  type AppRoute,
  type AppUser,
  type AssociationSettings,
  type AttendanceRecord,
  type AuditLogEntry,
  type Beneficiary,
  type CorrespondenceRecord,
  type FinancialReceipt,
  type FinancialTransaction,
  type FollowUpLog,
  type IndividualProject,
  type InventoryItem,
  type IssuedCertificate,
  type LegalDocumentRecord,
  type LiteraryReport,
  type MedicalStaff,
  type MeetingSchedule,
  type PeriodicReport,
  type SkillAssessment,
  type VisitMinute,
  type WeeklyPlan,
  type WriterDocument,
} from './types';
import {
  DEFAULT_LOGO_PATH,
  archiveBeneficiary,
  archiveStaff,
  bulkMarkAttendance,
  changeAdminPassword,
  deleteBeneficiary,
  deleteAppUser,
  deleteCorrespondenceRecord,
  deleteFinancialTransaction,
  deleteFollowUpLog,
  deleteIndividualProject,
  deleteInventoryItem,
  deleteIssuedCertificate,
  deleteLegalDocument,
  deleteLiteraryReport,
  deletePeriodicReport,
  deleteReceipt,
  deleteSkillAssessment,
  deleteStaff,
  deleteVisitMinute,
  deleteWeeklyPlan,
  deleteWriterDocument,
  exportArchiveJson,
  fetchAppUsers,
  fetchAttendanceRecords,
  fetchAuditLogs,
  fetchBeneficiaries,
  fetchCorrespondenceRecords,
  fetchFinancialTransactions,
  fetchFollowUpLogs,
  fetchIndividualProjects,
  fetchInventoryItems,
  fetchIssuedCertificates,
  fetchLegalDocuments,
  fetchLiteraryReports,
  fetchMeetingSchedule,
  fetchPeriodicReports,
  fetchReceipts,
  fetchSettings,
  fetchSkillAssessments,
  fetchStaff,
  fetchVisitMinutes,
  fetchWeeklyPlans,
  fetchWriterDocuments,
  getAdminConfigStatus,
  getDb,
  recordAuditLog,
  recordIssuedCertificate,
  restoreBeneficiary,
  restoreStaff,
  saveAppUser,
  saveBeneficiary,
  saveCorrespondenceRecord,
  saveFinancialTransaction,
  saveFollowUpLog,
  saveIndividualProject,
  saveInventoryItem,
  saveLegalDocument,
  saveLiteraryReport,
  saveMeetingSchedule,
  savePeriodicReport,
  saveReceipt,
  saveSkillAssessment,
  saveStaff,
  saveVisitMinute,
  saveWeeklyPlan,
  saveWriterDocument,
  setupAdminCredentials,
  updateAdminProtectedZones,
  updateSettings,
  upsertAttendanceRecord,
  verifyAdminLogin,
} from './db/sqliteDb';
import { DashboardPage } from './pages/DashboardPage';
import { BeneficiariesPage } from './pages/BeneficiariesPage';
import { SchedulePage } from './pages/SchedulePage';
import { AttendanceTrackingPage } from './pages/AttendanceTrackingPage';
import { CertificatesReportsPage } from './pages/CertificatesReportsPage';
import { AssessmentsPage } from './pages/AssessmentsPage';
import { FinancialPage } from './pages/FinancialPage';
import { RegistryArchivePage } from './pages/RegistryArchivePage';
import { InventoryPage } from './pages/InventoryPage';
import { SettingsArchivePage } from './pages/SettingsArchivePage';
import { SmartAssistantModal } from './components/SmartAssistantModal';
import { Modal } from './components/Modal';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'لوحة القيادة', icon: LayoutDashboard },
  { id: 'beneficiaries', label: 'المستفيدون وأولياؤهم', icon: Users },
  { id: 'staff', label: 'الأطر الطبية وشبه الطبية، المربيات، العاملات، والإدارة', icon: Stethoscope },
  { id: 'attendance', label: 'مسك الغياب والإحصائيات', icon: CalendarCheck },
  { id: 'certificates', label: 'استصدار الإشهادات والتقارير', icon: FileBadge },
  { id: 'education', label: 'الجوانب التربوية', icon: BookOpen },
  { id: 'finance', label: 'التدبير المالي والمحاسباتي', icon: Wallet },
  { id: 'registry', label: 'مكتب الضبط والأرشيف الإداري', icon: Archive },
  { id: 'inventory', label: 'الجرد والممتلكات', icon: Package },
];

export default function App() {
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState(false);

  const [settings, setSettings] = useState<AssociationSettings>({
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
    updatedAt: '',
  });
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [staff, setStaff] = useState<MedicalStaff[]>([]);
  const [receipts, setReceipts] = useState<FinancialReceipt[]>([]);
  const [financialTransactions, setFinancialTransactions] = useState<FinancialTransaction[]>([]);
  const [writerDocuments, setWriterDocuments] = useState<WriterDocument[]>([]);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [addingSeason, setAddingSeason] = useState(false);
  const [newSeasonInput, setNewSeasonInput] = useState('');
  const [schoolYears, setSchoolYears] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('agdz_school_years') || '[]');
      if (Array.isArray(saved) && saved.length > 0) return saved;
    } catch {}
    return ['2024/2025', '2025/2026', '2026/2027'];
  });
  const [visitMinutes, setVisitMinutes] = useState<VisitMinute[]>([]);
  const [periodicReports, setPeriodicReports] = useState<PeriodicReport[]>([]);
  const [literaryReports, setLiteraryReports] = useState<LiteraryReport[]>([]);
  const [weeklyPlans, setWeeklyPlans] = useState<WeeklyPlan[]>([]);
  const [assessments, setAssessments] = useState<SkillAssessment[]>([]);
  const [projects, setProjects] = useState<IndividualProject[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [followUpLogs, setFollowUpLogs] = useState<FollowUpLog[]>([]);
  const [meetingSchedule, setMeetingSchedule] = useState<MeetingSchedule>({
    id: 1,
    mode: 'school',
    yearLabel: '2025/2026',
    multidisciplinary: {},
    families: {},
  });
  const [adminStatus, setAdminStatus] = useState<AdminConfigStatus>({
    isConfigured: false,
    username: 'admin',
    protectedZones: { ...DEFAULT_ADMIN_ZONES },
    updatedAt: '',
  });
  // Memory-only admin unlock state (never persisted to localStorage/sessionStorage)
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(false);
  const [appUsers, setAppUsers] = useState<AppUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [issuedCertificates, setIssuedCertificates] = useState<IssuedCertificate[]>([]);
  const [correspondence, setCorrespondence] = useState<CorrespondenceRecord[]>([]);
  const [legalDocuments, setLegalDocuments] = useState<LegalDocumentRecord[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number>(1);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [userSwitchTarget, setUserSwitchTarget] = useState<AppUser | null>(null);
  const [userSwitchPin, setUserSwitchPin] = useState('');
  const [userSwitchError, setUserSwitchError] = useState('');

  const reloadAll = useCallback(async () => {
    await getDb();
    setSettings(fetchSettings());
    setBeneficiaries(fetchBeneficiaries());
    setStaff(fetchStaff());
    setReceipts(fetchReceipts());
    setFinancialTransactions(fetchFinancialTransactions());
    setWriterDocuments(fetchWriterDocuments());
    setVisitMinutes(fetchVisitMinutes());
    setPeriodicReports(fetchPeriodicReports());
    setLiteraryReports(fetchLiteraryReports());
    setWeeklyPlans(fetchWeeklyPlans());
    setAssessments(fetchSkillAssessments());
    setProjects(fetchIndividualProjects());
    setAttendanceRecords(fetchAttendanceRecords());
    setFollowUpLogs(fetchFollowUpLogs());
    setMeetingSchedule(fetchMeetingSchedule());
    setAppUsers(fetchAppUsers());
    setAuditLogs(fetchAuditLogs());
    setIssuedCertificates(fetchIssuedCertificates());
    setCorrespondence(fetchCorrespondenceRecords());
    setLegalDocuments(fetchLegalDocuments());
    setInventoryItems(fetchInventoryItems());
    setAdminStatus(await getAdminConfigStatus());
    const currentSettings = fetchSettings();
    if (currentSettings.archiveFolderPath && window.desktopInfo?.writeArchiveSnapshot) {
      exportArchiveJson()
        .then((json) => window.desktopInfo?.writeArchiveSnapshot?.(currentSettings.archiveFolderPath!, json))
        .catch(() => {});
    }
    setLogoError(false);
  }, []);

  const handleSetupAdmin = async (
    username: string,
    password: string,
    zones: AdminProtectedZones
  ) => {
    const next = await setupAdminCredentials(username, password, zones);
    setAdminStatus(next);
  };

  const handleVerifyAdminLogin = async (username: string, password: string) => {
    const ok = await verifyAdminLogin(username, password);
    if (ok) setAdminUnlocked(true);
    return ok;
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await reloadAll();
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'تعذر تحميل قاعدة البيانات المحلية SQLite');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reloadAll]);

  const currentUser: AppUser =
    appUsers.find((u) => u.id === currentUserId) ??
    appUsers[0] ?? {
      id: 1,
      fullName: 'المدير العام',
      role: 'المدير',
      pinCode: '',
      active: true,
    };

  const allowedRoutes = ROLE_ALLOWED_ROUTES[currentUser.role] || ROLE_ALLOWED_ROUTES['المدير'];

  const logAudit = useCallback(
    async (
      actionType: AuditLogEntry['actionType'],
      entityType: string,
      entityLabel: string,
      details = '',
    ) => {
      await recordAuditLog({
        actorName: currentUser.fullName,
        actorRole: currentUser.role,
        actionType,
        entityType,
        entityLabel,
        details,
      });
    },
    [currentUser.fullName, currentUser.role],
  );

  const handleSelectUser = (u: AppUser) => {
    setUserMenuOpen(false);
    if (u.id === currentUser.id) return;
    if (u.pinCode) {
      setUserSwitchTarget(u);
      setUserSwitchPin('');
      setUserSwitchError('');
      return;
    }
    setCurrentUserId(u.id);
    const nextAllowed = ROLE_ALLOWED_ROUTES[u.role];
    if (!nextAllowed.includes(route)) {
      setRoute('dashboard');
    }
  };

  const navigate = (next: AppRoute) => {
    if (!allowedRoutes.includes(next)) {
      setRoute('dashboard');
      return;
    }
    setRoute(next);
    setMobileMenuOpen(false);
    setGlobalSearch('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSwitchSchoolYear = async (yearStr: string) => {
    const trimmed = yearStr.trim();
    if (!trimmed) return;
    if (!schoolYears.includes(trimmed)) {
      const nextYears = [...schoolYears, trimmed];
      setSchoolYears(nextYears);
      localStorage.setItem('agdz_school_years', JSON.stringify(nextYears));
    }
    await updateSettings({
      associationNameAr: settings.associationNameAr,
      associationNameFr: settings.associationNameFr,
      centerNameAr: settings.centerNameAr,
      centerNameFr: settings.centerNameFr,
      city: settings.city,
      region: settings.region,
      province: settings.province,
      address: settings.address,
      schoolYear: trimmed,
      presidentName: settings.presidentName,
      directorName: settings.directorName,
      psychologistName: settings.psychologistName,
      phone: settings.phone,
      email: settings.email,
      logoUrl: settings.logoUrl,
      archiveFolderPath: settings.archiveFolderPath,
    });
    await reloadAll();
  };

  const isDateInSeason = (dateStr: string, season: string): boolean => {
    if (!dateStr || !season) return true;
    const match = season.match(/^(\d{4})\s*\/\s*(\d{4})$/);
    if (!match) return true;
    const start = `${match[1]}-09-01`;
    const end = `${match[2]}-08-31`;
    return dateStr >= start && dateStr <= end;
  };

  const seasonReceipts = receipts.filter((r) => isDateInSeason(r.receiptDate, settings.schoolYear));
  const seasonMinutes = visitMinutes.filter((m) => isDateInSeason(m.visitDate, settings.schoolYear));
  const seasonAttendance = attendanceRecords.filter((a) => isDateInSeason(a.date, settings.schoolYear));
  const seasonWeeklyPlans = weeklyPlans.filter((w) => !w.schoolYear || w.schoolYear === settings.schoolYear);
  const seasonProjects = projects.filter((p) => !p.schoolYear || p.schoolYear === settings.schoolYear);
  const seasonAssessments = assessments.filter((a) => isDateInSeason(a.assessmentDate, settings.schoolYear));
  const seasonLiteraryReports = literaryReports.filter((l) => !l.schoolYear || l.schoolYear === settings.schoolYear);
  const seasonPeriodicReports = periodicReports.filter((p) => isDateInSeason(p.reportDate, settings.schoolYear));

  const availableYears = Array.from(new Set([...schoolYears, settings.schoolYear].filter(Boolean))).sort();

  const globalQuery = globalSearch.trim().toLowerCase();
  const globalResults = globalQuery
    ? [
        ...beneficiaries
          .filter(
            (b) =>
              b.fullName.toLowerCase().includes(globalQuery) ||
              b.guardianName.toLowerCase().includes(globalQuery) ||
              b.guardianCin.toLowerCase().includes(globalQuery)
          )
          .slice(0, 4)
          .map((b) => ({
            id: `ben-${b.id}`,
            badge: 'مستفيد / ولي أمر',
            title: b.fullName,
            sub: `ولي الأمر: ${b.guardianName} (${b.guardianCin})`,
            target: 'beneficiaries' as AppRoute,
          })),
        ...staff
          .filter(
            (s) =>
              s.fullName.toLowerCase().includes(globalQuery) ||
              s.specialty.toLowerCase().includes(globalQuery) ||
              (s.cin || '').toLowerCase().includes(globalQuery)
          )
          .slice(0, 3)
          .map((s) => ({
            id: `staff-${s.id}`,
            badge: 'إطار / موظف',
            title: s.fullName,
            sub: `${s.specialty} · ${s.staffCategory}`,
            target: 'staff' as AppRoute,
          })),
        ...receipts
          .filter(
            (r) =>
              r.receiptNumber.toLowerCase().includes(globalQuery) ||
              r.beneficiaryName.toLowerCase().includes(globalQuery) ||
              r.checkNumber.toLowerCase().includes(globalQuery)
          )
          .slice(0, 3)
          .map((r) => ({
            id: `rec-${r.id}`,
            badge: 'إشهاد مالي',
            title: `${r.receiptNumber} — ${r.beneficiaryName}`,
            sub: `${r.amount} درهم · شيك: ${r.checkNumber}`,
            target: 'certificates' as AppRoute,
          })),
        ...literaryReports
          .filter(
            (l) =>
              l.reportNumber.toLowerCase().includes(globalQuery) ||
              l.title.toLowerCase().includes(globalQuery)
          )
          .slice(0, 3)
          .map((l) => ({
            id: `lit-${l.id}`,
            badge: 'تقرير أدبي',
            title: `${l.reportNumber} — ${l.title}`,
            sub: l.reportDate,
            target: 'certificates' as AppRoute,
          })),
        ...visitMinutes
          .filter((m) => m.minuteNumber.toLowerCase().includes(globalQuery))
          .slice(0, 2)
          .map((m) => ({
            id: `min-${m.id}`,
            badge: 'محضر زيارة',
            title: `محضر رقم ${m.minuteNumber}`,
            sub: m.visitDate,
            target: 'certificates' as AppRoute,
          })),
      ]
    : [];

  const activeTitle =
    route === 'settings'
      ? 'الإعدادات والنسخ الاحتياطي'
      : PRIMARY_NAV_ITEMS.find((n) => n.id === route)?.label ?? 'لوحة القيادة';

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6" dir="rtl">
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-8 max-w-md w-full text-center">
          <div className="w-12 h-12 rounded-full border-4 border-[#E6F4F1] border-t-[#0F766E] animate-spin mx-auto mb-4" />
          <p className="font-display font-bold text-[#102A43]">جاري تهيئة قاعدة البيانات المحلية</p>
          <p className="text-sm text-[#52606D] mt-1">{settings.associationNameAr}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6" dir="rtl">
        <div className="bg-white border border-rose-200 rounded-xl p-8 max-w-md w-full text-center">
          <h1 className="font-display font-bold text-lg text-rose-800">تعذر تشغيل التطبيق</h1>
          <p className="text-sm text-[#52606D] mt-2">{error}</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-5 px-4 py-2 bg-[#102A43] text-white text-sm rounded-lg cursor-pointer">
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen flex bg-[#F4F6F9] text-[#102A43]">
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-[#0B1B2B]/50 lg:hidden no-print" onClick={() => setMobileMenuOpen(false)} />
      )}

      {/* Streamlined 6-Section Primary Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 right-0 z-50 h-screen w-[288px] shrink-0 bg-[#102A43] text-white flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-white p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
              {!logoError && settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.associationNameAr}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-contain rounded-full"
                />
              ) : (
                <Award className="w-6 h-6 text-[#0F766E]" />
              )}
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-sm leading-tight truncate">جمعية أكدز</p>
              <p className="text-[11px] text-slate-300 truncate mt-0.5">المركز السوسيوتربوي بأكدز</p>
            </div>
          </div>
          <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="إغلاق القائمة" className="lg:hidden p-1 text-slate-300 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1.5" aria-label="التنقل الرئيسي">
          {PRIMARY_NAV_ITEMS.filter((item) => allowedRoutes.includes(item.id)).map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-start gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-right transition-colors cursor-pointer ${
                  active ? 'bg-[#0F766E] text-white' : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-snug">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-white/10 text-[11.5px] text-slate-300 space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="font-display font-semibold text-white">الموسم الدراسي</span>
              <button
                type="button"
                onClick={() => setAddingSeason((v) => !v)}
                title="إضافة موسم دراسي جديد"
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#5EEAD4] text-[10px] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>جديد</span>
              </button>
            </div>
            <select
              value={settings.schoolYear}
              onChange={(e) => handleSwitchSchoolYear(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B1B2B] border border-white/15 text-white text-xs font-mono-num focus:outline-none focus:border-[#5EEAD4] cursor-pointer"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
            {addingSeason && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newSeasonInput.trim()) return;
                  await handleSwitchSchoolYear(newSeasonInput);
                  setNewSeasonInput('');
                  setAddingSeason(false);
                }}
                className="flex gap-1 pt-1"
              >
                <input
                  type="text"
                  dir="ltr"
                  placeholder="2027/2028"
                  value={newSeasonInput}
                  onChange={(e) => setNewSeasonInput(e.target.value)}
                  className="flex-1 min-w-0 px-2 py-1 rounded bg-white text-[#102A43] text-xs font-mono-num"
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded bg-[#0F766E] text-white text-[11px] font-bold cursor-pointer"
                >
                  حفظ
                </button>
              </form>
            )}
            <p className="truncate pt-0.5">الرئيسة: {settings.presidentName}</p>
            <p className="truncate">المدير: {settings.directorName}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('settings')}
            className={`w-full flex items-center gap-2 pt-2 border-t border-white/10 text-xs transition-colors cursor-pointer ${
              route === 'settings' ? 'text-[#5EEAD4] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Settings className="w-3.5 h-3.5 shrink-0" />
            <span>الإعدادات والنسخ الاحتياطي</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 h-16 bg-white border-b border-[#DCE3EC] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={() => setMobileMenuOpen(true)} aria-label="فتح القائمة" className="lg:hidden p-2 rounded-lg text-[#102A43] hover:bg-slate-100 cursor-pointer">
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#64748B] whitespace-nowrap">{settings.city}</span>
              <span className="hidden sm:inline text-[#CBD5E1]">/</span>
              <span className="font-display font-bold text-[#102A43] truncate">{activeTitle}</span>
            </div>
          </div>

          {/* Global Search Bar */}
          <div className="relative flex-1 max-w-md hidden md:block">
            <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="بحث شامل: مستفيد، ولي أمر، إطار، أو رقم مرجعي..."
              className="w-full pr-9 pl-8 py-1.5 text-xs bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E] focus:bg-white"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={() => setGlobalSearch('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#102A43] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {globalQuery && (
              <div className="absolute right-0 left-0 top-full mt-1.5 bg-white border border-[#DCE3EC] rounded-xl shadow-xl z-50 max-h-80 overflow-y-auto divide-y divide-[#EEF2F6]">
                {globalResults.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#52606D]">لا توجد نتائج مطابقة لـ «{globalSearch}»</div>
                ) : (
                  globalResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => navigate(res.target)}
                      className="w-full text-right px-3.5 py-2.5 hover:bg-[#F8FAFC] flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#102A43] truncate">{res.title}</p>
                        <p className="text-[11px] text-[#52606D] truncate">{res.sub}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#E6F4F1] text-[#0F766E] text-[10px] font-bold shrink-0">
                        {res.badge}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* User & Role Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#E6F4F1] border border-[#0F766E]/30 text-[#0F766E] hover:bg-[#d3ece7] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserCog className="w-3.5 h-3.5" />
                <span>{currentUser.fullName}</span>
                <span className="px-1.5 py-0.5 rounded bg-white/80 text-[10px] font-bold text-[#102A43]">
                  {currentUser.role}
                </span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {userMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-64 bg-white border border-[#DCE3EC] rounded-xl shadow-xl z-50 overflow-hidden divide-y divide-[#EEF2F6]">
                  <div className="px-3.5 py-2 bg-[#F8FAFC] text-[11px] font-semibold text-[#52606D]">
                    تبديل المستخدم / الصلاحيات
                  </div>
                  {appUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleSelectUser(u)}
                      className={`w-full text-right px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 hover:bg-[#F8FAFC] cursor-pointer ${
                        u.id === currentUser.id ? 'bg-[#E6F4F1]/60 font-bold text-[#0F766E]' : 'text-[#102A43]'
                      }`}
                    >
                      <span className="truncate">{u.fullName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#EEF2F6] text-[#102A43] text-[10px] font-medium shrink-0">
                        {u.role}
                      </span>
                    </button>
                  ))}
                  {adminStatus.isConfigured && allowedRoutes.includes('settings') && (
                    <div className="px-3.5 py-2 bg-[#F8FAFC] flex items-center justify-between">
                      <span className="text-[11px] text-[#52606D]">
                        {adminUnlocked ? 'المشرف مفتوح' : 'منطقة الضبط مقفلة'}
                      </span>
                      {adminUnlocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAdminUnlocked(false);
                            setUserMenuOpen(false);
                          }}
                          className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                        >
                          قفل الآن
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            navigate('settings');
                          }}
                          className="text-[11px] font-semibold text-[#0F766E] hover:underline cursor-pointer"
                        >
                          فتح من الإعدادات
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#0F766E] hover:bg-[#0B5D56] text-white rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>المساعد الذكي</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="text-xs font-medium text-[#0F766E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              النسخ الاحتياطي والإعدادات
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          {route === 'dashboard' && (
            <DashboardPage
              settings={settings}
              beneficiaries={beneficiaries}
              staff={staff}
              receipts={seasonReceipts}
              financialTransactions={financialTransactions}
              visitMinutes={seasonMinutes}
              attendanceRecords={seasonAttendance}
              assessments={seasonAssessments}
              projects={seasonProjects}
              weeklyPlans={seasonWeeklyPlans}
              periodicReports={seasonPeriodicReports}
              literaryReports={seasonLiteraryReports}
              followUpLogs={followUpLogs}
              onNavigate={navigate}
            />
          )}

          {route === 'beneficiaries' && (
            <BeneficiariesPage
              beneficiaries={beneficiaries}
              onSave={async (data, id) => {
                await saveBeneficiary(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'مستفيد', data.fullName, `ولي الأمر: ${data.guardianName}`);
                await reloadAll();
              }}
              onArchive={async (id, reason) => {
                const target = beneficiaries.find((b) => b.id === id);
                await archiveBeneficiary(id, reason);
                await logAudit('أرشفة', 'مستفيد', target?.fullName || `#${id}`, reason);
                await reloadAll();
              }}
              onRestore={async (id) => {
                const target = beneficiaries.find((b) => b.id === id);
                await restoreBeneficiary(id);
                await logAudit('استعادة', 'مستفيد', target?.fullName || `#${id}`, 'استعادة من الأرشيف');
                await reloadAll();
              }}
            />
          )}

          {route === 'staff' && (
            <SchedulePage
              settings={settings}
              staff={staff}
              weeklyPlans={weeklyPlans}
              meetingSchedule={meetingSchedule}
              adminStatus={adminStatus}
              adminUnlocked={adminUnlocked}
              onVerifyAdminLogin={handleVerifyAdminLogin}
              onSetupAdmin={handleSetupAdmin}
              onAdminUnlocked={() => setAdminUnlocked(true)}
              onSaveStaff={async (data, id) => {
                await saveStaff(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'إطار', data.fullName, data.specialty);
                await reloadAll();
              }}
              onArchiveStaff={async (id, reason) => {
                const target = staff.find((s) => s.id === id);
                await archiveStaff(id, reason);
                await logAudit('أرشفة', 'إطار', target?.fullName || `#${id}`, reason);
                await reloadAll();
              }}
              onRestoreStaff={async (id) => {
                const target = staff.find((s) => s.id === id);
                await restoreStaff(id);
                await logAudit('استعادة', 'إطار', target?.fullName || `#${id}`, 'استعادة من الأرشيف');
                await reloadAll();
              }}
              onSavePlan={async (data, id) => {
                await saveWeeklyPlan(data, id);
                await reloadAll();
              }}
              onDeletePlan={async (id) => {
                await deleteWeeklyPlan(id);
                await reloadAll();
              }}
              onSaveMeetingSchedule={async (data) => {
                await saveMeetingSchedule(data);
                await reloadAll();
              }}
            />
          )}

          {route === 'finance' && (
            <FinancialPage
              settings={settings}
              receipts={receipts}
              transactions={financialTransactions}
              onSave={async (data, id) => {
                await saveReceipt(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'إشهاد مالي', data.beneficiaryName, `${data.amount} درهم`);
                await reloadAll();
              }}
              onDelete={async (id) => {
                await deleteReceipt(id);
                await logAudit('حذف', 'إشهاد مالي', `#${id}`);
                await reloadAll();
              }}
              onSaveTransaction={async (data, id) => {
                await saveFinancialTransaction(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'عملية مالية', data.title, `${data.amount} درهم`);
                await reloadAll();
              }}
              onDeleteTransaction={async (id) => {
                await deleteFinancialTransaction(id);
                await logAudit('حذف', 'عملية مالية', `#${id}`);
                await reloadAll();
              }}
            />
          )}

          {route === 'registry' && (
            <RegistryArchivePage
              settings={settings}
              correspondence={correspondence}
              legalDocuments={legalDocuments}
              onSaveCorrespondence={async (data, id) => {
                await saveCorrespondenceRecord(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'مراسلة', `${data.regNumber} — ${data.subject}`, data.kind);
                await reloadAll();
              }}
              onDeleteCorrespondence={async (id) => {
                await deleteCorrespondenceRecord(id);
                await logAudit('حذف', 'مراسلة', `#${id}`);
                await reloadAll();
              }}
              onSaveLegalDoc={async (data, id) => {
                await saveLegalDocument(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'وثيقة قانونية', data.title, data.category);
                await reloadAll();
              }}
              onDeleteLegalDoc={async (id) => {
                await deleteLegalDocument(id);
                await logAudit('حذف', 'وثيقة قانونية', `#${id}`);
                await reloadAll();
              }}
            />
          )}

          {route === 'inventory' && (
            <InventoryPage
              settings={settings}
              items={inventoryItems}
              onSaveItem={async (data, id) => {
                await saveInventoryItem(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'جرد وممتلكات', data.name, `الكمية: ${data.quantity}`);
                await reloadAll();
              }}
              onDeleteItem={async (id) => {
                await deleteInventoryItem(id);
                await logAudit('حذف', 'جرد وممتلكات', `#${id}`);
                await reloadAll();
              }}
            />
          )}

          {route === 'attendance' && (
            <AttendanceTrackingPage
              settings={settings}
              beneficiaries={beneficiaries}
              staff={staff}
              records={attendanceRecords}
              logs={followUpLogs}
              adminStatus={adminStatus}
              adminUnlocked={adminUnlocked}
              onVerifyAdminLogin={handleVerifyAdminLogin}
              onSetupAdmin={handleSetupAdmin}
              onAdminUnlocked={() => setAdminUnlocked(true)}
              onSaveBeneficiary={async (data) => {
                const newId = await saveBeneficiary(data);
                await reloadAll();
                return newId;
              }}
              onDeleteBeneficiary={async (id) => {
                await deleteBeneficiary(id);
                await reloadAll();
              }}
              onSaveStaff={async (data) => {
                const newId = await saveStaff(data);
                await reloadAll();
                return newId;
              }}
              onDeleteStaff={async (id) => {
                await deleteStaff(id);
                await reloadAll();
              }}
              onUpsertRecord={async (data) => {
                await upsertAttendanceRecord(data);
                await reloadAll();
              }}
              onBulkMark={async (entries) => {
                await bulkMarkAttendance(entries);
                await reloadAll();
              }}
              onSaveLog={async (data, id) => {
                await saveFollowUpLog(data, id);
                await reloadAll();
              }}
              onDeleteLog={async (id) => {
                await deleteFollowUpLog(id);
                await reloadAll();
              }}
            />
          )}

          {route === 'certificates' && (
            <CertificatesReportsPage
              settings={settings}
              beneficiaries={beneficiaries}
              staff={staff}
              receipts={receipts}
              transactions={financialTransactions}
              writerDocuments={writerDocuments}
              visitMinutes={visitMinutes}
              periodicReports={periodicReports}
              literaryReports={literaryReports}
              attendanceRecords={attendanceRecords}
              issuedCertificates={issuedCertificates}
              onRecordIssuedCertificate={async (cert) => {
                const saved = await recordIssuedCertificate(cert);
                await logAudit('إضافة', 'شهادة صادرة', `${saved.referenceNumber} — ${saved.beneficiaryName}`, saved.docTypeLabel);
                await reloadAll();
                return saved;
              }}
              onDeleteIssuedCertificate={async (id) => {
                await deleteIssuedCertificate(id);
                await logAudit('حذف', 'شهادة صادرة', `#${id}`);
                await reloadAll();
              }}
              onSaveBeneficiary={async (data) => {
                const newId = await saveBeneficiary(data);
                await reloadAll();
                return newId;
              }}
              onDeleteBeneficiary={async (id) => {
                await deleteBeneficiary(id);
                await reloadAll();
              }}
              onSaveReceipt={async (data, id) => {
                await saveReceipt(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'إشهاد مالي', data.beneficiaryName, `${data.amount} درهم`);
                await reloadAll();
              }}
              onDeleteReceipt={async (id) => {
                await deleteReceipt(id);
                await logAudit('حذف', 'إشهاد مالي', `#${id}`);
                await reloadAll();
              }}
              onSaveMinute={async (data, id) => {
                await saveVisitMinute(data, id);
                await reloadAll();
              }}
              onDeleteMinute={async (id) => {
                await deleteVisitMinute(id);
                await reloadAll();
              }}
              onSaveReport={async (data, id) => {
                await savePeriodicReport(data, id);
                await reloadAll();
              }}
              onDeleteReport={async (id) => {
                await deletePeriodicReport(id);
                await reloadAll();
              }}
              onSaveLiteraryReport={async (data, id) => {
                const savedId = await saveLiteraryReport(data, id);
                await reloadAll();
                return savedId;
              }}
              onDeleteLiteraryReport={async (id) => {
                await deleteLiteraryReport(id);
                await reloadAll();
              }}
              onSaveTransaction={async (data, id) => {
                await saveFinancialTransaction(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'عملية مالية', data.title, `${data.amount} درهم`);
                await reloadAll();
              }}
              onDeleteTransaction={async (id) => {
                await deleteFinancialTransaction(id);
                await logAudit('حذف', 'عملية مالية', `#${id}`);
                await reloadAll();
              }}
              onSaveWriterDocument={async (data, id) => {
                const savedId = await saveWriterDocument(data, id);
                await reloadAll();
                return savedId;
              }}
              onDeleteWriterDocument={async (id) => {
                await deleteWriterDocument(id);
                await reloadAll();
              }}
            />
          )}

          {route === 'education' && (
            <AssessmentsPage
              settings={settings}
              beneficiaries={beneficiaries}
              staff={staff}
              assessments={assessments}
              projects={projects}
              weeklyPlans={weeklyPlans}
              meetingSchedule={meetingSchedule}
              onSaveBeneficiary={async (data) => {
                const newId = await saveBeneficiary(data);
                await reloadAll();
                return newId;
              }}
              onDeleteBeneficiary={async (id) => {
                await deleteBeneficiary(id);
                await reloadAll();
              }}
              onSaveAssessment={async (data, id) => {
                await saveSkillAssessment(data, id);
                await reloadAll();
              }}
              onDeleteAssessment={async (id) => {
                await deleteSkillAssessment(id);
                await reloadAll();
              }}
              onSaveProject={async (data, id) => {
                await saveIndividualProject(data, id);
                await reloadAll();
              }}
              onDeleteProject={async (id) => {
                await deleteIndividualProject(id);
                await reloadAll();
              }}
              onSavePlan={async (data, id) => {
                await saveWeeklyPlan(data, id);
                await reloadAll();
              }}
              onDeletePlan={async (id) => {
                await deleteWeeklyPlan(id);
                await reloadAll();
              }}
              onSaveMeetingSchedule={async (data) => {
                await saveMeetingSchedule(data);
                await reloadAll();
              }}
            />
          )}

          {route === 'finance' && (
            <FinancialPage
              settings={settings}
              receipts={receipts}
              transactions={financialTransactions}
              onSave={async (data, id) => {
                await saveReceipt(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'إشهاد مالي', data.beneficiaryName, `${data.amount} درهم`);
                await reloadAll();
              }}
              onDelete={async (id) => {
                await deleteReceipt(id);
                await logAudit('حذف', 'إشهاد مالي', `#${id}`);
                await reloadAll();
              }}
              onSaveTransaction={async (data, id) => {
                await saveFinancialTransaction(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'عملية مالية', data.title, `${data.amount} درهم`);
                await reloadAll();
              }}
              onDeleteTransaction={async (id) => {
                await deleteFinancialTransaction(id);
                await logAudit('حذف', 'عملية مالية', `#${id}`);
                await reloadAll();
              }}
            />
          )}

          {route === 'registry' && (
            <RegistryArchivePage
              settings={settings}
              correspondence={correspondence}
              legalDocuments={legalDocuments}
              onSaveCorrespondence={async (data, id) => {
                await saveCorrespondenceRecord(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'مراسلة', `${data.regNumber} — ${data.subject}`, data.kind);
                await reloadAll();
              }}
              onDeleteCorrespondence={async (id) => {
                await deleteCorrespondenceRecord(id);
                await logAudit('حذف', 'مراسلة', `#${id}`);
                await reloadAll();
              }}
              onSaveLegalDoc={async (data, id) => {
                await saveLegalDocument(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'وثيقة قانونية', data.title, data.category);
                await reloadAll();
              }}
              onDeleteLegalDoc={async (id) => {
                await deleteLegalDocument(id);
                await logAudit('حذف', 'وثيقة قانونية', `#${id}`);
                await reloadAll();
              }}
            />
          )}

          {route === 'inventory' && (
            <InventoryPage
              settings={settings}
              items={inventoryItems}
              onSaveItem={async (data, id) => {
                await saveInventoryItem(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'جرد وممتلكات', data.name, `الكمية: ${data.quantity}`);
                await reloadAll();
              }}
              onDeleteItem={async (id) => {
                await deleteInventoryItem(id);
                await logAudit('حذف', 'جرد وممتلكات', `#${id}`);
                await reloadAll();
              }}
            />
          )}

          {route === 'settings' && (
            <SettingsArchivePage
              settings={settings}
              beneficiaries={beneficiaries}
              receipts={receipts}
              visitMinutes={visitMinutes}
              periodicReports={periodicReports}
              weeklyPlans={weeklyPlans}
              adminStatus={adminStatus}
              adminUnlocked={adminUnlocked}
              onVerifyAdminLogin={handleVerifyAdminLogin}
              onSetupAdmin={handleSetupAdmin}
              onAdminUnlocked={() => setAdminUnlocked(true)}
              onAdminLock={() => setAdminUnlocked(false)}
              onChangeAdminPassword={async (curr, newUser, newPass) => {
                const next = await changeAdminPassword(curr, newUser, newPass);
                setAdminStatus(next);
              }}
              onUpdateAdminZones={async (zones) => {
                const next = await updateAdminProtectedZones(zones);
                setAdminStatus(next);
              }}
              onSaveSettings={async (data) => {
                await updateSettings(data);
                await logAudit('تعديل', 'الإعدادات', 'إعدادات الجمعية والمركز', data.schoolYear);
                await reloadAll();
              }}
              onReloadAll={reloadAll}
              onNavigate={navigate}
              appUsers={appUsers}
              auditLogs={auditLogs}
              onSaveAppUser={async (data, id) => {
                await saveAppUser(data, id);
                await logAudit(id ? 'تعديل' : 'إضافة', 'مستخدم', data.fullName, data.role);
                await reloadAll();
              }}
              onDeleteAppUser={async (id) => {
                await deleteAppUser(id);
                await logAudit('حذف', 'مستخدم', `#${id}`);
                await reloadAll();
              }}
            />
          )}
        </main>
      </div>

      <Modal
        isOpen={Boolean(userSwitchTarget)}
        onClose={() => setUserSwitchTarget(null)}
        title="تأكيد رمز الدخول (PIN)"
        maxWidth="max-w-sm"
      >
        {userSwitchTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (userSwitchPin.trim() !== userSwitchTarget.pinCode) {
                setUserSwitchError('رمز PIN غير صحيح');
                return;
              }
              setCurrentUserId(userSwitchTarget.id);
              const nextAllowed = ROLE_ALLOWED_ROUTES[userSwitchTarget.role];
              if (!nextAllowed.includes(route)) {
                setRoute('dashboard');
              }
              setUserSwitchTarget(null);
            }}
            className="space-y-4"
          >
            <p className="text-xs text-[#52606D]">
              أدخل رمز PIN الخاص بالحساب <strong className="text-[#102A43]">{userSwitchTarget.fullName}</strong> ({userSwitchTarget.role}):
            </p>
            <input
              type="password"
              dir="ltr"
              autoFocus
              value={userSwitchPin}
              onChange={(e) => {
                setUserSwitchPin(e.target.value);
                setUserSwitchError('');
              }}
              placeholder="••••"
              className="w-full px-3 py-2 text-center font-mono-num text-sm border border-[#DCE3EC] rounded-lg"
            />
            {userSwitchError && <p className="text-xs text-rose-700 font-medium">{userSwitchError}</p>}
            <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3EC]">
              <button
                type="button"
                onClick={() => setUserSwitchTarget(null)}
                className="px-3.5 py-1.5 text-xs border border-[#DCE3EC] rounded-lg cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F766E] rounded-lg cursor-pointer"
              >
                دخول
              </button>
            </div>
          </form>
        )}
      </Modal>

      <SmartAssistantModal
        isOpen={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        settings={settings}
        beneficiaries={beneficiaries}
        staff={staff}
        receipts={receipts}
        transactions={financialTransactions}
        attendanceRecords={attendanceRecords}
        projects={projects}
      />
    </div>
  );
}
