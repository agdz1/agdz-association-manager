import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Archive, CheckCircle2, FileDown, FileSpreadsheet, Lock, Pencil, Plus, Printer, RotateCcw, Save, Search, Trash2, UserCheck, UserMinus } from 'lucide-react';
import {
  PLAN_DAYS,
  SCHOOL_YEAR_MONTHS,
  STAFF_CATEGORIES,
  STAFF_SPECIALTIES,
  WORK_DAYS,
  type AdminConfigStatus,
  type AdminProtectedZones,
  type AssociationSettings,
  type DaySchedule,
  type MedicalStaff,
  type MeetingSchedule,
  type StaffCategory,
  type StaffContractType,
  type WeeklyPlan,
  type WorkDayKey,
} from '../types';
import { OfficialHeader, OfficialSignatures } from '../components/OfficialHeader';
import { EditableSheet } from '../components/EditableSheet';
import { Modal } from '../components/Modal';
import { AttachmentsPanel } from '../components/AttachmentsPanel';
import { AdminGate } from '../components/AdminGate';
import { exportModel9Docx, exportTimetableDocx, exportWeeklyPlanDocx } from '../utils/docxExport';
import { exportStaffWorkbook } from '../utils/officeExport';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';

interface SchedulePageProps {
  settings: AssociationSettings;
  staff: MedicalStaff[];
  weeklyPlans: WeeklyPlan[];
  meetingSchedule: MeetingSchedule;
  onSaveStaff: (data: Omit<MedicalStaff, 'id'>, id?: number) => Promise<void>;
  onArchiveStaff: (id: number, reason: string) => Promise<void>;
  onRestoreStaff: (id: number) => Promise<void>;
  onSavePlan: (data: Omit<WeeklyPlan, 'id'>, id?: number) => Promise<void>;
  onDeletePlan: (id: number) => Promise<void>;
  onSaveMeetingSchedule: (data: Omit<MeetingSchedule, 'id'>) => Promise<void>;
  adminStatus: AdminConfigStatus;
  adminUnlocked: boolean;
  onVerifyAdminLogin: (username: string, password: string) => Promise<boolean>;
  onSetupAdmin: (username: string, password: string, zones: AdminProtectedZones) => Promise<void>;
  onAdminUnlocked: () => void;
}

const EMPTY_SCHEDULE: Record<WorkDayKey, DaySchedule> = {
  mon: { morning: true, evening: false },
  tue: { morning: true, evening: false },
  wed: { morning: true, evening: false },
  thu: { morning: true, evening: false },
  fri: { morning: true, evening: false },
  sat: { morning: false, evening: false },
};

