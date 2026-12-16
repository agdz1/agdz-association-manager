import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FolderOpen,
  HardDriveDownload,
  History,
  KeyRound,
  Laptop,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserCog,
} from 'lucide-react';
import { saveAs } from 'file-saver';
import {
  DEFAULT_ADMIN_ZONES,
  ROLE_ALLOWED_ROUTES,
  type AdminConfigStatus,
  type AdminProtectedZones,
  type AppRoute,
  type AppUser,
  type AssociationSettings,
  type AuditLogEntry,
  type Beneficiary,
  type FinancialReceipt,
  type PeriodicReport,
  type UserRole,
  type VisitMinute,
  type WeeklyPlan,
} from '../types';
import {
  DEFAULT_LOGO_PATH,
  exportArchiveJson,
  exportJsonBackup,
  exportSqliteBinary,
  importArchiveJson,
  importJsonBackup,
  importSqliteBinary,
  resetDatabaseToSeed,
  type JsonBackupPayload,
} from '../db/sqliteDb';
import { AdminGate } from '../components/AdminGate';
import { formatDateAr, formatMoney } from '../utils/tafqeet';

interface SettingsArchivePageProps {
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
  receipts: FinancialReceipt[];
  visitMinutes: VisitMinute[];
  periodicReports: PeriodicReport[];
  weeklyPlans: WeeklyPlan[];
  adminStatus: AdminConfigStatus;
  adminUnlocked: boolean;
  onVerifyAdminLogin: (username: string, password: string) => Promise<boolean>;
  onSetupAdmin: (username: string, password: string, zones: AdminProtectedZones) => Promise<void>;
  onAdminUnlocked: () => void;
  onAdminLock: () => void;
  onChangeAdminPassword: (currentPassword: string, newUsername: string, newPassword: string) => Promise<void>;
  onUpdateAdminZones: (zones: AdminProtectedZones) => Promise<void>;
  onSaveSettings: (data: Omit<AssociationSettings, 'id' | 'updatedAt'>) => Promise<void>;
  onReloadAll: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  appUsers: AppUser[];
  auditLogs: AuditLogEntry[];
  onSaveAppUser: (data: Omit<AppUser, 'id'>, id?: number) => Promise<void>;
  onDeleteAppUser: (id: number) => Promise<void>;
}

