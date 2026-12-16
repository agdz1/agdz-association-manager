import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCheck,
  FileDown,
  FileSpreadsheet,
  HeartHandshake,
  Lock,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  Stethoscope,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ATTENDANCE_STATUS_META,
  DISABILITY_TYPE_LABELS,
  OFFICIAL_DISABILITY_CODES,
  STAFF_CATEGORIES,
  type AdminConfigStatus,
  type AdminProtectedZones,
  type AssociationSettings,
  type AttendancePeriod,
  type AttendancePersonType,
  type AttendanceRecord,
  type AttendanceStatus,
  type Beneficiary,
  type DisabilityType,
  type FollowUpLog,
  type MedicalStaff,
  type StaffCategory,
} from '../types';
import { OfficialHeader, OfficialSignatures } from '../components/OfficialHeader';
import { EditableSheet } from '../components/EditableSheet';
import { AdminGate } from '../components/AdminGate';
import { Modal } from '../components/Modal';
import { QuickDeletePersonModal } from '../components/QuickDeletePersonModal';
import { QuickStaffModal } from '../components/QuickStaffModal';
import { openWhatsAppChat } from '../utils/whatsapp';
import { computePercentage, formatDateAr } from '../utils/tafqeet';
import { exportAttendanceReportDocx } from '../utils/docxExport';
import { exportAttendanceWorkbook, type ExcelOrOdsFormat } from '../utils/officeExport';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';

interface AttendanceTrackingPageProps {
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
  staff: MedicalStaff[];
  records: AttendanceRecord[];
  logs: FollowUpLog[];
  adminStatus: AdminConfigStatus;
  adminUnlocked: boolean;
  onVerifyAdminLogin: (username: string, password: string) => Promise<boolean>;
  onSetupAdmin: (username: string, password: string, zones: AdminProtectedZones) => Promise<void>;
  onAdminUnlocked: () => void;
  onSaveBeneficiary: (data: Omit<Beneficiary, 'id'>) => Promise<number>;
  onDeleteBeneficiary: (id: number) => Promise<void>;
  onSaveStaff: (data: Omit<MedicalStaff, 'id'>) => Promise<number>;
  onDeleteStaff: (id: number) => Promise<void>;
  onUpsertRecord: (data: Omit<AttendanceRecord, 'id' | 'updatedAt'>) => Promise<void>;
  onBulkMark: (entries: Array<Omit<AttendanceRecord, 'id' | 'updatedAt'>>) => Promise<void>;
  onSaveLog: (data: Omit<FollowUpLog, 'id' | 'createdAt'>, id?: number) => Promise<void>;
  onDeleteLog: (id: number) => Promise<void>;
}

const STATUS_ORDER: AttendanceStatus[] = ['present', 'absent', 'excused', 'late', 'leave'];

function getWeekDates(baseDateStr: string): Array<{ date: string; dayLabel: string; shortNum: string }> {
  const base = new Date(`${baseDateStr}T12:00:00`);
  const dow = base.getDay();
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const mon = new Date(base);
  mon.setDate(base.getDate() + diffToMon);
  const labels = ['الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  return labels.map((dayLabel, i) => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    return { date: iso, dayLabel, shortNum: `${d.getDate()}/${d.getMonth() + 1}` };
  });
}

function getMonthDates(monthStr: string): Array<{ date: string; dayNum: number }> {
  const [y, m] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const out: Array<{ date: string; dayNum: number }> = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(y, m - 1, day, 12);
    if (d.getDay() === 0) continue;
    out.push({ date: d.toISOString().slice(0, 10), dayNum: day });
  }
  return out;
}