export const SchedulePage: React.FC<SchedulePageProps> = ({
  settings,
  staff,
  weeklyPlans,
  meetingSchedule,
  onSaveStaff,
  onArchiveStaff,
  onRestoreStaff,
  onSavePlan,
  onDeletePlan,
  onSaveMeetingSchedule,
  adminStatus,
  adminUnlocked,
  onVerifyAdminLogin,
  onSetupAdmin,
  onAdminUnlocked,
}) => {
  const [tab, setTab] = useState<'staff' | 'timetable' | 'model9' | 'spaces' | 'plans' | 'meetings'>('staff');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | StaffCategory>('ALL');
  const [staffSearch, setStaffSearch] = useState('');
  const [selectedPlanId, setSelectedPlanId] = useState<number>(weeklyPlans[0]?.id ?? 0);
  const [selectedSpaceId, setSelectedSpaceId] = useState<number>(0);
  const [spaceNoteDraft, setSpaceNoteDraft] = useState('');
  const [spaceSaveStatus, setSpaceSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportingOffice, setExportingOffice] = useState(false);
  const [viewMode, setViewMode] = useState<'active' | 'archived'>('active');
  const [archiveTarget, setArchiveTarget] = useState<MedicalStaff | null>(null);
  const [archiveReason, setArchiveReason] = useState('مغادرة / انتهاء المهمة');

  const staffManagementLocked = adminStatus.protectedZones.staffManagement && !adminUnlocked;
  const directorSpaceLocked = adminStatus.protectedZones.directorSpace && !adminUnlocked;

  const runOfficeExport = async (fn: () => Promise<void>) => {
    setExportError(null);
    setExportingOffice(true);
    try {
      await fn();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير الملف. يرجى المحاولة مرة أخرى.');
    } finally {
      setExportingOffice(false);
    }
  };

  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<number | undefined>();
  const [staffForm, setStaffForm] = useState<Omit<MedicalStaff, 'id'>>({
    fullName: '',
    specialty: STAFF_SPECIALTIES[0],
    staffCategory: 'طبي وشبه طبي',
    cin: '',
    diploma: '',
    experienceYears: 2,
    cnssDeclared: true,
    cnssReason: '',
    contractType: 'دائم',
    contractEndDate: '',
    phone: '',
    schedule: JSON.parse(JSON.stringify(EMPTY_SCHEDULE)),
    notes: '',
    attachments: [],
  });

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<number | undefined>();
  const [planForm, setPlanForm] = useState<Omit<WeeklyPlan, 'id'>>({
    centerName: settings.centerNameAr,
    schoolYear: settings.schoolYear,
    weekNumber: String(weeklyPlans.length + 1),
    startDate: '',
    endDate: '',
    specialty: 'الترويض النفسي حركي',
    specialistName: staff[0]?.fullName ?? '',
    rows: PLAN_DAYS.map((d) => ({ dayKey: d.key, dayLabel: d.label, session: '', objectives: '' })),
  });

  const activePlan = weeklyPlans.find((p) => p.id === selectedPlanId) ?? weeklyPlans[0] ?? null;

  const activeStaffCount = useMemo(() => staff.filter((s) => !s.isArchived).length, [staff]);
  const archivedStaffCount = useMemo(() => staff.filter((s) => s.isArchived).length, [staff]);

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staff.filter((s) => {
      if (viewMode === 'archived' ? !s.isArchived : s.isArchived) return false;
      if (categoryFilter !== 'ALL' && s.staffCategory !== categoryFilter) return false;
      if (q) {
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.specialty.toLowerCase().includes(q) ||
          (s.cin || '').toLowerCase().includes(q) ||
          (s.phone || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [staff, viewMode, categoryFilter, staffSearch]);

  const spacesRoster = useMemo(() => {
    const activeOnly = staff.filter((s) => !s.isArchived);
    const director = activeOnly.find(
      (s) => s.specialty.includes('مدير') || s.fullName.trim() === settings.directorName.trim(),
    );
    const educators = activeOnly.filter((s) => s.staffCategory === 'تربوي' && s.id !== director?.id);
    const list: Array<{ role: 'director' | 'educator'; roleLabel: string; staff: MedicalStaff }> = [];
    if (director) {
      list.push({ role: 'director', roleLabel: 'فضاء مدير المركز', staff: director });
    }
    educators.forEach((edu) => {
      list.push({ role: 'educator', roleLabel: 'فضاء المربية', staff: edu });
    });
    return list;
  }, [staff, settings.directorName]);

  const activeSpaceItem =
    spacesRoster.find((item) => item.staff.id === selectedSpaceId) ?? spacesRoster[0] ?? null;

  useEffect(() => {
    if (activeSpaceItem) {
      setSpaceNoteDraft(activeSpaceItem.staff.notes || '');
      setSpaceSaveStatus('idle');
    }
  }, [activeSpaceItem?.staff.id, activeSpaceItem?.staff.notes]);

  const countHalfDays = (s: MedicalStaff) =>
    WORK_DAYS.reduce(
      (acc, d) =>
        acc + (s.schedule[d.key]?.morning ? 1 : 0) + (s.schedule[d.key]?.evening ? 1 : 0),
      0,
    );

  const openAddStaff = (preset?: { staffCategory?: StaffCategory; specialty?: string }) => {
    setEditingStaffId(undefined);
    setStaffForm({
      fullName: '',
      specialty: preset?.specialty ?? STAFF_SPECIALTIES[0],
      staffCategory: preset?.staffCategory ?? 'طبي وشبه طبي',
      cin: '',
      diploma: '',
      experienceYears: 2,
      cnssDeclared: true,
      cnssReason: '',
      contractType: 'دائم',
      contractEndDate: '',
      phone: '',
      schedule: JSON.parse(JSON.stringify(EMPTY_SCHEDULE)),
      notes: '',
      attachments: [],
    });
    setStaffModalOpen(true);
  };

  const openEditStaff = (s: MedicalStaff) => {
    if (staffManagementLocked) return;
    if ((s.specialty.includes('مدير') || s.fullName.trim() === settings.directorName.trim()) && directorSpaceLocked) return;
    setEditingStaffId(s.id);
    setStaffForm({
      fullName: s.fullName,
      specialty: s.specialty,
      staffCategory: s.staffCategory || 'طبي وشبه طبي',
      cin: s.cin || '',
      diploma: s.diploma || '',
      experienceYears: s.experienceYears || 0,
      cnssDeclared: s.cnssDeclared,
      cnssReason: s.cnssReason || '',
      contractType: s.contractType || 'دائم',
      contractEndDate: s.contractEndDate || '',
      phone: s.phone,
      schedule: JSON.parse(JSON.stringify(s.schedule)),
      notes: s.notes,
      attachments: s.attachments || [],
    });
    setStaffModalOpen(true);
  };

  const openAddPlan = () => {
    setEditingPlanId(undefined);
    setPlanForm({
      centerName: settings.centerNameAr,
      schoolYear: settings.schoolYear,
      weekNumber: String(weeklyPlans.length + 13),
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '',
      specialty: 'الترويض النفسي حركي',
      specialistName: staff[1]?.fullName || staff[0]?.fullName || '',
      rows: PLAN_DAYS.map((d) => ({ dayKey: d.key, dayLabel: d.label, session: '', objectives: '' })),
    });
    setPlanModalOpen(true);
  };

  const openEditPlan = (p: WeeklyPlan) => {
    setEditingPlanId(p.id);
    setPlanForm({
      centerName: p.centerName,
      schoolYear: p.schoolYear,
      weekNumber: p.weekNumber,
      startDate: p.startDate,
      endDate: p.endDate,
      specialty: p.specialty,
      specialistName: p.specialistName,
      rows: p.rows.map((r) => ({ ...r })),
    });
    setPlanModalOpen(true);
  };

  const toggleShift = async (s: MedicalStaff, day: WorkDayKey, period: 'morning' | 'evening') => {
    if (staffManagementLocked) return;
    if ((s.specialty.includes('مدير') || s.fullName.trim() === settings.directorName.trim()) && directorSpaceLocked) return;
    const nextSchedule = {
      ...s.schedule,
      [day]: { ...s.schedule[day], [period]: !s.schedule[day]?.[period] },
    };
    await onSaveStaff({ ...s, schedule: nextSchedule }, s.id);
  };

  const toggleMeetingCell = async (kind: 'multidisciplinary' | 'families', month: string) => {
    if (month === 'غشت') return;
    const next = {
      ...meetingSchedule,
      [kind]: {
        ...meetingSchedule[kind],
        [month]: !meetingSchedule[kind]?.[month],
      },
    };
    await onSaveMeetingSchedule({
      mode: next.mode,
      yearLabel: next.yearLabel,
      multidisciplinary: next.multidisciplinary,
      families: next.families,
    });
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#102A43]">
            الأطر الطبية وشبه الطبية، المربيات، العاملات، والإدارة
          </h1>
          <p className="text-sm text-[#52606D] mt-1">
            تدبير جميع فئات الموارد البشرية بالمركز، استعمال الزمن الأسبوعي، ولائحة التصريح لدى CNSS
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
            {([
              { id: 'staff', label: `دليل الموارد البشرية (${staff.length})` },
              { id: 'spaces', label: `فضاء المربيات والمدير (${spacesRoster.length})` },
              { id: 'timetable', label: 'استعمال الزمن الأسبوعي' },
              { id: 'model9', label: 'اللائحة الرسمية (CNSS)' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  tab === t.id ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'staff' && !staffManagementLocked && (
            <>
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() => runOfficeExport(() => exportStaffWorkbook(staff, 'xlsx'))}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() => runOfficeExport(() => exportStaffWorkbook(staff, 'ods'))}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#102A43]" />
                <span>ODF (.ods)</span>
              </button>
              <button type="button" onClick={() => openAddStaff()} className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
                <Plus className="w-4 h-4" />
                <span>إضافة إطار / عاملة</span>
              </button>
              <button
                type="button"
                disabled={activeStaffCount === 0}
                onClick={() => {
                  const target = filteredStaff.find((s) => !s.isArchived) ?? staff.find((s) => !s.isArchived) ?? null;
                  if (target) {
                    setArchiveReason('مغادرة / انتهاء المهمة');
                    setArchiveTarget(target);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Archive className="w-4 h-4" />
                <span>أرشفة / مغادرة</span>
              </button>
            </>
          )}
          {tab === 'spaces' && (
            <>
              {!staffManagementLocked && (
                <>
                  <button
                    type="button"
                    onClick={() => openAddStaff({ staffCategory: 'تربوي', specialty: 'التربية الخاصة' })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة مربية جديدة</span>
                  </button>
                  <button
                    type="button"
                    disabled={activeStaffCount === 0}
                    onClick={() => {
                      const target = activeSpaceItem?.staff ?? staff.find((s) => !s.isArchived) ?? null;
                      if (target) {
                        setArchiveReason('مغادرة / انتهاء المهمة');
                        setArchiveTarget(target);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Archive className="w-4 h-4" />
                    <span>أرشفة مربية / إطار</span>
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() =>
                  runOfficeExport(() =>
                    exportActivePrintContainerPdf(`بطاقة_الفضاء_${activeSpaceItem?.staff.fullName || 'المركز'}`, {
                      landscape: false,
                      title: 'بطاقة الفضاء التربوي والإداري',
                    })
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <FileDown className="w-4 h-4" />
                <span>تصدير PDF</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#102A43] text-white text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>
            </>
          )}
          {tab === 'timetable' && !staffManagementLocked && (
            <>
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() => runOfficeExport(() => exportStaffWorkbook(staff, 'xlsx'))}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() => runOfficeExport(() => exportStaffWorkbook(staff, 'ods'))}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#102A43]" />
                <span>ODF (.ods)</span>
              </button>
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() => runOfficeExport(() => exportTimetableDocx(settings, staff))}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileDown className="w-4 h-4 text-[#0F766E]" />
                <span>Word</span>
              </button>
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() =>
                  runOfficeExport(() =>
                    exportActivePrintContainerPdf(`استعمال_الزمن_${settings.schoolYear}`, {
                      landscape: true,
                      title: 'استعمال الزمن الأسبوعي',
                    })
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <FileDown className="w-4 h-4" />
                <span>تصدير PDF</span>
              </button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#102A43] text-white text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>
            </>
          )}
          {tab === 'model9' && !staffManagementLocked && (
            <>
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() => runOfficeExport(() => exportStaffWorkbook(staff, 'xlsx'))}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() => runOfficeExport(() => exportStaffWorkbook(staff, 'ods'))}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#102A43]" />
                <span>ODF (.ods)</span>
              </button>
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() => runOfficeExport(() => exportModel9Docx(settings, staff))}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileDown className="w-4 h-4 text-[#0F766E]" />
                <span>Word</span>
              </button>
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() =>
                  runOfficeExport(() =>
                    exportActivePrintContainerPdf(`لائحة_الموارد_البشرية_${settings.schoolYear}`, {
                      landscape: true,
                      title: 'لائحة الموارد البشرية CNSS',
                    })
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <FileDown className="w-4 h-4" />
                <span>تصدير PDF</span>
              </button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#102A43] text-white text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>
            </>
          )}
          {tab === 'meetings' && (
            <>
              <button
                type="button"
                disabled={exportingOffice}
                onClick={() =>
                  runOfficeExport(() =>
                    exportActivePrintContainerPdf(`البرمجة_الزمنية_للاجتماعات_${settings.schoolYear}`, {
                      landscape: false,
                      title: 'البرمجة الزمنية للاجتماعات',
                    })
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <FileDown className="w-4 h-4" />
                <span>تصدير PDF</span>
              </button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#102A43] text-white text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>
            </>
          )}
          {tab === 'plans' && (
            <>
              <button type="button" onClick={openAddPlan} className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
                <Plus className="w-4 h-4" />
                <span>جذاذة جديدة</span>
              </button>
              {activePlan && (
                <>
                  <button
                    type="button"
                    disabled={exportingOffice}
                    onClick={() => runOfficeExport(() => exportWeeklyPlanDocx(settings, activePlan))}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 text-[#0F766E]" />
                    <span>Word</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingOffice}
                    onClick={() =>
                      runOfficeExport(() =>
                        exportActivePrintContainerPdf(`جذاذة_الأسبوع_${activePlan.weekNumber}`, {
                          landscape: true,
                          title: `الجذاذة الأسبوعية - الأسبوع ${activePlan.weekNumber}`,
                        })
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>تصدير PDF</span>
                  </button>
                  <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#102A43] text-white text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
                    <Printer className="w-4 h-4" />
                    <span>طباعة</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {exportError && (
        <div className="no-print flex items-center justify-between gap-3 px-4 py-2.5 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{exportError}</span>
          </span>
          <button type="button" onClick={() => setExportError(null)} className="text-xs underline cursor-pointer">
            إغلاق
          </button>
        </div>
      )}

      {/* DEDICATED SPACES: DIRECTOR & EDUCATORS */}
      {tab === 'spaces' && (
        <div className="space-y-5">
          <div className="no-print grid grid-cols-1 md:grid-cols-3 gap-3">
            {spacesRoster.map((item) => {
              const isSelected = activeSpaceItem?.staff.id === item.staff.id;
              const isDirector = item.role === 'director';
              const activeSessions = countHalfDays(item.staff);
              return (
                <button
                  key={item.staff.id}
                  type="button"
                  onClick={() => setSelectedSpaceId(item.staff.id)}
                  className={`text-right p-4 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? isDirector
                        ? 'bg-[#EEF2F6] border-[#102A43]'
                        : 'bg-[#E6F4F1]/50 border-[#0F766E]'
                      : 'bg-white border-[#DCE3EC] hover:border-[#94A3B8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${
                        isDirector ? 'text-[#102A43]' : 'text-[#0F766E]'
                      }`}
                    >
                      {isDirector && directorSpaceLocked && <Lock className="w-3.5 h-3.5 text-amber-700" />}
                      <span>{item.roleLabel}</span>
                    </span>
                    <span className="text-xs text-[#52606D] tabular-nums">
                      {activeSessions} أنصاف أيام / أسبوع
                    </span>
                  </div>
                  <p className="font-display font-bold text-base text-[#102A43] mt-1.5">
                    {item.staff.fullName}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-2 text-xs text-[#52606D]">
                    <span>{item.staff.specialty}</span>
                    <span className="font-mono-num" dir="ltr">
                      {item.staff.phone || '—'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {activeSpaceItem ? (
            activeSpaceItem.role === 'director' && directorSpaceLocked ? (
              <AdminGate
                zoneLabel="فضاء مدير المركز"
                description="فضاء مدير المركز وملاحظاته الإدارية والتأطيرية محمي بكلمة مرور المشرف."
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
              <div className="no-print bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <UserCheck
                      className={`w-5 h-5 ${
                        activeSpaceItem.role === 'director' ? 'text-[#102A43]' : 'text-[#0F766E]'
                      }`}
                    />
                    <div>
                      <h2 className="font-display font-bold text-base text-[#102A43]">
                        {activeSpaceItem.roleLabel}: {activeSpaceItem.staff.fullName}
                      </h2>
                      <p className="text-xs text-[#52606D]">
                        توثيق المهام الإدارية والتربوية الخاصة بهذا الفضاء وتعديل برنامج الحصص الأسبوعي مباشرة
                      </p>
                    </div>
                  </div>
                  {!staffManagementLocked && (
                    <button
                      type="button"
                      onClick={() => openEditStaff(activeSpaceItem.staff)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F8FAFC] hover:bg-[#EEF2F6] text-[#102A43] border border-[#DCE3EC] rounded-lg cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>تعديل البيانات المهنية</span>
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#102A43]">
                    ملاحظات وتوجيهات الفضاء الشخصي (تُحفظ مباشرة في قاعدة البيانات وتُطبع في البطاقة)
                  </label>
                  <textarea
                    rows={3}
                    value={spaceNoteDraft}
                    onChange={(e) => {
                      setSpaceNoteDraft(e.target.value);
                      if (spaceSaveStatus === 'saved') setSpaceSaveStatus('idle');
                    }}
                    placeholder={
                      activeSpaceItem.role === 'director'
                        ? 'أدخل خلاصة الإشراف الإداري، تتبع المواظبة، وتوجيهات سير العمل بالمركز...'
                        : 'أدخل ملاحظات التتبع التربوي، مجموعات المستفيدين المشرف عليها، أو الاحتياجات البيداغوجية...'
                    }
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs">
                      {spaceSaveStatus === 'saved' && (
                        <span className="inline-flex items-center gap-1 text-[#0F766E] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          تم حفظ ملاحظات الفضاء
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={spaceSaveStatus === 'saving'}
                      onClick={async () => {
                        setSpaceSaveStatus('saving');
                        await onSaveStaff(
                          { ...activeSpaceItem.staff, notes: spaceNoteDraft },
                          activeSpaceItem.staff.id,
                        );
                        setSpaceSaveStatus('saved');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F766E] hover:bg-[#0B5D56] disabled:opacity-60 text-white rounded-lg cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{spaceSaveStatus === 'saving' ? 'جارٍ الحفظ...' : 'حفظ ملاحظات الفضاء'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto pb-4 print-only-container">
                <EditableSheet
                  label="بطاقة الفضاء الشخصي قابلة للتعديل المباشر قبل الطباعة"
                  exportFilename={`بطاقة_الفضاء_${activeSpaceItem.staff.fullName}`}
                  exportTitle={`${activeSpaceItem.roleLabel} — ${activeSpaceItem.staff.fullName}`}
                >
                  <OfficialHeader settings={settings} compact />
                  <div className="text-center my-4">
                    <p
                      className={`font-display font-bold text-xs ${
                        activeSpaceItem.role === 'director' ? 'text-[#102A43]' : 'text-[#0F766E]'
                      }`}
                    >
                      {activeSpaceItem.roleLabel} — {settings.centerNameAr}
                    </p>
                    <h2 className="font-display font-bold text-xl text-[#102A43] mt-0.5">
                      {activeSpaceItem.staff.fullName}
                    </h2>
                    <p className="text-xs text-[#475569] mt-0.5">
                      {activeSpaceItem.staff.specialty} · الموسم الدراسي: {settings.schoolYear}
                    </p>
                  </div>

                  <table className="text-[12.5px] mb-4">
                    <thead>
                      <tr className="bg-[#102A43] text-white font-display">
                        <th colSpan={4} className="p-2 text-right">
                          البطاقة التعريفية والمهنية
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="p-2 bg-[#F8FAFC] font-semibold w-40">الاسم الكامل</td>
                        <td className="p-2 font-bold text-[#102A43]">{activeSpaceItem.staff.fullName}</td>
                        <td className="p-2 bg-[#F8FAFC] font-semibold w-40">رقم البطاقة الوطنية</td>
                        <td className="p-2 font-mono-num">{activeSpaceItem.staff.cin || '—'}</td>
                      </tr>
                      <tr>
                        <td className="p-2 bg-[#F8FAFC] font-semibold">الصفة / التخصص</td>
                        <td className="p-2 text-[#0F766E] font-semibold">{activeSpaceItem.staff.specialty}</td>
                        <td className="p-2 bg-[#F8FAFC] font-semibold">رقم الهاتف</td>
                        <td className="p-2 font-mono-num" dir="ltr">{activeSpaceItem.staff.phone || '—'}</td>
                      </tr>
                      <tr>
                        <td className="p-2 bg-[#F8FAFC] font-semibold">الشهادة أو الدبلوم</td>
                        <td className="p-2">{activeSpaceItem.staff.diploma || '—'}</td>
                        <td className="p-2 bg-[#F8FAFC] font-semibold">سنوات التجربة</td>
                        <td className="p-2 font-mono-num">{activeSpaceItem.staff.experienceYears} سنوات</td>
                      </tr>
                      <tr>
                        <td className="p-2 bg-[#F8FAFC] font-semibold">نوع التعاقد</td>
                        <td className="p-2">{activeSpaceItem.staff.contractType}</td>
                        <td className="p-2 bg-[#F8FAFC] font-semibold">التصريح لدى CNSS</td>
                        <td className="p-2">{activeSpaceItem.staff.cnssDeclared ? 'نعم' : 'لا'}</td>
                      </tr>
                    </tbody>
                  </table>

                  <p className="no-print text-[11px] text-[#52606D] mb-1.5">
                    انقر على أي خانة في جدول التوقيت لتحديث علامة (X) لهذا الفضاء مباشرة.
                  </p>
                  <table className="text-[12px] text-center mb-4">
                    <thead>
                      <tr className="bg-[#0F766E] text-white font-display">
                        <th className="p-2 w-24">الفترة</th>
                        {WORK_DAYS.map((d) => (
                          <th key={d.key} className="p-2">{d.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="p-2 bg-[#F8FAFC] font-display font-bold text-[#102A43]">صباحاً</td>
                        {WORK_DAYS.map((d) => (
                          <td
                            key={`${activeSpaceItem.staff.id}-${d.key}-m`}
                            onClick={() => toggleShift(activeSpaceItem.staff, d.key, 'morning')}
                            className="p-2 font-mono-num font-bold text-[#102A43] cursor-pointer hover:bg-[#E6F4F1] select-none"
                          >
                            {activeSpaceItem.staff.schedule[d.key]?.morning ? 'X' : ''}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="p-2 bg-[#F8FAFC] font-display font-bold text-[#102A43]">زوالاً</td>
                        {WORK_DAYS.map((d) => (
                          <td
                            key={`${activeSpaceItem.staff.id}-${d.key}-e`}
                            onClick={() => toggleShift(activeSpaceItem.staff, d.key, 'evening')}
                            className="p-2 font-mono-num font-bold text-[#0F766E] cursor-pointer hover:bg-[#E6F4F1] select-none"
                          >
                            {activeSpaceItem.staff.schedule[d.key]?.evening ? 'X' : ''}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>

                  <table className="text-[13px] mb-4">
                    <thead>
                      <tr className="bg-[#102A43] text-white font-display">
                        <th className="p-2 text-right">مهام وملاحظات الفضاء</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="p-3 leading-7 min-h-[70px] whitespace-pre-line">
                          {spaceNoteDraft || activeSpaceItem.staff.notes || 'لا توجد ملاحظات مسجلة حالياً.'}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <OfficialSignatures
                    items={
                      activeSpaceItem.role === 'director'
                        ? [
                            { title: 'مدير المركز', subtitle: activeSpaceItem.staff.fullName },
                            { title: 'تأشير رئيسة الجمعية', subtitle: settings.presidentName },
                          ]
                        : [
                            { title: 'توقيع المربية', subtitle: activeSpaceItem.staff.fullName },
                            { title: 'مدير المركز', subtitle: settings.directorName },
                            { title: 'تأشير رئيسة الجمعية', subtitle: settings.presidentName },
                          ]
                    }
                  />
                </EditableSheet>
              </div>
            </>
            )
          ) : (
            <div className="bg-white border border-[#DCE3EC] rounded-xl p-8 text-center text-sm text-[#52606D]">
              لا توجد بيانات مسجلة للمدير أو المربيات حالياً. يمكنك إضافة مربية جديدة من الزر أعلاه.
            </div>
          )}
        </div>
      )}

      {/* TIMETABLE (Models 16 / 16a / 16b) */}
      {tab === 'timetable' && (
        staffManagementLocked ? (
          <AdminGate
            zoneLabel="تدبير الأطر والموظفين، استعمال الزمن، ولائحة CNSS"
            description="تعديل استعمال الزمن الأسبوعي للأطر والموظفين محمي بكلمة مرور المشرف."
            adminStatus={adminStatus}
            adminUnlocked={adminUnlocked}
            onVerifyLogin={onVerifyAdminLogin}
            onSetupAdmin={onSetupAdmin}
            onUnlocked={onAdminUnlocked}
          >
            <div />
          </AdminGate>
        ) : (
        <div className="space-y-3">
          <p className="no-print text-xs text-[#52606D]">
            انقر مباشرة على أي خانة لتفعيل أو إلغاء علامة (X) — صباحاً أو زوالاً.
          </p>
          <div className="overflow-x-auto pb-4 print-only-container">
            <EditableSheet
              landscape
              label="استعمال الزمن قابل للتعديل المباشر قبل الطباعة"
              exportFilename={`استعمال_الزمن_الأسبوعي_${settings.schoolYear}`}
              exportTitle={`استعمال الزمن الأسبوعي — ${settings.schoolYear}`}
            >
              <OfficialHeader settings={settings} compact />
              <div className="text-center my-4">
                <h2 className="font-display font-bold text-xl text-[#102A43]">
                  استعمال الزمن الأسبوعي للأطر الطبية وشبه الطبية والتربوية
                </h2>
                <p className="text-sm text-[#0F766E] font-display mt-0.5">الموسم الدراسي: {settings.schoolYear}</p>
              </div>
              <table className="text-[12.5px] text-center">
                <thead>
                  <tr className="bg-[#102A43] text-white font-display">
                    <th rowSpan={2} className="p-2 text-right min-w-[170px]">الإطار</th>
                    <th rowSpan={2} className="p-2 min-w-[125px]">التخصص</th>
                    {WORK_DAYS.map((d) => (
                      <th key={d.key} colSpan={2} className="p-1.5 bg-[#0F766E]">{d.label}</th>
                    ))}
                  </tr>
                  <tr className="bg-[#E6F4F1] text-[#102A43] font-display font-bold text-[10.5px]">
                    {WORK_DAYS.flatMap((d) => [
                      <th key={`${d.key}-m`} className="p-1 w-11">صباحاً</th>,
                      <th key={`${d.key}-e`} className="p-1 w-11">زوالاً</th>,
                    ])}
                  </tr>
                </thead>
                <tbody>
                  {staff.map((s, idx) => (
                    <tr key={s.id} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                      <td className="p-2 text-right font-semibold text-[#102A43]">{s.fullName}</td>
                      <td className="p-2 text-[#334155]">{s.specialty}</td>
                      {WORK_DAYS.flatMap((d) => [
                        <td key={`${s.id}-${d.key}-m`} onClick={() => toggleShift(s, d.key, 'morning')} className="p-2 font-mono-num font-bold text-[#102A43] cursor-pointer hover:bg-[#E6F4F1] select-none">
                          {s.schedule[d.key]?.morning ? 'X' : ''}
                        </td>,
                        <td key={`${s.id}-${d.key}-e`} onClick={() => toggleShift(s, d.key, 'evening')} className="p-2 font-mono-num font-bold text-[#0F766E] cursor-pointer hover:bg-[#E6F4F1] select-none">
                          {s.schedule[d.key]?.evening ? 'X' : ''}
                        </td>,
                      ])}
                    </tr>
                  ))}
                </tbody>
              </table>
              <OfficialSignatures items={[{ title: 'مدير المركز', subtitle: settings.directorName }, { title: 'تأشير رئيسة الجمعية', subtitle: settings.presidentName }]} />
            </EditableSheet>
          </div>
        </div>
        )
      )}

      {/* MODEL 9: Specialized Human Resources List */}
      {tab === 'model9' && (
        staffManagementLocked ? (
          <AdminGate
            zoneLabel="تدبير الأطر والموظفين، استعمال الزمن، ولائحة CNSS"
            description="الاطلاع على لائحة الموارد البشرية والتصريح لدى CNSS محمي بكلمة مرور المشرف."
            adminStatus={adminStatus}
            adminUnlocked={adminUnlocked}
            onVerifyLogin={onVerifyAdminLogin}
            onSetupAdmin={onSetupAdmin}
            onUnlocked={onAdminUnlocked}
          >
            <div />
          </AdminGate>
        ) : (
        <div className="overflow-x-auto pb-4 print-only-container">
          <EditableSheet
            landscape
            label="لائحة الموارد البشرية قابلة للتعديل المباشر قبل الطباعة"
            exportFilename={`لائحة_الموارد_البشرية_CNSS_${settings.schoolYear}`}
            exportTitle={`لائحة الأطر والموارد البشرية المتخصصة — ${settings.schoolYear}`}
          >
            <OfficialHeader settings={settings} compact />
            <div className="text-center my-4">
              <p className="font-display font-bold text-xs text-[#0F766E]">وثيقة إدارية — الموارد البشرية</p>
              <h2 className="font-display font-bold text-xl text-[#102A43]">لائحة الأطر والموارد البشرية المتخصصة</h2>
              <p className="text-xs text-[#475569] mt-0.5">الأطر المتخصصة التي ستشرف فعلياً على تقديم الخدمات لفائدة المستفيدين من دعم التمدرس</p>
            </div>
            <table className="text-[11px] text-center">
              <thead>
                <tr className="bg-[#102A43] text-white font-display">
                  <th rowSpan={2} className="p-2 text-right">الاسم الكامل</th>
                  <th rowSpan={2} className="p-2">مجال التخصص</th>
                  <th rowSpan={2} className="p-2">الشهادة أو الدبلوم</th>
                  <th rowSpan={2} className="p-2 w-16">سنوات التجربة</th>
                  <th colSpan={2} className="p-1.5 bg-[#0F766E]">التصريح لدى CNSS</th>
                  <th rowSpan={2} className="p-2">رقم الهاتف</th>
                  <th rowSpan={2} className="p-2">دائمة</th>
                  <th rowSpan={2} className="p-2">لحصص محددة</th>
                  <th rowSpan={2} className="p-2">رهن الإشارة</th>
                  <th rowSpan={2} className="p-2">متطوع(ة)</th>
                </tr>
                <tr className="bg-[#E6F4F1] text-[#102A43] font-display font-bold text-[10px]">
                  <th className="p-1 w-10">نعم</th>
                  <th className="p-1 w-10">لا *</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.id}>
                    <td className="p-2 text-right font-semibold text-[#102A43]">
                      {s.fullName}
                      {s.cin && <div className="text-[9.5px] font-mono-num text-slate-500">CIN: {s.cin}</div>}
                    </td>
                    <td className="p-2">{s.specialty}</td>
                    <td className="p-2">{s.diploma || '—'}</td>
                    <td className="p-2 font-mono-num">{s.experienceYears}</td>
                    <td className="p-2 font-bold text-[#0F766E]">{s.cnssDeclared ? 'X' : ''}</td>
                    <td className="p-2 font-bold">{!s.cnssDeclared ? 'X' : ''}</td>
                    <td className="p-2 font-mono-num">{s.phone || '—'}</td>
                    <td className="p-2 font-bold">{s.contractType === 'دائم' ? 'X' : ''}</td>
                    <td className="p-2 font-bold">{s.contractType === 'حصص محددة' ? 'X' : ''}</td>
                    <td className="p-2 font-bold">{s.contractType === 'رهن الإشارة' ? 'X' : ''}</td>
                    <td className="p-2 font-bold">{s.contractType === 'متطوع' ? 'X' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[10.5px] text-[#475569] mt-2">* ملحوظة: في حالة الإجابة بلا المرجو ذكر سبب عدم التصريح للصندوق الوطني للضمان الاجتماعي CNSS.</p>
            <OfficialSignatures items={[{ title: 'مدير(ة) المؤسسة', subtitle: settings.directorName }, { title: 'توقيع وخاتم رئيس(ة) الجمعية', subtitle: settings.presidentName }]} />
          </EditableSheet>
        </div>
        )
      )}

      {/* MODEL 18: Meeting Schedule */}
      {tab === 'meetings' && (
        <div className="space-y-3">
          <p className="no-print text-xs text-[#52606D]">
            انقر على الأشهر لتفعيل أو إلغاء اجتماعات الفريق المتعدد التخصصات واجتماعات الأسر (يُستثنى شهر غشت تلقائياً حسب دليل المساطر ص 36).
          </p>
          <div className="overflow-x-auto pb-4 print-only-container">
            <EditableSheet landscape label="برمجة الاجتماعات قابلة للتعديل المباشر قبل الطباعة">
              <OfficialHeader settings={settings} compact />
              <div className="text-center my-5">
                <p className="font-display font-bold text-xs text-[#0F766E]">البرمجة السنوية</p>
                <h2 className="font-display font-bold text-2xl text-[#102A43] underline underline-offset-8">
                  البرمجة الزمنية للاجتماعات
                </h2>
                <p className="text-sm text-[#475569] mt-2">الموسم الدراسي: {settings.schoolYear}</p>
              </div>

              <table className="text-[12px] text-center my-6">
                <thead>
                  <tr className="bg-[#102A43] text-white font-display">
                    <th className="p-2.5 text-right w-44">الأشهر</th>
                    {SCHOOL_YEAR_MONTHS.map((m) => (
                      <th key={m} className={`p-2 ${m === 'غشت' ? 'bg-slate-400 text-slate-900' : ''}`}>{m}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-3 text-right font-display font-bold text-[#102A43] bg-[#F8FAFC]">
                      اجتماعات الفريق المتعدد التخصصات (*)
                    </td>
                    {SCHOOL_YEAR_MONTHS.map((m) => {
                      const isAug = m === 'غشت';
                      return (
                        <td
                          key={m}
                          onClick={() => toggleMeetingCell('multidisciplinary', m)}
                          className={`p-3 font-mono-num font-bold text-base select-none ${
                            isAug ? 'bg-slate-200 cursor-not-allowed' : 'cursor-pointer hover:bg-[#E6F4F1]'
                          }`}
                        >
                          {!isAug && meetingSchedule.multidisciplinary[m] ? 'X' : ''}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="p-3 text-right font-display font-bold text-[#102A43] bg-[#F8FAFC]">
                      اجتماعات الأسر (*)
                    </td>
                    {SCHOOL_YEAR_MONTHS.map((m) => {
                      const isAug = m === 'غشت';
                      return (
                        <td
                          key={m}
                          onClick={() => toggleMeetingCell('families', m)}
                          className={`p-3 font-mono-num font-bold text-base text-[#0F766E] select-none ${
                            isAug ? 'bg-slate-200 cursor-not-allowed' : 'cursor-pointer hover:bg-[#E6F4F1]'
                          }`}
                        >
                          {!isAug && meetingSchedule.families[m] ? 'X' : ''}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>

              <p className="text-xs text-[#475569]">(*) وضع علامة X بالخانة المقترحة باستثناء شهر غشت.</p>
              <OfficialSignatures items={[{ title: 'مدير المركز', subtitle: settings.directorName }, { title: 'تأشير رئيسة الجمعية', subtitle: settings.presidentName }]} />
            </EditableSheet>
          </div>
        </div>
      )}

      {/* STAFF CRUD */}
      {tab === 'staff' && (
        <AdminGate
          zoneLabel="تدبير الأطر والموظفين، استعمال الزمن، ولائحة CNSS"
          description="إضافة وتعديل وحذف الأطر التربوية والطبية وشبه الطبية والإدارة محمي بكلمة مرور المشرف."
          adminStatus={adminStatus}
          adminUnlocked={adminUnlocked || !adminStatus.protectedZones.staffManagement}
          onVerifyLogin={onVerifyAdminLogin}
          onSetupAdmin={onSetupAdmin}
          onUnlocked={onAdminUnlocked}
        >
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { label: 'إجمالي الموارد البشرية', val: staff.length, cls: 'text-[#102A43]' },
              { label: 'الأطر الطبية وشبه الطبية', val: staff.filter((s) => s.staffCategory === 'طبي وشبه طبي').length, cls: 'text-[#0F766E]' },
              { label: 'المربيات والتربوي', val: staff.filter((s) => s.staffCategory === 'تربوي').length, cls: 'text-[#102A43]' },
              { label: 'الإدارة والتقني', val: staff.filter((s) => s.staffCategory === 'إداري وتقني').length, cls: 'text-[#102A43]' },
              { label: 'العاملات والدعم', val: staff.filter((s) => s.staffCategory === 'دعم وخدمات').length, cls: 'text-[#0F766E]' },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-[#DCE3EC] rounded-xl px-4 py-3">
                <p className="text-xs text-[#52606D]">{k.label}</p>
                <p className={`font-display font-bold text-2xl mt-0.5 tabular-nums ${k.cls}`}>{k.val}</p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#DCE3EC] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('active')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${viewMode === 'active' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'}`}
                >
                  الأطر النشطة ({activeStaffCount})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('archived')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${viewMode === 'archived' ? 'bg-amber-50 text-amber-800 shadow-sm' : 'text-[#52606D]'}`}
                >
                  <Archive className="w-3.5 h-3.5" />
                  الأرشيف ({archivedStaffCount})
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('ALL')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${categoryFilter === 'ALL' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'}`}
                >
                  الكل ({viewMode === 'active' ? activeStaffCount : archivedStaffCount})
                </button>
                {STAFF_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${categoryFilter === cat ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'}`}
                  >
                    {cat === 'تربوي' ? 'المربيات والتربوي' : cat === 'دعم وخدمات' ? 'العاملات والدعم' : cat}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                placeholder="بحث بالاسم أو التخصص أو CIN..."
                className="pr-9 pl-3 py-1.5 text-sm border border-[#DCE3EC] rounded-lg w-60 focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F8FAFC] text-[#52606D] border-b border-[#DCE3EC]">
                  <tr>
                    <th className="py-3 px-4 text-right font-semibold">الاسم الكامل / CIN</th>
                    <th className="py-3 px-4 text-right font-semibold">الفئة والتخصص / الدبلوم</th>
                    <th className="py-3 px-4 text-center font-semibold">التعاقد</th>
                    <th className="py-3 px-4 text-center font-semibold">CNSS</th>
                    <th className="py-3 px-4 text-right font-semibold">الهاتف</th>
                    <th className="py-3 px-4 text-center font-semibold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {filteredStaff.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-sm text-[#52606D]">
                        لا توجد نتائج مطابقة للبحث أو الفئة المختارة.
                      </td>
                    </tr>
                  ) : (
                    filteredStaff.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#102A43]">{s.fullName}</div>
                          <div className="text-xs font-mono-num text-[#64748B]">{s.cin || 'بدون CIN'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[#0F766E] font-medium">{s.specialty}</div>
                          <div className="text-xs text-[#52606D]">{s.staffCategory} · {s.diploma || '—'} · {s.experienceYears} سنوات تجربة</div>
                        </td>
                        <td className="py-3 px-4 text-center text-[#334155]">{s.contractType}</td>
                        <td className="py-3 px-4 text-center font-medium text-[#102A43]">{s.cnssDeclared ? 'نعم' : 'لا'}</td>
                        <td className="py-3 px-4 font-mono-num text-[#334155]">{s.phone || '—'}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1">
                            <button type="button" onClick={() => openEditStaff(s)} className="p-2 text-[#1A3A5C] hover:bg-slate-200/70 rounded-lg cursor-pointer" title="تعديل"><Pencil className="w-4 h-4" /></button>
                            {s.isArchived ? (
                              <button
                                type="button"
                                onClick={() => onRestoreStaff(s.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F766E] bg-[#E6F4F1] hover:bg-[#CCFBF1] rounded-lg cursor-pointer"
                                title="استعادة من الأرشيف"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                استعادة
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setArchiveReason('مغادرة / انتهاء المهمة');
                                  setArchiveTarget(s);
                                }}
                                className="p-2 text-amber-700 hover:bg-amber-50 rounded-lg cursor-pointer"
                                title="أرشفة / مغادرة"
                              >
                                <Archive className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        </AdminGate>
      )}

      {/* WEEKLY PSYCHOMOTOR PLANS */}
      {tab === 'plans' && (
        <div className="space-y-4">
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl overflow-hidden divide-y divide-[#EEF2F6]">
            {weeklyPlans.map((p) => (
              <div
                key={p.id}
                onClick={() => setSelectedPlanId(p.id)}
                className={`px-5 py-3 flex items-center justify-between cursor-pointer ${activePlan?.id === p.id ? 'bg-[#E6F4F1]/60' : 'hover:bg-[#F8FAFC]'}`}
              >
                <div>
                  <p className="font-display font-semibold text-sm text-[#102A43]">جذاذة الأسبوع {p.weekNumber} — {p.specialty}</p>
                  <p className="text-xs text-[#52606D]">{p.schoolYear} · {p.specialistName}</p>
                </div>
                <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                  <button type="button" onClick={() => openEditPlan(p)} className="p-1.5 text-[#1A3A5C] hover:bg-slate-200/70 rounded-lg cursor-pointer"><Pencil className="w-4 h-4" /></button>
                  <button type="button" onClick={() => onDeletePlan(p.id)} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>

          {activePlan && (
            <div className="overflow-x-auto pb-4 print-only-container">
              <EditableSheet label="الجذاذة الأسبوعية قابلة للتعديل المباشر قبل الطباعة">
                <OfficialHeader settings={settings} />
                <div className="text-center my-6">
                  <p className="font-display font-semibold text-sm text-[#0F766E]">التخطيط البيداغوجي والتأهيلي الأسبوعي</p>
                  <h2 className="font-display font-bold text-2xl text-[#102A43] mt-1">الجذاذة الأسبوعية — {activePlan.specialty}</h2>
                  <p className="text-sm text-[#475569] mt-1">الأسبوع {activePlan.weekNumber} · الموسم {activePlan.schoolYear} · {activePlan.specialistName}</p>
                </div>
                <table className="text-[14px]">
                  <thead>
                    <tr className="bg-[#102A43] text-white font-display">
                      <th className="p-3 w-28 text-center">اليوم</th>
                      <th className="p-3 w-56 text-right">الحصة</th>
                      <th className="p-3 text-right">أهداف الحصة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activePlan.rows.map((r) => (
                      <tr key={r.dayKey}>
                        <td className="p-3 text-center font-display font-bold">{r.dayLabel}</td>
                        <td className="p-3 font-semibold text-[#0F766E]">{r.session || '—'}</td>
                        <td className="p-3 leading-7">{r.objectives || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <OfficialSignatures items={[{ title: 'الأخصائي(ة)', subtitle: activePlan.specialistName }, { title: 'مدير المركز', subtitle: settings.directorName }, { title: 'تأشير رئيسة الجمعية', subtitle: settings.presidentName }]} />
              </EditableSheet>
            </div>
          )}
        </div>
      )}

      {/* Staff Modal */}
      <Modal isOpen={staffModalOpen} onClose={() => setStaffModalOpen(false)} title={editingStaffId ? 'تعديل بيانات الإطار' : 'إضافة إطار متخصص'} maxWidth="max-w-2xl">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!staffForm.fullName.trim()) return;
            await onSaveStaff(staffForm, editingStaffId);
            setStaffModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#102A43] mb-1">الاسم الكامل *</label>
              <input type="text" required value={staffForm.fullName} onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">رقم البطاقة الوطنية (CIN)</label>
              <input type="text" dir="ltr" value={staffForm.cin} onChange={(e) => setStaffForm({ ...staffForm, cin: e.target.value.toUpperCase() })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">الفئة الوظيفية *</label>
              <select value={staffForm.staffCategory} onChange={(e) => setStaffForm({ ...staffForm, staffCategory: e.target.value as StaffCategory })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg">
                {STAFF_CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">مجال التخصص / المهمة *</label>
              <select value={staffForm.specialty} onChange={(e) => setStaffForm({ ...staffForm, specialty: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg">
                {STAFF_SPECIALTIES.map((sp) => <option key={sp} value={sp}>{sp}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">الشهادة أو الدبلوم</label>
              <input type="text" value={staffForm.diploma} onChange={(e) => setStaffForm({ ...staffForm, diploma: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">سنوات التجربة</label>
              <input type="number" min={0} value={staffForm.experienceYears} onChange={(e) => setStaffForm({ ...staffForm, experienceYears: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">نوع التعاقد</label>
              <select value={staffForm.contractType} onChange={(e) => setStaffForm({ ...staffForm, contractType: e.target.value as StaffContractType })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg">
                <option value="دائم">متعاقد(ة) بصفة دائمة</option>
                <option value="حصص محددة">متعاقد(ة) لحصص محددة</option>
                <option value="رهن الإشارة">موضوع رهن الإشارة</option>
                <option value="متطوع">متطوع(ة)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">تاريخ انتهاء العقد (اختياري)</label>
              <input type="date" dir="ltr" value={staffForm.contractEndDate || ''} onChange={(e) => setStaffForm({ ...staffForm, contractEndDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">رقم الهاتف</label>
              <input type="text" dir="ltr" value={staffForm.phone} onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left" />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-[#102A43] cursor-pointer">
                <input type="checkbox" checked={staffForm.cnssDeclared} onChange={(e) => setStaffForm({ ...staffForm, cnssDeclared: e.target.checked })} className="w-4 h-4 accent-[#0F766E]" />
                <span>مصرح به لدى CNSS</span>
              </label>
            </div>
          </div>
          <AttachmentsPanel
            attachments={staffForm.attachments || []}
            onChange={(next) => setStaffForm({ ...staffForm, attachments: next })}
            presetLabels={['الدبلوم / الشهادة', 'العقد', 'البطاقة الوطنية', 'وثيقة أخرى']}
            title="المرفقات الرقمية للإطار (PDF أو صور)"
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setStaffModalOpen(false)} className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer">إلغاء</button>
            <button type="submit" className="px-5 py-2 text-sm text-white bg-[#0F766E] rounded-lg cursor-pointer">حفظ</button>
          </div>
        </form>
      </Modal>

      {/* Weekly Plan Modal */}
      <Modal isOpen={planModalOpen} onClose={() => setPlanModalOpen(false)} title={editingPlanId ? 'تعديل الجذاذة الأسبوعية' : 'إنشاء جذاذة أسبوعية'} maxWidth="max-w-3xl">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!planForm.weekNumber.trim()) return;
            await onSavePlan(planForm, editingPlanId);
            setPlanModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">رقم الأسبوع *</label>
              <input type="text" required value={planForm.weekNumber} onChange={(e) => setPlanForm({ ...planForm, weekNumber: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">التخصص</label>
              <input type="text" value={planForm.specialty} onChange={(e) => setPlanForm({ ...planForm, specialty: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">الأخصائي(ة)</label>
              <input type="text" value={planForm.specialistName} onChange={(e) => setPlanForm({ ...planForm, specialistName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
          </div>
          <div className="space-y-2">
            {planForm.rows.map((r, idx) => (
              <div key={r.dayKey} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg">
                <div className="sm:col-span-2 font-display font-bold text-sm pt-1.5">{r.dayLabel}</div>
                <input
                  type="text"
                  placeholder="عنوان الحصة"
                  value={r.session}
                  onChange={(e) => {
                    const next = [...planForm.rows];
                    next[idx] = { ...next[idx], session: e.target.value };
                    setPlanForm({ ...planForm, rows: next });
                  }}
                  className="sm:col-span-4 px-2.5 py-1.5 text-sm bg-white border border-[#DCE3EC] rounded"
                />
                <input
                  type="text"
                  placeholder="أهداف الحصة"
                  value={r.objectives}
                  onChange={(e) => {
                    const next = [...planForm.rows];
                    next[idx] = { ...next[idx], objectives: e.target.value };
                    setPlanForm({ ...planForm, rows: next });
                  }}
                  className="sm:col-span-6 px-2.5 py-1.5 text-sm bg-white border border-[#DCE3EC] rounded"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setPlanModalOpen(false)} className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer">إلغاء</button>
            <button type="submit" className="px-5 py-2 text-sm text-white bg-[#0F766E] rounded-lg cursor-pointer">حفظ</button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="تأكيد أرشفة / مغادرة الإطار"
        maxWidth="max-w-md"
      >
        {archiveTarget && (
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-6">
              سيتم نقل ملف <strong>{archiveTarget.fullName}</strong> إلى الأرشيف مع الحفاظ على سجل الحضور والإحصائيات السنوية، ويمكن استعادته لاحقاً في أي وقت.
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">سبب المغادرة / الأرشفة</label>
              <input
                type="text"
                value={archiveReason}
                onChange={(e) => setArchiveReason(e.target.value)}
                placeholder="مثال: انتهاء العقد، انتقال، مغادرة..."
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
              <button
                type="button"
                onClick={() => setArchiveTarget(null)}
                className="px-4 py-2 text-sm text-[#52606D] border border-[#DCE3EC] rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onArchiveStaff(archiveTarget.id, archiveReason.trim() || 'مغادرة / أرشفة');
                  setArchiveTarget(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer"
              >
                <Archive className="w-4 h-4" />
                تأكيد الأرشفة
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