export const SettingsArchivePage: React.FC<SettingsArchivePageProps> = ({
  settings,
  beneficiaries,
  receipts,
  visitMinutes,
  periodicReports,
  weeklyPlans,
  adminStatus,
  adminUnlocked,
  onVerifyAdminLogin,
  onSetupAdmin,
  onAdminUnlocked,
  onAdminLock,
  onChangeAdminPassword,
  onUpdateAdminZones,
  onSaveSettings,
  onReloadAll,
  onNavigate,
  appUsers,
  auditLogs,
  onSaveAppUser,
  onDeleteAppUser,
}) => {
  const [form, setForm] = useState<Omit<AssociationSettings, 'id' | 'updatedAt'>>({
    associationNameAr: settings.associationNameAr,
    associationNameFr: settings.associationNameFr,
    centerNameAr: settings.centerNameAr,
    centerNameFr: settings.centerNameFr,
    city: settings.city,
    region: settings.region,
    province: settings.province,
    address: settings.address,
    schoolYear: settings.schoolYear,
    presidentName: settings.presidentName,
    directorName: settings.directorName,
    psychologistName: settings.psychologistName,
    phone: settings.phone,
    email: settings.email,
    logoUrl: settings.logoUrl,
    archiveFolderPath: settings.archiveFolderPath || '',
  });

  const [archiveQuery, setArchiveQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // RBAC Users & Audit Log state
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('الكاتب الإداري');
  const [newUserPin, setNewUserPin] = useState('');
  const [auditSearch, setAuditSearch] = useState('');

  // Admin setup / password management state
  const [setupUser, setSetupUser] = useState(adminStatus.username || 'admin');
  const [setupPass, setSetupPass] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [zonesDraft, setZonesDraft] = useState<AdminProtectedZones>(
    adminStatus.protectedZones || DEFAULT_ADMIN_ZONES
  );
  const [currPass, setCurrPass] = useState('');
  const [newUser, setNewUser] = useState(adminStatus.username || 'admin');
  const [newPass, setNewPass] = useState('');
  const [confirmNewPass, setConfirmNewPass] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);

  const sqliteInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const archiveResults = useMemo(() => {
    const q = archiveQuery.trim().toLowerCase();
    if (!q) return [];
    const items: Array<{ type: string; title: string; subtitle: string; route: AppRoute }> = [];

    beneficiaries.forEach((b) => {
      if (
        b.fullName.toLowerCase().includes(q) ||
        b.guardianName.toLowerCase().includes(q) ||
        b.guardianCin.toLowerCase().includes(q)
      ) {
        items.push({ type: 'مستفيد', title: b.fullName, subtitle: `ولي الأمر: ${b.guardianName} · CIN: ${b.guardianCin}`, route: 'beneficiaries' });
      }
    });

    receipts.forEach((r) => {
      if (
        r.beneficiaryName.toLowerCase().includes(q) ||
        r.receiptNumber.toLowerCase().includes(q) ||
        r.checkNumber.toLowerCase().includes(q) ||
        r.purpose.toLowerCase().includes(q)
      ) {
        items.push({ type: 'إشهاد مالي', title: `${r.receiptNumber} — ${r.beneficiaryName}`, subtitle: `${formatMoney(r.amount)} درهم · ${formatDateAr(r.receiptDate)}`, route: 'certificates' });
      }
    });

    visitMinutes.forEach((v) => {
      if (v.minuteNumber.toLowerCase().includes(q) || v.observations.toLowerCase().includes(q)) {
        items.push({ type: 'محضر زيارة', title: `محضر رقم ${v.minuteNumber}`, subtitle: formatDateAr(v.visitDate), route: 'certificates' });
      }
    });

    periodicReports.forEach((p) => {
      if (p.cycle.toLowerCase().includes(q) || p.monthsCovered.toLowerCase().includes(q)) {
        items.push({ type: 'تقرير دوري', title: `تقرير ${p.cycle}`, subtitle: p.monthsCovered, route: 'certificates' });
      }
    });

    weeklyPlans.forEach((w) => {
      if (w.weekNumber.toLowerCase().includes(q) || w.specialty.toLowerCase().includes(q)) {
        items.push({ type: 'جذاذة أسبوعية', title: `الأسبوع ${w.weekNumber} — ${w.specialty}`, subtitle: w.schoolYear, route: 'education' });
      }
    });

    return items;
  }, [archiveQuery, beneficiaries, receipts, visitMinutes, periodicReports, weeklyPlans]);

  const handleLogoUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, logoUrl: reader.result as string }));
        notify('ok', 'تم تحميل الشعار الجديد — اضغط على «حفظ الإعدادات الرسمية» لاعتماده في كل المطبوعات.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportSqlite = async () => {
    try {
      const bytes = await exportSqliteBinary();
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      saveAs(new Blob([buffer], { type: 'application/x-sqlite3' }), `agdz_database_backup_${new Date().toISOString().slice(0, 10)}.sqlite`);
      notify('ok', 'تم تنزيل نسخة احتياطية كاملة من قاعدة البيانات SQLite بنجاح.');
    } catch {
      notify('err', 'تعذر إنشاء النسخة الاحتياطية.');
    }
  };

  const handleExportJson = async () => {
    try {
      const payload = await exportJsonBackup();
      saveAs(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }), `agdz_backup_${new Date().toISOString().slice(0, 10)}.json`);
      notify('ok', 'تم تصدير النسخة الاحتياطية بصيغة JSON بنجاح.');
    } catch {
      notify('err', 'تعذر تصدير ملف JSON.');
    }
  };

  const handleImportSqlite = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      await importSqliteBinary(new Uint8Array(buf));
      await onReloadAll();
      notify('ok', 'تمت استعادة قاعدة البيانات SQLite بنجاح.');
    } catch {
      notify('err', 'الملف المحدد ليس قاعدة بيانات SQLite صالحة.');
    }
  };

  const handleImportJson = async (file: File) => {
    try {
      const payload = JSON.parse(await file.text()) as JsonBackupPayload;
      await importJsonBackup(payload);
      await onReloadAll();
      notify('ok', 'تمت استعادة البيانات من ملف JSON بنجاح.');
    } catch {
      notify('err', 'تعذر قراءة ملف النسخة الاحتياطية JSON.');
    }
  };

  const isSettingsLocked =
    adminStatus.isConfigured && adminStatus.protectedZones.settingsControl && !adminUnlocked;

  const handleFirstAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (setupPass.length < 6) {
      notify('err', 'كلمة المرور يجب أن تتكون من 6 أحرف أو أرقام على الأقل.');
      return;
    }
    if (setupPass !== setupConfirm) {
      notify('err', 'كلمتا المرور غير متطابقتين.');
      return;
    }
    setAdminBusy(true);
    try {
      await onSetupAdmin(setupUser.trim() || 'admin', setupPass, zonesDraft);
      setSetupPass('');
      setSetupConfirm('');
      onAdminUnlocked();
      notify('ok', 'تم إنشاء حساب المشرف وتفعيل الحماية بنجاح.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'تعذر إعداد حساب المشرف.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 6) {
      notify('err', 'كلمة المرور الجديدة يجب أن تتكون من 6 أحرف على الأقل.');
      return;
    }
    if (newPass !== confirmNewPass) {
      notify('err', 'كلمتا المرور الجديدتان غير متطابقتين.');
      return;
    }
    setAdminBusy(true);
    try {
      await onChangeAdminPassword(currPass, newUser.trim() || adminStatus.username, newPass);
      setCurrPass('');
      setNewPass('');
      setConfirmNewPass('');
      notify('ok', 'تم تحديث اسم المشرف وكلمة المرور بنجاح.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'تعذر تحديث كلمة المرور.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleToggleZone = async (key: keyof AdminProtectedZones, val: boolean) => {
    const next = { ...adminStatus.protectedZones, [key]: val };
    setZonesDraft(next);
    if (!adminStatus.isConfigured) return;
    try {
      await onUpdateAdminZones(next);
      notify('ok', 'تم تحديث صلاحيات الحماية بنجاح.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'تعذر تحديث جوانب الضبط المحمية.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#DCE3EC] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#102A43]">
            الإعدادات، الأمان، الأرشيف، والنسخة المحمولة (EXE)
          </h1>
          <p className="text-sm text-[#52606D] mt-1">
            البحث الشامل، إدارة كلمة مرور المشرف، تعديل الترويسة والشعار الرسمي، والنسخ الاحتياطي SQLite
          </p>
        </div>
        {adminStatus.isConfigured && adminUnlocked && (
          <button
            type="button"
            onClick={onAdminLock}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#102A43] text-white text-xs font-medium rounded-lg cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>قفل وضع المشرف الآن</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-lg text-sm border ${
            feedback.type === 'ok'
              ? 'bg-[#E6F4F1] border-[#0F766E]/30 text-[#0F766E]'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {isSettingsLocked ? (
        <AdminGate
          zoneLabel="الإعدادات، الأمان، والنسخ الاحتياطي"
          description="تعديل الإعدادات العامة، إدارة كلمات المرور، واستعادة أو حذف قاعدة البيانات محمية بكلمة مرور المشرف."
          adminStatus={adminStatus}
          adminUnlocked={adminUnlocked}
          onVerifyLogin={onVerifyAdminLogin}
          onSetupAdmin={onSetupAdmin}
          onUnlocked={onAdminUnlocked}
        >
          <div />
        </AdminGate>
      ) : (
        <>

      {/* Global Search */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-5">
        <h2 className="font-display font-bold text-base text-[#102A43] mb-3">البحث السريع في الأرشيف الشامل</h2>
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={archiveQuery}
            onChange={(e) => setArchiveQuery(e.target.value)}
            placeholder="ابحث عن طفل، رقم بطاقة وطنية، رقم شيك، مورد، محضر زيارة، تقرير أو جذاذة..."
            className="w-full pr-10 pl-4 py-2.5 text-sm bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
          />
        </div>
        {archiveQuery.trim() && (
          <div className="mt-3 divide-y divide-[#EEF2F6] border border-[#DCE3EC] rounded-lg overflow-hidden">
            {archiveResults.length === 0 ? (
              <p className="p-4 text-sm text-[#52606D] text-center">لا توجد نتائج مطابقة.</p>
            ) : (
              archiveResults.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className="w-full text-right px-4 py-3 hover:bg-[#F8FAFC] flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <span className="text-xs font-medium text-[#0F766E]">{item.type}</span>
                    <p className="text-sm font-semibold text-[#102A43]">{item.title}</p>
                    <p className="text-xs text-[#52606D]">{item.subtitle}</p>
                  </div>
                  <span className="text-xs text-[#1A3A5C] whitespace-nowrap">فتح ←</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Association Settings */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#DCE3EC] mb-5">
          <div>
            <h2 className="font-display font-bold text-base text-[#102A43]">الإعدادات العامة والشعار الرسمي</h2>
            <p className="text-xs text-[#52606D] mt-0.5">يمكنك رفع ملف الشعار الأصلي (PNG/JPG) ليظهر في الترويسة وجميع المطبوعات</p>
          </div>
          <div className="flex items-center gap-3">
            {form.logoUrl && (
              <img src={form.logoUrl} alt="شعار الجمعية" referrerPolicy="no-referrer" className="w-12 h-12 rounded-full object-contain border border-[#DCE3EC] bg-white" />
            )}
            <button type="button" onClick={() => logoInputRef.current?.click()} className="px-3 py-1.5 text-xs font-medium bg-[#F8FAFC] border border-[#DCE3EC] hover:bg-slate-100 rounded-lg cursor-pointer">
              رفع / تغيير الشعار
            </button>
            {form.logoUrl !== DEFAULT_LOGO_PATH && (
              <button
                type="button"
                onClick={() => {
                  setForm((prev) => ({ ...prev, logoUrl: DEFAULT_LOGO_PATH }));
                  notify('ok', 'تم استعادة الشعار الافتراضي للجمعية — اضغط «حفظ الإعدادات الرسمية» لاعتماده.');
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-[#0F766E] bg-[#E6F4F1] hover:bg-[#D1EDE7] rounded-lg cursor-pointer"
              >
                استعادة الافتراضي
              </button>
            )}
            <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleLogoUpload(e.target.files[0])} />
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              await onSaveSettings(form);
              notify('ok', 'تم حفظ إعدادات الجمعية بنجاح في قاعدة البيانات.');
            } finally {
              setSaving(false);
            }
          }}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">اسم الجمعية (بالعربية)</label>
            <input type="text" value={form.associationNameAr} onChange={(e) => setForm({ ...form, associationNameAr: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">اسم الجمعية (بالفرنسية)</label>
            <input type="text" dir="ltr" value={form.associationNameFr} onChange={(e) => setForm({ ...form, associationNameFr: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg text-left" />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">اسم المركز (بالعربية)</label>
            <input type="text" value={form.centerNameAr} onChange={(e) => setForm({ ...form, centerNameAr: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">اسم المركز (بالفرنسية)</label>
            <input type="text" dir="ltr" value={form.centerNameFr} onChange={(e) => setForm({ ...form, centerNameFr: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg text-left" />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">الجهة</label>
            <input type="text" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">الإقليم / المدينة</label>
            <div className="grid grid-cols-2 gap-2">
              <input type="text" value={form.province} onChange={(e) => setForm({ ...form, province: e.target.value })} placeholder="إقليم زاكورة" className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
              <input type="text" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="أكدز" className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">اسم رئيسة الجمعية</label>
            <input type="text" value={form.presidentName} onChange={(e) => setForm({ ...form, presidentName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">اسم مدير المركز</label>
            <input type="text" value={form.directorName} onChange={(e) => setForm({ ...form, directorName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">الأخصائي النفسي (تقييم المهارات)</label>
            <input type="text" value={form.psychologistName} onChange={(e) => setForm({ ...form, psychologistName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">الموسم الدراسي الحالي</label>
            <input type="text" dir="ltr" value={form.schoolYear} onChange={(e) => setForm({ ...form, schoolYear: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left" />
          </div>
          <div className="md:col-span-2 flex justify-end pt-3 border-t border-[#DCE3EC]">
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg cursor-pointer">
              <Save className="w-4 h-4" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ الإعدادات الرسمية'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Admin Security & Access Control */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EEF2F6]">
          <div className="flex items-center gap-2.5">
            {adminStatus.isConfigured ? (
              <ShieldCheck className="w-5 h-5 text-[#0F766E]" />
            ) : (
              <KeyRound className="w-5 h-5 text-[#102A43]" />
            )}
            <div>
              <h2 className="font-display font-bold text-base text-[#102A43]">
                الأمان وحساب المشرف (Admin)
              </h2>
              <p className="text-xs text-[#52606D]">
                تشفير محلي PBKDF2-SHA256 داخل SQLite لحماية فضاء المدير، مسك الغياب، تدبير الأطر، والإعدادات
              </p>
            </div>
          </div>
          {adminStatus.isConfigured && (
            <span className="text-xs font-medium text-[#0F766E] bg-[#E6F4F1] px-2.5 py-1 rounded-md">
              الحساب النشط: {adminStatus.username}
            </span>
          )}
        </div>

        {!adminStatus.isConfigured ? (
          <form onSubmit={handleFirstAdminSetup} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#102A43] mb-1">اسم المشرف (Admin)</label>
                <input
                  type="text"
                  required
                  value={setupUser}
                  onChange={(e) => setSetupUser(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#102A43] mb-1">كلمة المرور (6+ خانات)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={setupPass}
                  onChange={(e) => setSetupPass(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#102A43] mb-1">تأكيد كلمة المرور</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg p-3.5 text-xs">
              {([
                { key: 'directorSpace', label: 'فضاء مدير المركز' },
                { key: 'attendanceControl', label: 'مسك وضبط الغياب وفضاء الأطر' },
                { key: 'staffManagement', label: 'تدبير الأطر و CNSS' },
                { key: 'settingsControl', label: 'الإعدادات والأمان والنسخ الاحتياطي' },
              ] as const).map((z) => (
                <label key={z.key} className="flex items-center gap-2 cursor-pointer text-[#102A43]">
                  <input
                    type="checkbox"
                    checked={zonesDraft[z.key]}
                    onChange={(e) => setZonesDraft({ ...zonesDraft, [z.key]: e.target.checked })}
                    className="w-4 h-4 accent-[#0F766E]"
                  />
                  <span>{z.label}</span>
                </label>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={adminBusy}
                className="inline-flex items-center gap-2 px-5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{adminBusy ? 'جاري التفعيل...' : 'إنشاء كلمة مرور المشرف وتفعيل الحماية'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg p-4 space-y-2.5">
              <p className="text-xs font-bold text-[#102A43]">جوانب الضبط المحمية بكلمة المرور:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                {([
                  { key: 'directorSpace', label: 'فضاء مدير المركز' },
                  { key: 'attendanceControl', label: 'مسك وضبط الغياب وفضاء الأطر' },
                  { key: 'staffManagement', label: 'تدبير الأطر و CNSS' },
                  { key: 'settingsControl', label: 'الإعدادات والأمان والنسخ الاحتياطي' },
                ] as const).map((z) => (
                  <label key={z.key} className="flex items-center gap-2 cursor-pointer text-[#102A43]">
                    <input
                      type="checkbox"
                      checked={adminStatus.protectedZones[z.key]}
                      onChange={(e) => handleToggleZone(z.key, e.target.checked)}
                      className="w-4 h-4 accent-[#0F766E]"
                    />
                    <span>{z.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <form onSubmit={handlePasswordUpdate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end pt-2 border-t border-[#EEF2F6]">
              <div>
                <label className="block text-xs font-medium text-[#102A43] mb-1">كلمة المرور الحالية *</label>
                <input
                  type="password"
                  required
                  value={currPass}
                  onChange={(e) => setCurrPass(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#102A43] mb-1">اسم المشرف الجديد</label>
                <input
                  type="text"
                  required
                  value={newUser}
                  onChange={(e) => setNewUser(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#102A43] mb-1">كلمة المرور الجديدة *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#102A43] mb-1">تأكيد الجديدة *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmNewPass}
                  onChange={(e) => setConfirmNewPass(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                <button
                  type="submit"
                  disabled={adminBusy}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{adminBusy ? 'جاري التحديث...' : 'تغيير كلمة مرور المشرف'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Independent Archive Folder Card */}
      <div className="bg-white border-2 border-[#0F766E]/30 rounded-xl p-6">
        <div className="flex items-center gap-2.5 mb-2">
          <HardDriveDownload className="w-5 h-5 text-[#0F766E]" />
          <h2 className="font-display font-bold text-base text-[#102A43]">
            الأرشفة المستقلة في مجلد محدد (لحماية المعطيات من أي عطب)
          </h2>
        </div>
        <p className="text-sm text-[#52606D] mb-4">
          حدد مجلداً مستقلاً على حاسوبك أو مفتاح USB ليتم حفظ نسخة أرشيفية كاملة (تضم المستفيدين بصورهم، المالية، التقارير الأدبية بصورها، والكاتب) والرجوع إليها في أي وقت.
        </p>

        <div className="flex flex-wrap items-center gap-2.5 mb-4">
          <div className="flex-1 min-w-[240px] px-3 py-2 bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg text-xs font-mono-num text-[#102A43]" dir="ltr">
            {form.archiveFolderPath || 'لم يتم تحديد مجلد بعد (اضغط اختيار المجلد)'}
          </div>
          <button
            type="button"
            onClick={async () => {
              if (window.desktopInfo?.chooseArchiveDir) {
                const res = await window.desktopInfo.chooseArchiveDir();
                if (!res.canceled && res.path) {
                  const next = { ...form, archiveFolderPath: res.path };
                  setForm(next);
                  await onSaveSettings(next);
                  notify('ok', `تم تحديد مجلد الأرشفة المستقل: ${res.path}`);
                }
              } else {
                notify('err', 'اختيار المجلد المباشر متاح في نسخة سطح المكتب (.exe). يمكنك تنزيل ملف الأرشيف يدوياً أدناه.');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#102A43] text-white text-xs font-bold rounded-lg cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            <span>تحديد مكان المجلد</span>
          </button>
          {form.archiveFolderPath && window.desktopInfo?.openArchiveDir && (
            <button
              type="button"
              onClick={() => window.desktopInfo?.openArchiveDir?.(form.archiveFolderPath || '')}
              className="px-3 py-2 border border-[#DCE3EC] text-[#102A43] text-xs font-medium rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
            >
              فتح المجلد
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={async () => {
              try {
                const json = await exportArchiveJson();
                if (window.desktopInfo?.writeArchiveSnapshot && form.archiveFolderPath) {
                  const res = await window.desktopInfo.writeArchiveSnapshot(form.archiveFolderPath, json);
                  if (res.success) {
                    notify('ok', `تمت الأرشفة الشاملة بنجاح في: ${res.mainFile}`);
                  } else {
                    notify('err', res.error || 'تعذر الحفظ في المجلد');
                  }
                } else {
                  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
                  saveAs(blob, `agdz_archive_${new Date().toISOString().slice(0, 10)}.json`);
                  notify('ok', 'تم تنزيل ملف الأرشيف المستقل بنجاح.');
                }
              } catch (err) {
                notify('err', err instanceof Error ? err.message : 'فشلت عملية الأرشفة.');
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>أرشفة شاملة الآن في الملف المستقل</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              try {
                if (window.desktopInfo?.readArchiveSnapshot) {
                  const res = await window.desktopInfo.readArchiveSnapshot(form.archiveFolderPath);
                  if (res.canceled) return;
                  if (res.success && res.content) {
                    await importArchiveJson(res.content);
                    await onReloadAll();
                    notify('ok', `تمت استعادة البيانات من الأرشيف المستقل: ${res.filePath}`);
                  } else {
                    notify('err', res.error || 'تعذر قراءة ملف الأرشيف.');
                  }
                } else {
                  jsonInputRef.current?.click();
                }
              } catch (err) {
                notify('err', err instanceof Error ? err.message : 'تعذر استعادة الأرشيف.');
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#E6F4F1] text-[#0F766E] text-xs font-bold rounded-lg cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>استعادة من الأرشيف المستقل</span>
          </button>
        </div>
      </div>

      {/* Backup & Restore */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-6">
        <div className="flex items-center gap-2.5 mb-2">
          <Database className="w-5 h-5 text-[#102A43]" />
          <h2 className="font-display font-bold text-base text-[#102A43]">النسخ الاحتياطي واستعادة قاعدة البيانات (SQLite)</h2>
        </div>
        <p className="text-sm text-[#52606D] mb-4">جميع البيانات محفوظة محلياً دون اتصال بالإنترنت.</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={handleExportSqlite} className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#102A43] text-white text-sm font-medium rounded-lg cursor-pointer">
            <Download className="w-4 h-4" />
            <span>تنزيل SQLite (.sqlite)</span>
          </button>
          <button type="button" onClick={handleExportJson} className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#DCE3EC] text-[#102A43] text-sm font-medium rounded-lg cursor-pointer">
            <Download className="w-4 h-4 text-[#0F766E]" />
            <span>تصدير JSON</span>
          </button>
          <button type="button" onClick={() => sqliteInputRef.current?.click()} className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#E6F4F1] text-[#0F766E] text-sm font-medium rounded-lg cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>استعادة SQLite</span>
          </button>
          <button type="button" onClick={() => jsonInputRef.current?.click()} className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#DCE3EC] text-[#102A43] text-sm font-medium rounded-lg cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>استعادة JSON</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await resetDatabaseToSeed();
              await onReloadAll();
              notify('ok', 'تمت إعادة التهيئة بالبيانات التجريبية.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-rose-200 text-rose-700 text-sm font-medium rounded-lg cursor-pointer mr-auto"
          >
            <RotateCcw className="w-4 h-4" />
            <span>إعادة البيانات التجريبية</span>
          </button>
          <input ref={sqliteInputRef} type="file" accept=".sqlite,.db" className="hidden" onChange={(e) => e.target.files?.[0] && handleImportSqlite(e.target.files[0])} />
          <input ref={jsonInputRef} type="file" accept=".json" className="hidden" onChange={(e) => e.target.files?.[0] && handleImportJson(e.target.files[0])} />
        </div>
      </div>

      {/* Desktop Portable & EXE Packaging Card */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-6">
        <div className="flex items-center gap-2.5 mb-2">
          <Laptop className="w-5 h-5 text-[#0F766E]" />
          <h2 className="font-display font-bold text-base text-[#102A43]">
            تصدير نسخة سطح المكتب: محمولة (Portable) ومُثبّت Windows (.exe)
          </h2>
        </div>
        <p className="text-sm text-[#52606D] mb-4">
          تم تجهيز ملفات <strong>Electron</strong> و<strong>electron-builder.json</strong> وملف التعليمات <strong>README-DESKTOP.md</strong> داخل المشروع. لبناء ملفات Windows على جهازك:
        </p>
        <div dir="ltr" className="bg-[#0B1B2B] text-slate-100 rounded-lg p-4 font-mono-num text-xs leading-6 overflow-x-auto text-left">
          <div>npm install</div>
          <div>npm install -D electron electron-builder</div>
          <div className="text-emerald-300 mt-1"># لبناء النسخة المحمولة (Portable .exe) والمُثبّت (Setup .exe) معاً:</div>
          <div>npm run desktop:build:win</div>
        </div>
        <p className="text-xs text-[#52606D] mt-3">
          ستجد الناتج داخل مجلد <span className="font-mono-num font-semibold">release/</span> بصيغتي: <span className="font-mono-num">Agdz-Association-Setup-0.0.0.exe</span> (تثبيت كامل) و<span className="font-mono-num">Agdz-Association-Portable-0.0.0.exe</span> (تشتغل مباشرة من مفتاح USB دون تثبيت).
        </p>
      </div>

      {/* RBAC Users Management Card */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <UserCog className="w-5 h-5 text-[#0F766E]" />
          <div>
            <h2 className="font-display font-bold text-base text-[#102A43]">
              إدارة المستخدمين والصلاحيات (RBAC)
            </h2>
            <p className="text-xs text-[#52606D]">
              تحديد حسابات الفريق (المدير، الكاتب الإداري، المربية، أمين المال) مع رمز PIN اختياري عند التبديل.
            </p>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newUserName.trim()) return;
            await onSaveAppUser({
              fullName: newUserName.trim(),
              role: newUserRole,
              pinCode: newUserPin.trim(),
              active: true,
            });
            setNewUserName('');
            setNewUserPin('');
            notify('ok', 'تمت إضافة المستخدم بنجاح.');
          }}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-[#F8FAFC] p-3 rounded-lg border border-[#DCE3EC]"
        >
          <input
            type="text"
            required
            placeholder="اسم المستخدم (مثال: سعاد الإدريسي)"
            value={newUserName}
            onChange={(e) => setNewUserName(e.target.value)}
            className="sm:col-span-5 px-3 py-2 text-sm bg-white border border-[#DCE3EC] rounded-lg"
          />
          <select
            value={newUserRole}
            onChange={(e) => setNewUserRole(e.target.value as UserRole)}
            className="sm:col-span-3 px-3 py-2 text-sm bg-white border border-[#DCE3EC] rounded-lg"
          >
            <option value="المدير">المدير (صلاحية كاملة)</option>
            <option value="الكاتب الإداري">الكاتب الإداري (المستفيدون/الغياب/الشهادات)</option>
            <option value="المربية">المربية (التربوية/الغياب فقط)</option>
            <option value="أمين المال">أمين المال (التدبير المالي فقط)</option>
          </select>
          <input
            type="password"
            dir="ltr"
            placeholder="رمز PIN (اختياري)"
            value={newUserPin}
            onChange={(e) => setNewUserPin(e.target.value)}
            className="sm:col-span-2 px-3 py-2 text-sm bg-white border border-[#DCE3EC] rounded-lg font-mono-num"
          />
          <button
            type="submit"
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            إضافة
          </button>
        </form>

        <div className="divide-y divide-[#EEF2F6] border border-[#DCE3EC] rounded-lg overflow-hidden">
          {appUsers.map((u) => (
            <div key={u.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-white">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-sm text-[#102A43]">{u.fullName}</span>
                <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-[#E6F4F1] text-[#0F766E]">
                  {u.role}
                </span>
                <span className="text-xs text-[#64748B]">
                  {u.pinCode ? 'محمي برمز PIN' : 'بدون رمز PIN'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#64748B] font-mono-num">
                  الأقسام المتاحة: {ROLE_ALLOWED_ROUTES[u.role]?.length ?? 0}
                </span>
                {u.role !== 'المدير' && (
                  <button
                    type="button"
                    onClick={() => onDeleteAppUser(u.id)}
                    className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                    title="حذف المستخدم"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Log Card */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-[#102A43]" />
            <div>
              <h2 className="font-display font-bold text-base text-[#102A43]">
                سجل التتبع الإداري (Audit Log)
              </h2>
              <p className="text-xs text-[#52606D]">
                توثيق تلقائي لكل عمليات الإضافة، التعديل، الأرشفة، والاستعادة داخل التطبيق.
              </p>
            </div>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="بحث في سجل التتبع..."
              className="pr-9 pl-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg w-56"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-[#DCE3EC] rounded-lg max-h-96 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8FAFC] text-[#52606D] border-b border-[#DCE3EC] sticky top-0">
              <tr>
                <th className="py-2.5 px-3 text-right font-semibold">التاريخ والوقت</th>
                <th className="py-2.5 px-3 text-right font-semibold">المستخدم / الصفة</th>
                <th className="py-2.5 px-3 text-center font-semibold">نوع العملية</th>
                <th className="py-2.5 px-3 text-right font-semibold">العنصر</th>
                <th className="py-2.5 px-3 text-right font-semibold">التفاصيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6]">
              {auditLogs
                .filter((log) => {
                  const q = auditSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    log.actorName.toLowerCase().includes(q) ||
                    log.entityLabel.toLowerCase().includes(q) ||
                    log.entityType.toLowerCase().includes(q) ||
                    log.actionType.toLowerCase().includes(q) ||
                    (log.details || '').toLowerCase().includes(q)
                  );
                })
                .slice(0, 100)
                .map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2 px-3 font-mono-num text-[#64748B] whitespace-nowrap" dir="ltr">
                      {log.createdAt.replace('T', ' ').slice(0, 16)}
                    </td>
                    <td className="py-2 px-3">
                      <span className="font-semibold text-[#102A43]">{log.actorName}</span>{' '}
                      <span className="text-[#64748B]">({log.actorRole})</span>
                    </td>
                    <td className="py-2 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          log.actionType === 'أرشفة'
                            ? 'bg-amber-50 text-amber-800'
                            : log.actionType === 'استعادة'
                              ? 'bg-emerald-50 text-emerald-800'
                              : log.actionType === 'حذف'
                                ? 'bg-rose-50 text-rose-800'
                                : 'bg-[#EEF2F6] text-[#102A43]'
                        }`}
                      >
                        {log.actionType}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-medium text-[#102A43]">
                      {log.entityType}: {log.entityLabel}
                    </td>
                    <td className="py-2 px-3 text-[#52606D]">{log.details || '—'}</td>
                  </tr>
                ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#64748B]">
                    لا توجد عمليات مسجلة بعد.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