export const AttendanceTrackingPage: React.FC<AttendanceTrackingPageProps> = ({
  settings,
  beneficiaries,
  staff,
  records,
  logs,
  adminStatus,
  adminUnlocked,
  onVerifyAdminLogin,
  onSetupAdmin,
  onAdminUnlocked,
  onSaveBeneficiary,
  onDeleteBeneficiary,
  onSaveStaff,
  onDeleteStaff,
  onUpsertRecord,
  onBulkMark,
  onSaveLog,
  onDeleteLog,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const monthStartIso = `${todayIso.slice(0, 7)}-01`;

  // STRICT SEPARATION: Beneficiaries space vs Staff space
  const [workspace, setWorkspace] = useState<AttendancePersonType>('beneficiary');
  const [tab, setTab] = useState<'daily' | 'matrix' | 'logs' | 'report'>('daily');
  const [quickStaffOpen, setQuickStaffOpen] = useState(false);
  const [quickDeleteStaffOpen, setQuickDeleteStaffOpen] = useState(false);

  // Shared Date / Period / Filter Controls
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [rangeStart, setRangeStart] = useState<string>(monthStartIso);
  const [rangeEnd, setRangeEnd] = useState<string>(todayIso);
  const [period, setPeriod] = useState<AttendancePeriod>('morning');
  const [personSearch, setPersonSearch] = useState<string>('');
  const [savingBulk, setSavingBulk] = useState(false);

  // Space-specific sub-filters
  const [benDisabilityFilter, setBenDisabilityFilter] = useState<'ALL' | DisabilityType>('ALL');
  const [staffCatFilter, setStaffCatFilter] = useState<'ALL' | 'EDUCATORS_DIRECTOR' | StaffCategory>('ALL');

  // Matrix Controls
  const [matrixMode, setMatrixMode] = useState<'weekly' | 'monthly'>('weekly');
  const [matrixMonth, setMatrixMonth] = useState<string>(todayIso.slice(0, 7));

  // Follow-up Log Modal
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [editingLogId, setEditingLogId] = useState<number | undefined>();
  const [logForm, setLogForm] = useState<Omit<FollowUpLog, 'id' | 'createdAt'>>({
    personType: 'beneficiary',
    personId: beneficiaries[0]?.id ?? 0,
    logDate: todayIso,
    periodType: 'daily',
    behaviorMood: '',
    progressNote: '',
    guardianFeedback: '',
    guardianContacted: false,
    recordedBy: settings.directorName,
  });

  // Report Narrative
  const [reportScope, setReportScope] = useState<'day' | 'week' | 'month' | 'all'>('month');
  const [humanMessageBen, setHumanMessageBen] = useState(
    'وراء كل سجل حضور طفلٌ يخطو خطواته بثقة وأسرةٌ تشاركنا الأمل؛ مواظبة أطفالنا هي ثمرة الرعاية الإنسانية والتربوية المشتركة.'
  );
  const [humanMessageStaff, setHumanMessageStaff] = useState(
    'يعكس انضباط الأطر الطبية وشبه الطبية والمربيات والعاملات والإدارة عمق الالتزام المهني والإنساني بخدمة الأطفال ذوي الإعاقة بالمركز.'
  );
  const [recommendations, setRecommendations] = useState(
    'تعزيز التواصل الاستباقي مع الأسر في حالات الغياب المتكرر، وتثمين الانضباط اليومي للأطر والموظفين.'
  );
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingSheet, setExportingSheet] = useState<ExcelOrOdsFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const isBenSpace = workspace === 'beneficiary';
  const isStaffAttendanceLocked = !isBenSpace && adminStatus.protectedZones.attendanceControl && !adminUnlocked;

  const runOfficeExport = async (fmt: ExcelOrOdsFormat, fn: () => Promise<void>) => {
    setExportError(null);
    setExportingSheet(fmt);
    try {
      await fn();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير سجل الغياب والإحصائيات.');
    } finally {
      setExportingSheet(null);
    }
  };

  const recordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of records) {
      map.set(`${r.personType}:${r.personId}:${r.date}:${r.period}`, r);
    }
    return map;
  }, [records]);

  const getRec = (personType: AttendancePersonType, personId: number, date: string, per: AttendancePeriod) =>
    recordMap.get(`${personType}:${personId}:${date}:${per}`);

  // Space-scoped records (NEVER mixes staff and beneficiaries)
  const spaceRecords = useMemo(
    () => records.filter((r) => r.personType === workspace),
    [records, workspace]
  );

  const spaceRangeRecords = useMemo(
    () =>
      spaceRecords.filter((r) => {
        if (rangeStart && r.date < rangeStart) return false;
        if (rangeEnd && r.date > rangeEnd) return false;
        return true;
      }),
    [spaceRecords, rangeStart, rangeEnd]
  );

  // Scoped entries for Quick Entry Grid & Matrix
  const scopedEntries = useMemo(() => {
    const q = personSearch.trim().toLowerCase();
    if (isBenSpace) {
      return beneficiaries
        .filter((b) => !b.isArchived)
        .filter((b) => benDisabilityFilter === 'ALL' || b.disabilityType === benDisabilityFilter)
        .filter(
          (b) =>
            !q ||
            b.fullName.toLowerCase().includes(q) ||
            b.guardianName.toLowerCase().includes(q) ||
            b.disabilityType.toLowerCase().includes(q)
        )
        .map((b) => ({
          personType: 'beneficiary' as AttendancePersonType,
          personId: b.id,
          name: b.fullName,
          subtitle: `ولي الأمر: ${b.guardianName} · رمز ${b.disabilityType} (${b.disabilitySeverity})`,
          groupLabel: DISABILITY_TYPE_LABELS[b.disabilityType].short,
          phone: b.guardianPhone,
        }));
    }
    return staff
      .filter((s) => !s.isArchived)
      .filter((s) => {
        if (staffCatFilter === 'ALL') return true;
        if (staffCatFilter === 'EDUCATORS_DIRECTOR') {
          return s.staffCategory === 'تربوي' || s.specialty.includes('مدير');
        }
        return s.staffCategory === staffCatFilter;
      })
      .filter(
        (s) =>
          !q ||
          s.fullName.toLowerCase().includes(q) ||
          s.specialty.toLowerCase().includes(q) ||
          s.staffCategory.toLowerCase().includes(q)
      )
      .map((s) => ({
        personType: 'staff' as AttendancePersonType,
        personId: s.id,
        name: s.fullName,
        subtitle: `${s.specialty} · ${s.contractType}`,
        groupLabel: s.staffCategory,
        phone: s.phone,
      }));
  }, [isBenSpace, beneficiaries, staff, benDisabilityFilter, staffCatFilter, personSearch]);

  // Live Daily KPI summary for active space only
  const dailySummary = useMemo(() => {
    const counts: Record<AttendanceStatus | 'unmarked', number> = {
      present: 0,
      absent: 0,
      excused: 0,
      late: 0,
      leave: 0,
      unmarked: 0,
    };
    for (const row of scopedEntries) {
      const rec = getRec(row.personType, row.personId, selectedDate, period);
      if (rec) counts[rec.status] += 1;
      else counts.unmarked += 1;
    }
    const marked = scopedEntries.length - counts.unmarked;
    const ratePct = marked > 0 ? computePercentage(counts.present + counts.late, marked) : '0.0';
    return { ...counts, marked, ratePct };
  }, [scopedEntries, selectedDate, period, recordMap]);

  // Space-scoped analytics & charts
  const analytics = useMemo(() => {
    const bySubGroup = isBenSpace
      ? OFFICIAL_DISABILITY_CODES.map((code) => {
          const ids = new Set(beneficiaries.filter((b) => b.disabilityType === code).map((b) => b.id));
          const list = spaceRangeRecords.filter((r) => ids.has(r.personId));
          const present = list.filter((r) => r.status === 'present' || r.status === 'late').length;
          const absent = list.filter((r) => r.status === 'absent').length;
          const excused = list.filter((r) => r.status === 'excused').length;
          const total = list.length;
          const rateNum = total > 0 ? (present / total) * 100 : 0;
          return {
            key: code,
            label: DISABILITY_TYPE_LABELS[code].short,
            countPeople: ids.size,
            present,
            absent,
            excused,
            total,
            rateNum,
            ratePct: total > 0 ? rateNum.toFixed(1) : '—',
          };
        }).filter((g) => g.countPeople > 0 || g.total > 0)
      : STAFF_CATEGORIES.map((cat) => {
          const ids = new Set(staff.filter((s) => s.staffCategory === cat).map((s) => s.id));
          const list = spaceRangeRecords.filter((r) => ids.has(r.personId));
          const present = list.filter((r) => r.status === 'present' || r.status === 'late').length;
          const absent = list.filter((r) => r.status === 'absent').length;
          const excused = list.filter((r) => r.status === 'excused').length;
          const total = list.length;
          const rateNum = total > 0 ? (present / total) * 100 : 0;
          return {
            key: cat,
            label: cat,
            countPeople: ids.size,
            present,
            absent,
            excused,
            total,
            rateNum,
            ratePct: total > 0 ? rateNum.toFixed(1) : '—',
          };
        });

    const personSummaries = isBenSpace
      ? beneficiaries.map((b) => {
          const list = spaceRangeRecords.filter((r) => r.personId === b.id);
          const present = list.filter((r) => r.status === 'present').length;
          const late = list.filter((r) => r.status === 'late').length;
          const excused = list.filter((r) => r.status === 'excused').length;
          const absent = list.filter((r) => r.status === 'absent').length;
          const leave = list.filter((r) => r.status === 'leave').length;
          const total = list.length;
          const ratePct = total > 0 ? computePercentage(present + late, total) : '—';
          return {
            personType: 'beneficiary' as AttendancePersonType,
            personId: b.id,
            name: b.fullName,
            group: 'المستفيدون',
            category: DISABILITY_TYPE_LABELS[b.disabilityType].short,
            present,
            absent,
            excused,
            late,
            leave,
            total,
            ratePct,
            isAlert: absent >= 2 || absent + excused >= 3,
          };
        })
      : staff.map((s) => {
          const list = spaceRangeRecords.filter((r) => r.personId === s.id);
          const present = list.filter((r) => r.status === 'present').length;
          const late = list.filter((r) => r.status === 'late').length;
          const excused = list.filter((r) => r.status === 'excused').length;
          const absent = list.filter((r) => r.status === 'absent').length;
          const leave = list.filter((r) => r.status === 'leave').length;
          const total = list.length;
          const ratePct = total > 0 ? computePercentage(present + late, total) : '—';
          return {
            personType: 'staff' as AttendancePersonType,
            personId: s.id,
            name: s.fullName,
            group: 'الأطر والموظفون',
            category: s.staffCategory,
            present,
            absent,
            excused,
            late,
            leave,
            total,
            ratePct,
            isAlert: absent >= 2 || absent + excused >= 3,
          };
        });

    const alerts = personSummaries
      .filter((p) => p.isAlert)
      .sort((a, b) => b.absent - a.absent || b.excused - a.excused);

    const topAbsences = [...personSummaries]
      .filter((p) => p.absent + p.excused > 0)
      .sort((a, b) => b.absent + b.excused - (a.absent + a.excused))
      .slice(0, 6);

    const maxAbs = Math.max(1, ...topAbsences.map((p) => p.absent + p.excused));

    return { bySubGroup, personSummaries, alerts, topAbsences, maxAbs };
  }, [isBenSpace, beneficiaries, staff, spaceRangeRecords]);

  // Quick badge counts for both spaces on today's date
  const todayStatsBen = useMemo(() => {
    const marked = beneficiaries.filter((b) => Boolean(getRec('beneficiary', b.id, selectedDate, period))).length;
    const absent = beneficiaries.filter((b) => getRec('beneficiary', b.id, selectedDate, period)?.status === 'absent').length;
    return { marked, total: beneficiaries.length, absent };
  }, [beneficiaries, selectedDate, period, recordMap]);

  const todayStatsStaff = useMemo(() => {
    const marked = staff.filter((s) => Boolean(getRec('staff', s.id, selectedDate, period))).length;
    const absent = staff.filter((s) => getRec('staff', s.id, selectedDate, period)?.status === 'absent').length;
    return { marked, total: staff.length, absent };
  }, [staff, selectedDate, period, recordMap]);

  const handleSetStatus = async (
    personType: AttendancePersonType,
    personId: number,
    status: AttendanceStatus,
    date = selectedDate
  ) => {
    if (personType === 'staff' && adminStatus.protectedZones.attendanceControl && !adminUnlocked) return;
    const existing = getRec(personType, personId, date, period);
    const defaultIn = period === 'morning' ? (personType === 'staff' ? '08:30' : '08:45') : '14:00';
    const defaultOut = period === 'morning' ? (personType === 'staff' ? '12:30' : '12:00') : '17:00';
    await onUpsertRecord({
      personType,
      personId,
      date,
      period,
      status,
      arrivalTime: status === 'present' || status === 'late' ? existing?.arrivalTime || defaultIn : '',
      departureTime: status === 'present' || status === 'late' ? existing?.departureTime || defaultOut : '',
      reason: existing?.reason || '',
      notes: existing?.notes || '',
      recordedBy: settings.directorName,
    });
  };

  const handleMarkAllPresent = async () => {
    if (scopedEntries.length === 0 || isStaffAttendanceLocked) return;
    setSavingBulk(true);
    try {
      const defaultIn = period === 'morning' ? (isBenSpace ? '08:45' : '08:30') : '14:00';
      const defaultOut = period === 'morning' ? (isBenSpace ? '12:00' : '12:30') : '17:00';
      await onBulkMark(
        scopedEntries.map((row) => {
          const existing = getRec(row.personType, row.personId, selectedDate, period);
          return {
            personType: row.personType,
            personId: row.personId,
            date: selectedDate,
            period,
            status: 'present',
            arrivalTime: existing?.arrivalTime || defaultIn,
            departureTime: existing?.departureTime || defaultOut,
            reason: '',
            notes: existing?.notes || '',
            recordedBy: settings.directorName,
          };
        })
      );
    } finally {
      setSavingBulk(false);
    }
  };

  // Matrix columns
  const matrixCols = useMemo(() => {
    if (matrixMode === 'weekly') {
      return getWeekDates(selectedDate).map((w) => ({
        date: w.date,
        head: w.dayLabel,
        sub: w.shortNum,
      }));
    }
    return getMonthDates(matrixMonth).map((m) => ({
      date: m.date,
      head: String(m.dayNum),
      sub: '',
    }));
  }, [matrixMode, selectedDate, matrixMonth]);

  const cycleCellStatus = async (personType: AttendancePersonType, personId: number, date: string) => {
    const existing = getRec(personType, personId, date, period);
    const nextIdx = existing ? (STATUS_ORDER.indexOf(existing.status) + 1) % STATUS_ORDER.length : 0;
    await handleSetStatus(personType, personId, STATUS_ORDER[nextIdx], date);
  };

  // Scoped logs
  const visibleLogs = useMemo(
    () => logs.filter((l) => l.personType === workspace),
    [logs, workspace]
  );

  // Report filtered data (strictly scoped to active workspace)
  const reportData = useMemo(() => {
    const weekSet = new Set(getWeekDates(selectedDate).map((w) => w.date));
    let filtered = spaceRecords;
    let label = `جميع السجلات المسجلة (${spaceRecords.length} تسجيلاً)`;
    if (reportScope === 'day') {
      filtered = spaceRecords.filter((r) => r.date === selectedDate);
      label = `التقرير اليومي — ${formatDateAr(selectedDate)}`;
    } else if (reportScope === 'week') {
      filtered = spaceRecords.filter((r) => weekSet.has(r.date));
      const wk = getWeekDates(selectedDate);
      label = `التقرير الأسبوعي — من ${formatDateAr(wk[0].date)} إلى ${formatDateAr(wk[wk.length - 1].date)}`;
    } else if (reportScope === 'month') {
      filtered = spaceRecords.filter((r) => r.date.startsWith(matrixMonth));
      label = `التقرير الشهري — ${matrixMonth}`;
    }

    const filteredLogs =
      reportScope === 'day'
        ? visibleLogs.filter((l) => l.logDate === selectedDate)
        : reportScope === 'week'
        ? visibleLogs.filter((l) => weekSet.has(l.logDate))
        : reportScope === 'month'
        ? visibleLogs.filter((l) => l.logDate.startsWith(matrixMonth))
        : visibleLogs;

    return { records: filtered, logs: filteredLogs, label };
  }, [spaceRecords, visibleLogs, reportScope, selectedDate, matrixMonth]);

  const computeStats = (list: AttendanceRecord[], personType: AttendancePersonType, personId: number) => {
    const items = list.filter((r) => r.personType === personType && r.personId === personId);
    const present = items.filter((r) => r.status === 'present').length;
    const late = items.filter((r) => r.status === 'late').length;
    const excused = items.filter((r) => r.status === 'excused').length;
    const absent = items.filter((r) => r.status === 'absent').length;
    const leave = items.filter((r) => r.status === 'leave').length;
    const total = items.length;
    const rate = total > 0 ? computePercentage(present + late, total) : '—';
    return { present, late, excused, absent, leave, total, rate };
  };

  const medicalStaff = staff.filter((s) => s.staffCategory === 'طبي وشبه طبي');
  const nonMedicalStaff = staff.filter((s) => s.staffCategory !== 'طبي وشبه طبي');

  const openAddLog = () => {
    setEditingLogId(undefined);
    setLogForm({
      personType: workspace,
      personId: isBenSpace ? beneficiaries[0]?.id ?? 0 : staff[0]?.id ?? 0,
      logDate: selectedDate,
      periodType: 'daily',
      behaviorMood: '',
      progressNote: '',
      guardianFeedback: '',
      guardianContacted: false,
      recordedBy: settings.directorName,
    });
    setLogModalOpen(true);
  };

  const openEditLog = (l: FollowUpLog) => {
    setEditingLogId(l.id);
    setLogForm({
      personType: l.personType,
      personId: l.personId,
      logDate: l.logDate,
      periodType: l.periodType,
      behaviorMood: l.behaviorMood,
      progressNote: l.progressNote,
      guardianFeedback: l.guardianFeedback,
      guardianContacted: l.guardianContacted,
      recordedBy: l.recordedBy,
    });
    setLogModalOpen(true);
  };

  const activeHumanMessage = isBenSpace ? humanMessageBen : humanMessageStaff;
  const setActiveHumanMessage = isBenSpace ? setHumanMessageBen : setHumanMessageStaff;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="no-print pb-4 border-b border-[#DCE3EC]">
        <h1 className="font-display font-bold text-2xl text-[#102A43]">
          مسك الغياب والإحصائيات
        </h1>
        <p className="text-sm text-[#52606D] mt-1">
          تم الفصل الكامل بين فضاء المستفيدين وفضاء الأطر والموظفين ليتم مسك الغياب وتتبع الإحصائيات والتقارير لكل فئة في مكانها الخاص
        </p>
      </div>

      {/* Prominent Workspace Separation Switcher */}
      <div className="no-print grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setWorkspace('beneficiary');
            setPersonSearch('');
          }}
          className={`text-right p-4 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-4 ${
            isBenSpace
              ? 'bg-[#0F766E] text-white border-[#0F766E]'
              : 'bg-white text-[#102A43] border-[#DCE3EC] hover:bg-[#F8FAFC]'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                isBenSpace ? 'bg-white/15 text-white' : 'bg-[#E6F4F1] text-[#0F766E]'
              }`}
            >
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-base">فضاء المستفيدين (الأطفال)</p>
              <p className={`text-xs mt-0.5 tabular-nums ${isBenSpace ? 'text-teal-50' : 'text-[#52606D]'}`}>
                {beneficiaries.length} طفل · مسجَّل اليوم: {todayStatsBen.marked}/{todayStatsBen.total}
                {todayStatsBen.absent > 0 ? ` · ${todayStatsBen.absent} غائب` : ''}
              </p>
            </div>
          </div>
          <span className={`text-xs font-medium shrink-0 ${isBenSpace ? 'text-white' : 'text-[#0F766E]'}`}>
            {isBenSpace ? 'نشط الآن' : 'دخول ←'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setWorkspace('staff');
            setPersonSearch('');
          }}
          className={`text-right p-4 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-4 ${
            !isBenSpace
              ? 'bg-[#102A43] text-white border-[#102A43]'
              : 'bg-white text-[#102A43] border-[#DCE3EC] hover:bg-[#F8FAFC]'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                !isBenSpace ? 'bg-white/15 text-[#5EEAD4]' : 'bg-[#EEF2F6] text-[#102A43]'
              }`}
            >
              <Stethoscope className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-base flex items-center gap-1.5">
                <span>فضاء الأطر والموظفين</span>
                {adminStatus.protectedZones.attendanceControl && !adminUnlocked && (
                  <Lock className="w-3.5 h-3.5 shrink-0 opacity-85" aria-label="فضاء محمي بكلمة مرور" />
                )}
              </p>
              <p className={`text-xs mt-0.5 tabular-nums ${!isBenSpace ? 'text-slate-300' : 'text-[#52606D]'}`}>
                {staff.length} إطار وعاملة · مسجَّل اليوم: {todayStatsStaff.marked}/{todayStatsStaff.total}
                {todayStatsStaff.absent > 0 ? ` · ${todayStatsStaff.absent} غائب` : ''}
              </p>
            </div>
          </div>
          <span className={`text-xs font-medium shrink-0 inline-flex items-center gap-1 ${!isBenSpace ? 'text-[#5EEAD4]' : 'text-[#102A43]'}`}>
            {adminStatus.protectedZones.attendanceControl && !adminUnlocked && <Lock className="w-3 h-3" />}
            <span>{!isBenSpace ? 'نشط الآن' : 'دخول ←'}</span>
          </span>
        </button>
      </div>

      {exportError && (
        <div className="no-print p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
          {exportError}
        </div>
      )}

      {isStaffAttendanceLocked ? (
        <AdminGate
          zoneLabel="فضاء الأطر والموظفين (الغياب والمواظبة)"
          description="مسك وضبط حضور وغياب الأطر التربوية والطبية وشبه الطبية والإدارة محمي بكلمة مرور المشرف."
          adminStatus={adminStatus}
          adminUnlocked={adminUnlocked}
          onVerifyLogin={onVerifyAdminLogin}
          onSetupAdmin={onSetupAdmin}
          onUnlocked={onAdminUnlocked}
        >
          <></>
        </AdminGate>
      ) : (
        <>
      {/* Section Sub-Tabs + Workspace Add Action */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
          {([
            { id: 'daily', label: 'المسك السريع والإحصائيات' },
            { id: 'matrix', label: 'الشبكة الأسبوعية / الشهرية' },
            { id: 'logs', label: isBenSpace ? `سجل التتبع الأسري (${visibleLogs.length})` : `سجل التتبع المهني (${visibleLogs.length})` },
            { id: 'report', label: isBenSpace ? 'تقرير مواظبة المستفيدين' : 'تقرير مواظبة الأطر' },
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

        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs font-medium text-[#52606D]">
            القسم النشط:{' '}
            <strong className={isBenSpace ? 'text-[#0F766E]' : 'text-[#102A43]'}>
              {isBenSpace ? 'فضاء المستفيدين' : 'فضاء الأطر والمربيات والإدارة'}
            </strong>
          </p>
          {!isBenSpace && (
            <>
              <button
                type="button"
                onClick={() => setQuickStaffOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>إضافة إطار / مربية / موظف</span>
              </button>
              <button
                type="button"
                disabled={staff.length === 0}
                onClick={() => setQuickDeleteStaffOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-800 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <UserMinus className="w-3.5 h-3.5" />
                <span>حذف إطار / موظف</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ==================== TAB 1: QUICK ENTRY & LIVE ANALYTICS ==================== */}
      {tab === 'daily' && (
        <div className="space-y-4">
          {/* Live Daily KPI Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white border border-[#DCE3EC] rounded-xl px-4 py-3">
              <p className="text-xs text-[#52606D]">
                {isBenSpace ? 'حضور المستفيدين اليوم' : 'حضور الأطر اليوم'}
              </p>
              <p className={`font-display font-bold text-2xl mt-0.5 tabular-nums ${isBenSpace ? 'text-[#0F766E]' : 'text-[#102A43]'}`}>
                {dailySummary.ratePct}%
              </p>
              <div className="w-full h-1.5 bg-[#E6F4F1] rounded-full mt-2 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${isBenSpace ? 'bg-[#0F766E]' : 'bg-[#102A43]'}`}
                  style={{ width: `${Math.min(100, Number(dailySummary.ratePct))}%` }}
                />
              </div>
            </div>
            {[
              { label: 'حاضر', val: dailySummary.present, cls: 'text-[#0F766E]' },
              { label: 'متأخر', val: dailySummary.late, cls: 'text-sky-700' },
              { label: 'غياب مبرر', val: dailySummary.excused, cls: 'text-amber-700' },
              { label: 'غياب غير مبرر', val: dailySummary.absent, cls: 'text-rose-700' },
              { label: 'تنبيهات متكررة', val: analytics.alerts.length, cls: analytics.alerts.length > 0 ? 'text-rose-700' : 'text-[#102A43]' },
            ].map((item) => (
              <div key={item.label} className="bg-white border border-[#DCE3EC] rounded-xl px-4 py-3">
                <p className="text-xs text-[#52606D]">{item.label}</p>
                <p className={`font-display font-bold text-2xl mt-0.5 tabular-nums ${item.cls}`}>{item.val}</p>
                <p className="text-[11px] text-[#64748B] mt-1 tabular-nums">
                  {item.label === 'تنبيهات متكررة' ? 'خلال الفترة المحددة' : `من ${scopedEntries.length} ${isBenSpace ? 'طفل' : 'إطار'}`}
                </p>
              </div>
            ))}
          </div>

          {/* Alerts scoped strictly to active space */}
          {analytics.alerts.length > 0 && (
            <div className="no-print bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-display font-bold text-sm text-rose-900">
                    {isBenSpace ? 'تنبيهات غياب المستفيدين' : 'تنبيهات غياب الأطر والموظفين'} ({analytics.alerts.length})
                  </p>
                  <p className="text-xs text-rose-800 mt-0.5 leading-relaxed">
                    {analytics.alerts
                      .slice(0, 5)
                      .map((a) => `${a.name} (${a.absent} غير مبرر، ${a.excused} مبرر)`)
                      .join(' · ')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={openAddLog}
                className="px-3 py-1.5 bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isBenSpace ? 'توثيق تواصل مع ولي الأمر' : 'توثيق متابعة مهنية'}
              </button>
            </div>
          )}

          {/* Compact Space-Scoped Analytics & Charts */}
          <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EEF2F6]">
                <h2 className="font-display font-bold text-sm text-[#102A43]">
                  {isBenSpace ? 'المواظبة حسب نوع الإعاقة' : 'المواظبة حسب فئة الأطر'}
                </h2>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#52606D]">من</span>
                  <input
                    type="date"
                    value={rangeStart}
                    onChange={(e) => setRangeStart(e.target.value)}
                    className="px-2 py-1 border border-[#DCE3EC] rounded font-mono-num text-[11px]"
                  />
                  <span className="text-[#52606D]">إلى</span>
                  <input
                    type="date"
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(e.target.value)}
                    className="px-2 py-1 border border-[#DCE3EC] rounded font-mono-num text-[11px]"
                  />
                </div>
              </div>
              <div className="space-y-2.5">
                {analytics.bySubGroup.map((cat) => (
                  <div key={cat.key}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-[#102A43]">
                        {cat.label}{' '}
                        <span className="text-[#64748B] font-normal">({cat.countPeople})</span>
                      </span>
                      <span className="text-[#52606D] tabular-nums">
                        {cat.ratePct === '—' ? 'لا سجلات' : `${cat.ratePct}% حضور`} · {cat.absent} غائب · {cat.excused} مبرر
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          cat.total === 0 ? 'bg-slate-200' : cat.rateNum >= 85 ? 'bg-[#0F766E]' : cat.rateNum >= 65 ? 'bg-amber-600' : 'bg-rose-700'
                        }`}
                        style={{ width: `${cat.total === 0 ? 0 : Math.max(4, cat.rateNum)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EEF2F6]">
                <h2 className="font-display font-bold text-sm text-[#102A43]">
                  {isBenSpace ? 'تفصيل الغيابات حسب المستفيد' : 'تفصيل الغيابات حسب الإطار'}
                </h2>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={exportingSheet !== null}
                    onClick={() =>
                      runOfficeExport('xlsx', () =>
                        exportAttendanceWorkbook(
                          spaceRangeRecords,
                          analytics.personSummaries,
                          beneficiaries,
                          staff,
                          'xlsx',
                          isBenSpace ? 'ملخص_مواظبة_المستفيدين' : 'ملخص_مواظبة_الأطر'
                        )
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>{exportingSheet === 'xlsx' ? '...' : 'Excel'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingSheet !== null}
                    onClick={() =>
                      runOfficeExport('ods', () =>
                        exportAttendanceWorkbook(
                          spaceRangeRecords,
                          analytics.personSummaries,
                          beneficiaries,
                          staff,
                          'ods',
                          isBenSpace ? 'ملخص_مواظبة_المستفيدين' : 'ملخص_مواظبة_الأطر'
                        )
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#102A43] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>{exportingSheet === 'ods' ? '...' : 'ODF (.ods)'}</span>
                  </button>
                </div>
              </div>
              {analytics.topAbsences.length === 0 ? (
                <p className="text-xs text-[#52606D] py-6 text-center">
                  لا توجد غيابات مسجلة في {isBenSpace ? 'فضاء المستفيدين' : 'فضاء الأطر'} خلال الفترة المختارة.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {analytics.topAbsences.map((p) => (
                    <div key={`${p.personType}-${p.personId}`}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-[#102A43] truncate">
                          {p.name}
                          <span className="text-[#64748B] font-normal mr-1.5">({p.category})</span>
                        </span>
                        <span className="tabular-nums shrink-0 mr-2">
                          <span className="text-rose-700 font-semibold">{p.absent} غير مبرر</span>
                          <span className="mx-1 text-[#CBD5E1]">·</span>
                          <span className="text-amber-700">{p.excused} مبرر</span>
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[#F1F5F9] rounded-full overflow-hidden flex">
                        <div className="h-full bg-rose-700" style={{ width: `${(p.absent / analytics.maxAbs) * 100}%` }} />
                        <div className="h-full bg-amber-500" style={{ width: `${(p.excused / analytics.maxAbs) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Quick Entry Toolbar */}
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                <button
                  type="button"
                  onClick={() => setPeriod('morning')}
                  className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${period === 'morning' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'}`}
                >
                  صباحاً
                </button>
                <button
                  type="button"
                  onClick={() => setPeriod('evening')}
                  className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${period === 'evening' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'}`}
                >
                  زوالاً
                </button>
              </div>

              {isBenSpace ? (
                <select
                  value={benDisabilityFilter}
                  onChange={(e) => setBenDisabilityFilter(e.target.value as 'ALL' | DisabilityType)}
                  className="px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white text-[#102A43]"
                >
                  <option value="ALL">جميع المستفيدين ({beneficiaries.length})</option>
                  {OFFICIAL_DISABILITY_CODES.map((code) => (
                    <option key={code} value={code}>
                      {DISABILITY_TYPE_LABELS[code].short} ({beneficiaries.filter((b) => b.disabilityType === code).length})
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={staffCatFilter}
                  onChange={(e) => setStaffCatFilter(e.target.value as 'ALL' | 'EDUCATORS_DIRECTOR' | StaffCategory)}
                  className="px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white text-[#102A43]"
                >
                  <option value="ALL">جميع الأطر والعاملات ({staff.length})</option>
                  <option value="EDUCATORS_DIRECTOR">
                    المربيات والمدير ({staff.filter((s) => s.staffCategory === 'تربوي' || s.specialty.includes('مدير')).length})
                  </option>
                  {STAFF_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat} ({staff.filter((s) => s.staffCategory === cat).length})
                    </option>
                  ))}
                </select>
              )}

              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={personSearch}
                  onChange={(e) => setPersonSearch(e.target.value)}
                  placeholder={isBenSpace ? 'بحث باسم طفل أو ولي أمر...' : 'بحث باسم إطار أو تخصص...'}
                  className="pr-9 pl-3 py-2 text-sm border border-[#DCE3EC] rounded-lg w-52 focus:outline-none focus:border-[#0F766E]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exportingSheet !== null}
                onClick={() =>
                  runOfficeExport('xlsx', () =>
                    exportAttendanceWorkbook(
                      spaceRangeRecords,
                      analytics.personSummaries,
                      beneficiaries,
                      staff,
                      'xlsx',
                      isBenSpace ? 'غياب_وحضور_المستفيدين' : 'غياب_وحضور_الأطر'
                    )
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
                <span>{exportingSheet === 'xlsx' ? '...' : 'Excel'}</span>
              </button>
              <button
                type="button"
                disabled={exportingSheet !== null}
                onClick={() =>
                  runOfficeExport('ods', () =>
                    exportAttendanceWorkbook(
                      spaceRangeRecords,
                      analytics.personSummaries,
                      beneficiaries,
                      staff,
                      'ods',
                      isBenSpace ? 'غياب_وحضور_المستفيدين' : 'غياب_وحضور_الأطر'
                    )
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#102A43]" />
                <span>{exportingSheet === 'ods' ? '...' : 'ODF (.ods)'}</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('report')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#102A43]" />
                <span>تقرير PDF</span>
              </button>
              <button
                type="button"
                onClick={handleMarkAllPresent}
                disabled={savingBulk}
                className={`inline-flex items-center gap-2 px-4 py-2 text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                  isBenSpace ? 'bg-[#0F766E] hover:bg-[#0B5D56]' : 'bg-[#102A43] hover:bg-[#1A3A5C]'
                }`}
              >
                <CheckCheck className="w-4 h-4" />
                <span>{savingBulk ? 'جاري التسجيل...' : isBenSpace ? 'تحديد كل المستفيدين حاضر' : 'تحديد كل الأطر حاضر'}</span>
              </button>
            </div>
          </div>

          {/* Entry Table */}
          <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F8FAFC] text-[#52606D] border-b border-[#DCE3EC]">
                  <tr>
                    <th className="py-3 px-4 text-right font-semibold min-w-[220px]">
                      {isBenSpace ? 'اسم الطفل المستفيد / ولي الأمر' : 'الاسم الكامل للإطار / التخصص'}
                    </th>
                    <th className="py-3 px-3 text-center font-semibold min-w-[280px]">حالة الحضور</th>
                    <th className="py-3 px-2 text-center font-semibold w-28">الدخول</th>
                    <th className="py-3 px-2 text-center font-semibold w-28">الخروج</th>
                    <th className="py-3 px-3 text-right font-semibold min-w-[200px]">المبرر / الملاحظة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {scopedEntries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-sm text-[#52606D]">
                        لا توجد نتائج مطابقة لخيارات البحث أو التصفية الحالية.
                      </td>
                    </tr>
                  ) : (
                    scopedEntries.map((row) => {
                      const rec = getRec(row.personType, row.personId, selectedDate, period);
                      return (
                        <tr key={`${row.personType}-${row.personId}`} className="hover:bg-[#F8FAFC]">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[#102A43]">{row.name}</span>
                              <span className="text-[10px] font-medium text-[#0F766E]">{row.groupLabel}</span>
                            </div>
                            <div className="text-xs text-[#52606D] mt-0.5">{row.subtitle}</div>
                            {row.phone && (
                              <div className="text-[11px] font-mono-num text-[#64748B] mt-0.5 inline-flex items-center gap-1">
                                <Phone className="w-3 h-3" />
                                <span>{row.phone}</span>
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <div className="inline-flex flex-wrap items-center justify-center gap-1">
                              {STATUS_ORDER.map((st) => {
                                const meta = ATTENDANCE_STATUS_META[st];
                                const active = rec?.status === st;
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => handleSetStatus(row.personType, row.personId, st)}
                                    className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                                      active
                                        ? meta.activeBg
                                        : 'bg-white border-[#DCE3EC] text-[#52606D] hover:bg-slate-50'
                                    }`}
                                  >
                                    {meta.label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <input
                              type="text"
                              dir="ltr"
                              maxLength={5}
                              placeholder="08:45"
                              value={rec?.arrivalTime || ''}
                              onChange={(e) => {
                                const cleaned = e.target.value.replace(/[^0-9:]/g, '').slice(0, 5);
                                onUpsertRecord({
                                  personType: row.personType,
                                  personId: row.personId,
                                  date: selectedDate,
                                  period,
                                  status: rec?.status || 'present',
                                  arrivalTime: cleaned,
                                  departureTime: rec?.departureTime || '',
                                  reason: rec?.reason || '',
                                  notes: rec?.notes || '',
                                  recordedBy: settings.directorName,
                                });
                              }}
                              className="w-28 min-w-[96px] px-2 py-1.5 text-xs border border-[#DCE3EC] rounded-md font-mono-num text-center tabular-nums"
                            />
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <input
                              type="text"
                              dir="ltr"
                              maxLength={5}
                              placeholder="12:00"
                              value={rec?.departureTime || ''}
                              onChange={(e) => {
                                const cleaned = e.target.value.replace(/[^0-9:]/g, '').slice(0, 5);
                                onUpsertRecord({
                                  personType: row.personType,
                                  personId: row.personId,
                                  date: selectedDate,
                                  period,
                                  status: rec?.status || 'present',
                                  arrivalTime: rec?.arrivalTime || '',
                                  departureTime: cleaned,
                                  reason: rec?.reason || '',
                                  notes: rec?.notes || '',
                                  recordedBy: settings.directorName,
                                });
                              }}
                              className="w-28 min-w-[96px] px-2 py-1.5 text-xs border border-[#DCE3EC] rounded-md font-mono-num text-center tabular-nums"
                            />
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                defaultValue={rec?.reason || ''}
                                key={`${row.personType}-${row.personId}-${selectedDate}-${period}-${rec?.id ?? 0}`}
                                placeholder="مبرر الغياب أو ملاحظة..."
                                onBlur={(e) => {
                                  if (e.target.value === (rec?.reason || '')) return;
                                  onUpsertRecord({
                                    personType: row.personType,
                                    personId: row.personId,
                                    date: selectedDate,
                                    period,
                                    status: rec?.status || 'present',
                                    arrivalTime: rec?.arrivalTime || '',
                                    departureTime: rec?.departureTime || '',
                                    reason: e.target.value,
                                    notes: rec?.notes || '',
                                    recordedBy: settings.directorName,
                                  });
                                }}
                                className="w-full px-2.5 py-1.5 text-xs border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
                              />
                              {row.personType === 'beneficiary' && rec?.status === 'absent' && row.phone && (
                                <button
                                  type="button"
                                  title={`إرسال إشعار غياب عبر واتساب إلى ولي الأمر (${row.phone})`}
                                  onClick={() => {
                                    const periodLabel = period === 'morning' ? 'الصباحية' : 'المسائية';
                                    const msg = `السلام عليكم، نُعلمكم من ${settings.centerNameAr} بتغيب الطفل(ة) ${row.name} عن الحصة ${periodLabel} ليوم ${selectedDate} بدون مبرر مسجل. نرجو منكم التواصل معنا لتأكيد السبب.`;
                                    openWhatsAppChat(row.phone, msg);
                                  }}
                                  className="shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#ECFDF5] text-[#15803D] border border-[#BBF7D0] hover:bg-[#DCFCE7] text-[11px] font-bold transition-colors"
                                >
                                  <MessageCircle size={13} />
                                  واتساب
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: WEEKLY / MONTHLY MATRIX ==================== */}
      {tab === 'matrix' && (
        <div className="space-y-4">
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                <button
                  type="button"
                  onClick={() => setMatrixMode('weekly')}
                  className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${matrixMode === 'weekly' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'}`}
                >
                  شبكة أسبوعية
                </button>
                <button
                  type="button"
                  onClick={() => setMatrixMode('monthly')}
                  className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${matrixMode === 'monthly' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'}`}
                >
                  شبكة شهرية
                </button>
              </div>

              {!isBenSpace && (
                <select
                  value={staffCatFilter}
                  onChange={(e) => setStaffCatFilter(e.target.value as 'ALL' | 'EDUCATORS_DIRECTOR' | StaffCategory)}
                  className="px-3 py-1.5 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                >
                  <option value="ALL">جميع الأطر ({staff.length})</option>
                  <option value="EDUCATORS_DIRECTOR">المربيات والمدير</option>
                  {STAFF_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              )}

              {matrixMode === 'weekly' ? (
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-3 py-1.5 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
                />
              ) : (
                <input
                  type="month"
                  value={matrixMonth}
                  onChange={(e) => setMatrixMonth(e.target.value)}
                  className="px-3 py-1.5 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
                />
              )}

              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as AttendancePeriod)}
                className="px-3 py-1.5 text-sm border border-[#DCE3EC] rounded-lg bg-white"
              >
                <option value="morning">صباحاً</option>
                <option value="evening">زوالاً</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exportingPdf}
                onClick={async () => {
                  setExportError(null);
                  setExportingPdf(true);
                  try {
                    await exportActivePrintContainerPdf(
                      isBenSpace ? 'شبكة_مواظبة_المستفيدين' : 'شبكة_مواظبة_الأطر',
                      {
                        landscape: true,
                        title: isBenSpace ? 'سجل المواظبة — الأطفال المستفيدون' : 'سجل المواظبة — الأطر والموظفون',
                      }
                    );
                  } catch (err) {
                    setExportError(err instanceof Error ? err.message : 'تعذر تصدير شبكة المواظبة بصيغة PDF.');
                  } finally {
                    setExportingPdf(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>{exportingPdf ? 'جاري التصدير...' : 'تصدير PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#102A43] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة الشبكة</span>
              </button>
            </div>
          </div>

          <p className="no-print text-xs text-[#52606D]">
            انقر على أي خلية لتدوير الحالة تلقائياً: <strong className="text-[#0F766E]">ح (حاضر)</strong> ←{' '}
            <strong className="text-rose-700">غ (غائب)</strong> ← <strong className="text-amber-700">م (مبرر)</strong> ←{' '}
            <strong className="text-sky-700">ت (متأخر)</strong> ← <strong className="text-slate-700">ر (رخصة)</strong>.
          </p>

          <div className="overflow-x-auto pb-4 print-only-container">
            <EditableSheet
              landscape
              exportFilename={isBenSpace ? 'شبكة_مواظبة_المستفيدين' : 'شبكة_مواظبة_الأطر'}
              exportTitle={isBenSpace ? 'سجل المواظبة — الأطفال المستفيدون' : 'سجل المواظبة — الأطر والموظفون'}
              label="الشبكة قابلة للتعديل المباشر قبل الطباعة — كما يمكنك النقر على الخلايا لتحديث الحالات في قاعدة البيانات"
            >
              <OfficialHeader settings={settings} compact />
              <div className="text-center my-3">
                <h2 className="font-display font-bold text-lg text-[#102A43]">
                  سجل المواظبة {matrixMode === 'weekly' ? 'الأسبوعي' : 'الشهري'} —{' '}
                  {isBenSpace ? 'الأطفال المستفيدون' : 'الأطر والموظفون والعاملات'}
                </h2>
                <p className="text-xs text-[#0F766E] font-display">
                  {period === 'morning' ? 'الفترة الصباحية' : 'الفترة الزوالية'} ·{' '}
                  {matrixMode === 'monthly' ? `شهر ${matrixMonth}` : `أسبوع ${matrixCols[0]?.date} إلى ${matrixCols[matrixCols.length - 1]?.date}`}
                </p>
              </div>

              <table className={matrixMode === 'monthly' ? 'text-[9.5px] text-center' : 'text-[12px] text-center'}>
                <thead>
                  <tr className={`${isBenSpace ? 'bg-[#0F766E]' : 'bg-[#102A43]'} text-white font-display`}>
                    <th className="p-1.5 text-right min-w-[140px]">الاسم الكامل</th>
                    {matrixCols.map((c) => (
                      <th key={c.date} className="p-1">
                        <div>{c.head}</div>
                        {c.sub && <div className="text-[8.5px] font-mono-num opacity-80">{c.sub}</div>}
                      </th>
                    ))}
                    <th className="p-1 bg-[#0F766E] w-7">ح</th>
                    <th className="p-1 bg-rose-700 w-7">غ</th>
                    <th className="p-1 bg-amber-600 w-7">م</th>
                    <th className="p-1 bg-[#1A3A5C] w-12">%</th>
                  </tr>
                </thead>
                <tbody>
                  {scopedEntries.map((row) => {
                    const colDates = new Set(matrixCols.map((c) => c.date));
                    const personRecords = spaceRecords.filter(
                      (r) =>
                        r.personId === row.personId &&
                        r.period === period &&
                        colDates.has(r.date)
                    );
                    const pCount = personRecords.filter((r) => r.status === 'present').length;
                    const lCount = personRecords.filter((r) => r.status === 'late').length;
                    const aCount = personRecords.filter((r) => r.status === 'absent').length;
                    const eCount = personRecords.filter((r) => r.status === 'excused').length;
                    const total = personRecords.length;
                    const rate = total > 0 ? `${computePercentage(pCount + lCount, total)}%` : '—';

                    return (
                      <tr key={row.personId}>
                        <td className="p-1.5 text-right font-semibold text-[#102A43]">{row.name}</td>
                        {matrixCols.map((c) => {
                          const rec = getRec(workspace, row.personId, c.date, period);
                          const meta = rec ? ATTENDANCE_STATUS_META[rec.status] : null;
                          return (
                            <td
                              key={c.date}
                              onClick={() => cycleCellStatus(workspace, row.personId, c.date)}
                              className={`p-1 font-display font-bold cursor-pointer select-none hover:bg-[#E6F4F1] ${meta ? meta.colorClass : 'text-slate-300'}`}
                            >
                              {meta ? meta.short : '·'}
                            </td>
                          );
                        })}
                        <td className="p-1 font-mono-num font-bold text-[#0F766E]">{pCount + lCount}</td>
                        <td className="p-1 font-mono-num font-bold text-rose-700">{aCount}</td>
                        <td className="p-1 font-mono-num font-bold text-amber-700">{eCount}</td>
                        <td className="p-1 font-mono-num font-bold text-[#102A43]">{rate}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <p className="text-[10px] text-[#475569] mt-2">
                مفتاح الرموز: ح = حاضر · غ = غائب · م = غياب مبرر · ت = متأخر (يُحتسب ضمن المواظبة) · ر = رخصة إدارية/مرضية.
              </p>
              <OfficialSignatures
                items={[
                  { title: 'مدير المركز', subtitle: settings.directorName },
                  { title: 'تأشير رئيسة الجمعية', subtitle: settings.presidentName },
                ]}
              />
            </EditableSheet>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: SCOPED FOLLOW-UP LOGS ==================== */}
      {tab === 'logs' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DCE3EC] rounded-xl p-4">
            <p className="text-sm font-medium text-[#102A43]">
              {isBenSpace ? 'سجل التتبع التربوي والتواصل مع أولياء الأمور' : 'سجل التتبع المهني والإداري للأطر والعاملات'} ({visibleLogs.length})
            </p>
            <button
              type="button"
              onClick={openAddLog}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-white text-sm font-medium rounded-lg cursor-pointer ${
                isBenSpace ? 'bg-[#0F766E] hover:bg-[#0B5D56]' : 'bg-[#102A43] hover:bg-[#1A3A5C]'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>{isBenSpace ? 'إضافة ملاحظة طفل / ولي أمر' : 'إضافة ملاحظة إطار / موظف'}</span>
            </button>
          </div>

          {visibleLogs.length === 0 ? (
            <div className="bg-white border border-[#DCE3EC] rounded-xl p-10 text-center">
              <HeartHandshake className="w-10 h-10 text-[#CBD5E1] mx-auto mb-2" />
              <p className="text-sm text-[#52606D]">
                لا توجد ملاحظات مسجلة في {isBenSpace ? 'فضاء المستفيدين' : 'فضاء الأطر'} بعد.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {visibleLogs.map((l) => {
                const personName = isBenSpace
                  ? beneficiaries.find((b) => b.id === l.personId)?.fullName || 'مستفيد'
                  : staff.find((s) => s.id === l.personId)?.fullName || 'إطار';
                const periodLabel = l.periodType === 'daily' ? 'تتبع يومي' : l.periodType === 'weekly' ? 'تتبع أسبوعي' : 'تتبع شهري';
                return (
                  <div key={l.id} className="bg-white border border-[#DCE3EC] rounded-xl p-5 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#EEF2F6]">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display font-bold text-[#102A43]">{personName}</span>
                            <span className="text-[11px] font-medium text-[#0F766E]">{periodLabel}</span>
                          </div>
                          <p className="text-xs text-[#64748B] font-mono-num mt-0.5">{formatDateAr(l.logDate)} · بقلم: {l.recordedBy || 'الإدارة'}</p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => openEditLog(l)} className="p-1.5 text-[#1A3A5C] hover:bg-slate-100 rounded-lg cursor-pointer"><Pencil className="w-4 h-4" /></button>
                          <button type="button" onClick={() => onDeleteLog(l.id)} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                      {l.behaviorMood && (
                        <p className="text-xs text-[#102A43] mt-3">
                          <strong>الحالة / التفاعل:</strong> {l.behaviorMood}
                        </p>
                      )}
                      {l.progressNote && (
                        <p className="text-sm text-[#334155] leading-6 mt-1.5">{l.progressNote}</p>
                      )}
                      {isBenSpace && (l.guardianFeedback || l.guardianContacted) && (
                        <div className="mt-3 p-3 bg-[#E6F4F1]/60 border border-[#0F766E]/25 rounded-lg text-xs text-[#102A43]">
                          <p className="font-display font-bold text-[#0F766E]">
                            {l.guardianContacted ? '✓ تم التواصل مع ولي الأمر' : 'ملاحظات الأسرة'}
                          </p>
                          {l.guardianFeedback && <p className="mt-1 leading-5">{l.guardianFeedback}</p>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: SCOPED REPORT (PDF / WORD) ==================== */}
      {tab === 'report' && (
        <div className="space-y-4">
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-[#102A43]">نطاق التقرير:</span>
                <select
                  value={reportScope}
                  onChange={(e) => setReportScope(e.target.value as typeof reportScope)}
                  className="px-3 py-1.5 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                >
                  <option value="day">اليوم ({selectedDate})</option>
                  <option value="week">هذا الأسبوع</option>
                  <option value="month">الشهر ({matrixMonth})</option>
                  <option value="all">كل السجلات المسجلة</option>
                </select>
                {reportScope === 'month' && (
                  <input type="month" value={matrixMonth} onChange={(e) => setMatrixMonth(e.target.value)} className="px-3 py-1.5 text-sm border border-[#DCE3EC] rounded-lg font-mono-num" />
                )}
                {(reportScope === 'day' || reportScope === 'week') && (
                  <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="px-3 py-1.5 text-sm border border-[#DCE3EC] rounded-lg font-mono-num" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingSheet !== null}
                  onClick={() =>
                    runOfficeExport('xlsx', () =>
                      exportAttendanceWorkbook(
                        reportData.records,
                        analytics.personSummaries,
                        beneficiaries,
                        staff,
                        'xlsx',
                        isBenSpace ? 'تقرير_مواظبة_المستفيدين' : 'تقرير_مواظبة_الأطر'
                      )
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
                  <span>{exportingSheet === 'xlsx' ? '...' : 'Excel'}</span>
                </button>
                <button
                  type="button"
                  disabled={exportingSheet !== null}
                  onClick={() =>
                    runOfficeExport('ods', () =>
                      exportAttendanceWorkbook(
                        reportData.records,
                        analytics.personSummaries,
                        beneficiaries,
                        staff,
                        'ods',
                        isBenSpace ? 'تقرير_مواظبة_المستفيدين' : 'تقرير_مواظبة_الأطر'
                      )
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#102A43]" />
                  <span>{exportingSheet === 'ods' ? '...' : 'ODF (.ods)'}</span>
                </button>
                <button
                  type="button"
                  disabled={exportingDocx}
                  onClick={async () => {
                    setExportError(null);
                    setExportingDocx(true);
                    try {
                      await exportAttendanceReportDocx(settings, {
                        periodLabel: reportData.label,
                        beneficiaries,
                        staff,
                        records: reportData.records,
                        logs: reportData.logs,
                        humanMessage: activeHumanMessage,
                        recommendations,
                        scope: isBenSpace ? 'beneficiaries' : 'staff',
                      });
                    } catch (err) {
                      setExportError(err instanceof Error ? err.message : 'تعذر تصدير تقرير المواظبة Word.');
                    } finally {
                      setExportingDocx(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#DCE3EC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileDown className="w-4 h-4 text-[#0F766E]" />
                  <span>{exportingDocx ? 'جاري التصدير...' : 'Word'}</span>
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={async () => {
                    setExportError(null);
                    setExportingPdf(true);
                    try {
                      await exportActivePrintContainerPdf(
                        isBenSpace ? 'تقرير_مواظبة_المستفيدين' : 'تقرير_مواظبة_الأطر',
                        {
                          landscape: false,
                          title: isBenSpace ? 'تقرير مواظبة وحضور الأطفال المستفيدين' : 'تقرير مواظبة وحضور الأطر والموظفين',
                        }
                      );
                    } catch (err) {
                      setExportError(err instanceof Error ? err.message : 'تعذر تصدير تقرير المواظبة بصيغة PDF.');
                    } finally {
                      setExportingPdf(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{exportingPdf ? 'جاري التصدير...' : 'تصدير PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#102A43] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#EEF2F6]">
              <div>
                <label className="block text-xs font-medium text-[#52606D] mb-1">الرسالة التقديمية</label>
                <textarea rows={2} value={activeHumanMessage} onChange={(e) => setActiveHumanMessage(e.target.value)} className="w-full px-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52606D] mb-1">التوصيات الإدارية والإنسانية</label>
                <textarea rows={2} value={recommendations} onChange={(e) => setRecommendations(e.target.value)} className="w-full px-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg" />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto pb-4 print-only-container">
            <EditableSheet
              exportFilename={isBenSpace ? 'تقرير_مواظبة_المستفيدين' : 'تقرير_مواظبة_الأطر'}
              exportTitle={isBenSpace ? 'تقرير مواظبة وحضور الأطفال المستفيدين' : 'تقرير مواظبة وحضور الأطر والموظفين'}
              label="التقرير مفروز حسب الفئة النشطة وقابل للتعديل المباشر قبل الطباعة"
            >
              <OfficialHeader settings={settings} compact />

              <div className="text-center my-4">
                <p className="font-display font-semibold text-xs text-[#0F766E]">
                  <CalendarCheck className="w-3.5 h-3.5 inline-block ml-1" />
                  الموسم الدراسي {settings.schoolYear}
                </p>
                <h2 className="font-display font-bold text-xl text-[#102A43] mt-1">
                  {isBenSpace
                    ? 'تقرير مواظبة وحضور الأطفال المستفيدين'
                    : 'تقرير مواظبة وحضور الأطر والموظفين'}
                </h2>
                <p className="text-xs text-[#475569] mt-0.5">{reportData.label}</p>
              </div>

              {activeHumanMessage && (
                <div className="my-3 px-4 py-2.5 bg-[#E6F4F1]/60 border border-[#0F766E]/30 rounded text-center text-[13.5px] leading-7 text-[#102A43] italic">
                  «{activeHumanMessage}»
                </div>
              )}

              {isBenSpace ? (
                <div className="mt-4">
                  <h3 className="font-display font-bold text-[13.5px] text-[#0F766E] mb-1.5">
                    لائحة مواظبة المستفيدين وأولياء أمورهم ({beneficiaries.length})
                  </h3>
                  <table className="text-[11px] text-center">
                    <thead>
                      <tr className="bg-[#0F766E] text-white font-display">
                        <th className="p-1.5 text-right">اسم الطفل المستفيد</th>
                        <th className="p-1.5 text-right">ولي الأمر / الهاتف</th>
                        <th className="p-1.5 w-11">حاضر</th>
                        <th className="p-1.5 w-11">متأخر</th>
                        <th className="p-1.5 w-11">مبرر</th>
                        <th className="p-1.5 w-11">غائب</th>
                        <th className="p-1.5 w-16">المواظبة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {beneficiaries.map((b) => {
                        const st = computeStats(reportData.records, 'beneficiary', b.id);
                        return (
                          <tr key={b.id}>
                            <td className="p-1.5 text-right font-semibold">{b.fullName}</td>
                            <td className="p-1.5 text-right">
                              {b.guardianName} {b.guardianPhone ? <span className="font-mono-num text-[10px] text-[#475569]">({b.guardianPhone})</span> : ''}
                            </td>
                            <td className="p-1.5 font-mono-num">{st.present}</td>
                            <td className="p-1.5 font-mono-num">{st.late}</td>
                            <td className="p-1.5 font-mono-num">{st.excused}</td>
                            <td className="p-1.5 font-mono-num">{st.absent}</td>
                            <td className="p-1.5 font-mono-num font-bold text-[#0F766E]">{st.rate === '—' ? '—' : `${st.rate}%`}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <>
                  <div className="mt-4">
                    <h3 className="font-display font-bold text-[13.5px] text-[#102A43] mb-1.5">
                      أولاً: الأطر الطبية وشبه الطبية ({medicalStaff.length})
                    </h3>
                    <table className="text-[11.5px] text-center">
                      <thead>
                        <tr className="bg-[#102A43] text-white font-display">
                          <th className="p-1.5 text-right">الاسم الكامل</th>
                          <th className="p-1.5">التخصص</th>
                          <th className="p-1.5 w-12">حاضر</th>
                          <th className="p-1.5 w-12">متأخر</th>
                          <th className="p-1.5 w-12">مبرر</th>
                          <th className="p-1.5 w-12">غائب</th>
                          <th className="p-1.5 w-16">المواظبة</th>
                        </tr>
                      </thead>
                      <tbody>
                        {medicalStaff.map((s) => {
                          const st = computeStats(reportData.records, 'staff', s.id);
                          return (
                            <tr key={s.id}>
                              <td className="p-1.5 text-right font-semibold">{s.fullName}</td>
                              <td className="p-1.5">{s.specialty}</td>
                              <td className="p-1.5 font-mono-num">{st.present}</td>
                              <td className="p-1.5 font-mono-num">{st.late}</td>
                              <td className="p-1.5 font-mono-num">{st.excused}</td>
                              <td className="p-1.5 font-mono-num">{st.absent}</td>
                              <td className="p-1.5 font-mono-num font-bold text-[#0F766E]">{st.rate === '—' ? '—' : `${st.rate}%`}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4">
                    <h3 className="font-display font-bold text-[13.5px] text-[#102A43] mb-1.5">
                      ثانياً: المربيات والإدارة والعاملات والدعم ({nonMedicalStaff.length})
                    </h3>
                    <table className="text-[11.5px] text-center">
                      <thead>
                        <tr className="bg-[#1A3A5C] text-white font-display">
                          <th className="p-1.5 text-right">الاسم الكامل</th>
                          <th className="p-1.5">الصفة / الفئة</th>
                          <th className="p-1.5 w-12">حاضر</th>
                          <th className="p-1.5 w-12">متأخر</th>
                          <th className="p-1.5 w-12">مبرر</th>
                          <th className="p-1.5 w-12">غائب</th>
                          <th className="p-1.5 w-16">المواظبة</th>
                        </tr>
                      </thead>
                      <tbody>
                        {nonMedicalStaff.map((s) => {
                          const st = computeStats(reportData.records, 'staff', s.id);
                          return (
                            <tr key={s.id}>
                              <td className="p-1.5 text-right font-semibold">{s.fullName}</td>
                              <td className="p-1.5">{s.specialty} ({s.staffCategory})</td>
                              <td className="p-1.5 font-mono-num">{st.present}</td>
                              <td className="p-1.5 font-mono-num">{st.late}</td>
                              <td className="p-1.5 font-mono-num">{st.excused}</td>
                              <td className="p-1.5 font-mono-num">{st.absent}</td>
                              <td className="p-1.5 font-mono-num font-bold text-[#0F766E]">{st.rate === '—' ? '—' : `${st.rate}%`}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {reportData.logs.length > 0 && (
                <div className="avoid-break mt-4">
                  <h3 className="font-display font-bold text-[13.5px] text-[#102A43] mb-1.5">
                    {isBenSpace ? 'مقتطفات التتبع التربوي والأسري' : 'مقتطفات التتبع المهني والإداري'}
                  </h3>
                  <table className="text-[11px]">
                    <thead>
                      <tr className="bg-[#F1F5F9] text-[#102A43] font-display">
                        <th className="p-1.5 w-24 text-center">التاريخ</th>
                        <th className="p-1.5 w-32 text-right">المعني بالأمر</th>
                        <th className="p-1.5 w-28 text-right">الحالة</th>
                        <th className="p-1.5 text-right">الملاحظة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportData.logs.slice(0, 8).map((l) => {
                        const name = isBenSpace
                          ? beneficiaries.find((b) => b.id === l.personId)?.fullName || 'مستفيد'
                          : staff.find((s) => s.id === l.personId)?.fullName || 'إطار';
                        return (
                          <tr key={l.id}>
                            <td className="p-1.5 text-center font-mono-num">{formatDateAr(l.logDate)}</td>
                            <td className="p-1.5 font-semibold">{name}</td>
                            <td className="p-1.5">{l.behaviorMood || '—'}</td>
                            <td className="p-1.5 leading-5">
                              {l.progressNote}
                              {isBenSpace && l.guardianFeedback && (
                                <span className="text-[#0F766E]"> — ولي الأمر: {l.guardianFeedback}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {recommendations && (
                <div className="avoid-break mt-4 p-3 bg-[#F8FAFC] border border-slate-300 rounded text-[12.5px] leading-7">
                  <strong className="font-display text-[#102A43]">توصيات إنسانية وإدارية: </strong>
                  {recommendations}
                </div>
              )}

              <OfficialSignatures
                items={[
                  { title: 'مدير المركز', subtitle: settings.directorName },
                  { title: 'تأشير رئيسة الجمعية', subtitle: settings.presidentName },
                ]}
              />
            </EditableSheet>
          </div>
        </div>
      )}
        </>
      )}

      {/* ==================== FOLLOW-UP LOG MODAL ==================== */}
      <Modal
        isOpen={logModalOpen}
        onClose={() => setLogModalOpen(false)}
        title={
          editingLogId
            ? 'تعديل بطاقة التتبع'
            : isBenSpace
            ? 'تسجيل ملاحظة تتبع طفل / ولي أمر'
            : 'تسجيل ملاحظة تتبع إطار / موظف'
        }
        maxWidth="max-w-xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!logForm.personId || !logForm.progressNote.trim()) return;
            await onSaveLog(logForm, editingLogId);
            setLogModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">
                {logForm.personType === 'beneficiary' ? 'الطفل المستفيد *' : 'الإطار / الموظف *'}
              </label>
              <select
                value={logForm.personId}
                onChange={(e) => setLogForm({ ...logForm, personId: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              >
                {(logForm.personType === 'beneficiary' ? beneficiaries : staff).map((p) => (
                  <option key={p.id} value={p.id}>{p.fullName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">التاريخ</label>
              <input type="date" value={logForm.logDate} onChange={(e) => setLogForm({ ...logForm, logDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#102A43] mb-1">نوع التتبع</label>
              <select
                value={logForm.periodType}
                onChange={(e) => setLogForm({ ...logForm, periodType: e.target.value as FollowUpLog['periodType'] })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              >
                <option value="daily">يومي</option>
                <option value="weekly">أسبوعي</option>
                <option value="monthly">شهري</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">الحالة / التفاعل / الانضباط</label>
            <input
              type="text"
              value={logForm.behaviorMood}
              onChange={(e) => setLogForm({ ...logForm, behaviorMood: e.target.value })}
              placeholder={logForm.personType === 'beneficiary' ? 'مثلاً: هادئ ومتجاوب، نشيط ومتفاعل...' : 'مثلاً: التزام ممتاز وروح تعاون...'}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">
              {logForm.personType === 'beneficiary' ? 'ملاحظة التتبع التربوي والنفسي *' : 'ملاحظة التتبع المهني والإداري *'}
            </label>
            <textarea
              required
              rows={3}
              value={logForm.progressNote}
              onChange={(e) => setLogForm({ ...logForm, progressNote: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>

          {logForm.personType === 'beneficiary' && (
            <div className="space-y-2 p-3 bg-[#E6F4F1]/50 border border-[#0F766E]/25 rounded-lg">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-[#0F766E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={logForm.guardianContacted}
                  onChange={(e) => setLogForm({ ...logForm, guardianContacted: e.target.checked })}
                  className="accent-[#0F766E] w-4 h-4"
                />
                <UserCheck className="w-4 h-4" />
                <span>تم التواصل مع ولي الأمر ومشاركة التحديث</span>
              </label>
              <textarea
                rows={2}
                value={logForm.guardianFeedback}
                onChange={(e) => setLogForm({ ...logForm, guardianFeedback: e.target.value })}
                placeholder="ملاحظات ولي الأمر، تفاعل الأسرة في البيت، أو توصيات مشتركة..."
                className="w-full px-3 py-2 text-sm bg-white border border-[#DCE3EC] rounded-lg"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setLogModalOpen(false)} className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer">إلغاء</button>
            <button type="submit" className="px-5 py-2 text-sm text-white bg-[#0F766E] rounded-lg cursor-pointer">حفظ بطاقة التتبع</button>
          </div>
        </form>
      </Modal>

      <QuickStaffModal
        isOpen={quickStaffOpen}
        onClose={() => setQuickStaffOpen(false)}
        onSaveStaff={onSaveStaff}
        onCreated={() => {
          setWorkspace('staff');
          setStaffCatFilter('ALL');
          setPersonSearch('');
        }}
      />

      <QuickDeletePersonModal
        isOpen={quickDeleteStaffOpen}
        onClose={() => setQuickDeleteStaffOpen(false)}
        mode="staff"
        items={staff}
        initialId={scopedEntries[0]?.personType === 'staff' ? scopedEntries[0].personId : staff[0]?.id}
        onDelete={onDeleteStaff}
      />
    </div>
  );
};
