import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Receipt,
  Stethoscope,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  DISABILITY_TYPE_LABELS,
  OFFICIAL_DISABILITY_CODES,
  SERVICE_DEFINITIONS,
  STAFF_CATEGORIES,
  type AppRoute,
  type AssociationSettings,
  type AttendanceRecord,
  type Beneficiary,
  type FinancialReceipt,
  type FinancialTransaction,
  type FollowUpLog,
  type IndividualProject,
  type LiteraryReport,
  type MedicalStaff,
  type PeriodicReport,
  type SkillAssessment,
  type VisitMinute,
  type WeeklyPlan,
} from '../types';
import { computePercentage, formatDateAr, formatMoney } from '../utils/tafqeet';

interface DashboardPageProps {
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
  staff: MedicalStaff[];
  receipts: FinancialReceipt[];
  financialTransactions?: FinancialTransaction[];
  visitMinutes: VisitMinute[];
  attendanceRecords?: AttendanceRecord[];
  assessments?: SkillAssessment[];
  projects?: IndividualProject[];
  weeklyPlans?: WeeklyPlan[];
  periodicReports?: PeriodicReport[];
  literaryReports?: LiteraryReport[];
  followUpLogs?: FollowUpLog[];
  onNavigate: (route: AppRoute) => void;
}

type PeriodFilter = 'today' | 'month' | 'season';

export const DashboardPage: React.FC<DashboardPageProps> = ({
  settings,
  beneficiaries,
  staff,
  receipts,
  financialTransactions = [],
  visitMinutes,
  attendanceRecords = [],
  assessments = [],
  projects = [],
  weeklyPlans = [],
  periodicReports = [],
  literaryReports = [],
  followUpLogs = [],
  onNavigate,
}) => {
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [activityTab, setActivityTab] = useState<'receipts' | 'minutes' | 'reports'>('receipts');

  const todayStr = new Date().toISOString().slice(0, 10);
  const currentMonthPrefix = todayStr.slice(0, 7);

  // Filtered attendance & receipts by selected period
  const filteredAttendance = useMemo(() => {
    if (period === 'today') return attendanceRecords.filter((r) => r.date === todayStr);
    if (period === 'month') return attendanceRecords.filter((r) => r.date.startsWith(currentMonthPrefix));
    return attendanceRecords;
  }, [attendanceRecords, period, todayStr, currentMonthPrefix]);

  const filteredReceipts = useMemo(() => {
    if (period === 'today') return receipts.filter((r) => r.receiptDate === todayStr);
    if (period === 'month') return receipts.filter((r) => r.receiptDate.startsWith(currentMonthPrefix));
    return receipts;
  }, [receipts, period, todayStr, currentMonthPrefix]);

  const financeSummary = useMemo(() => {
    const totalIncome = financialTransactions
      .filter((t) => t.kind === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const totalTxExpense = financialTransactions
      .filter((t) => t.kind === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const totalReceipts = receipts.reduce((s, r) => s + r.amount, 0);
    const totalExpense = totalTxExpense + totalReceipts;
    const netBalance = totalIncome - totalExpense;
    return { totalIncome, totalExpense, netBalance };
  }, [financialTransactions, receipts]);

  // Today's quick attendance
  const todayRecs = attendanceRecords.filter((r) => r.date === todayStr);
  const benPresentIds = new Set(
    todayRecs.filter((r) => r.personType === 'beneficiary' && (r.status === 'present' || r.status === 'late')).map((r) => r.personId)
  );
  const benAbsentIds = new Set(
    todayRecs.filter((r) => r.personType === 'beneficiary' && r.status === 'absent').map((r) => r.personId)
  );
  const staffPresentIds = new Set(
    todayRecs.filter((r) => r.personType === 'staff' && (r.status === 'present' || r.status === 'late')).map((r) => r.personId)
  );
  const staffAbsentIds = new Set(
    todayRecs.filter((r) => r.personType === 'staff' && r.status === 'absent').map((r) => r.personId)
  );

  // Period attendance rate
  const periodPresent = filteredAttendance.filter((r) => r.status === 'present' || r.status === 'late').length;
  const periodAbsent = filteredAttendance.filter((r) => r.status === 'absent').length;
  const periodExcused = filteredAttendance.filter((r) => r.status === 'excused').length;
  const periodAttendanceRate = computePercentage(periodPresent, filteredAttendance.length);

  // Beneficiary demographics
  const total = beneficiaries.length;
  const females = beneficiaries.filter((b) => b.gender === 'أنثى').length;
  const males = total - females;
  const femalePct = computePercentage(females, total);
  const avgAge = total > 0 ? (beneficiaries.reduce((s, b) => s + Number(b.age || 0), 0) / total).toFixed(1) : '0.0';

  const deepCount = beneficiaries.filter((b) => b.disabilitySeverity === 'عميقة').length;
  const moderateCount = beneficiaries.filter((b) => b.disabilitySeverity === 'متوسطة').length;
  const lightCount = beneficiaries.filter((b) => b.disabilitySeverity === 'خفيفة').length;

  // Age groups
  const ageGroups = [
    { label: 'أقل من 6 سنوات', count: beneficiaries.filter((b) => b.age < 6).length },
    { label: '6 - 12 سنة', count: beneficiaries.filter((b) => b.age >= 6 && b.age <= 12).length },
    { label: '13 - 18 سنة', count: beneficiaries.filter((b) => b.age >= 13 && b.age <= 18).length },
    { label: 'أكثر من 18 سنة', count: beneficiaries.filter((b) => b.age > 18).length },
  ];

  // Financial totals
  const totalFinancialAmount = filteredReceipts.reduce((sum, r) => sum + r.amount, 0);
  const allTimeFinancialAmount = receipts.reduce((sum, r) => sum + r.amount, 0);

  // Services stats
  const serviceStats = SERVICE_DEFINITIONS.map((s) => ({
    ...s,
    count: beneficiaries.filter((b) => b.services[s.key]).length,
  })).sort((a, b) => b.count - a.count);

  // Disability type stats
  const typeStats = OFFICIAL_DISABILITY_CODES.map((type) => ({
    type,
    label: DISABILITY_TYPE_LABELS[type].short,
    count: beneficiaries.filter((b) => b.disabilityType === type).length,
  }));

  // Staff breakdown by category
  const staffByCategory = STAFF_CATEGORIES.map((cat) => ({
    category: cat,
    count: staff.filter((s) => (s.staffCategory || 'طبي وشبه طبي') === cat).length,
  }));

  // 7-day attendance trend
  const last7DaysTrend = useMemo(() => {
    const dates = Array.from(new Set(attendanceRecords.map((r) => r.date)))
      .sort()
      .slice(-7);
    return dates.map((d) => {
      const dayRecs = attendanceRecords.filter((r) => r.date === d);
      const present = dayRecs.filter((r) => r.status === 'present' || r.status === 'late').length;
      const absent = dayRecs.filter((r) => r.status === 'absent').length;
      const pct = dayRecs.length > 0 ? Math.round((present / dayRecs.length) * 100) : 0;
      return { date: d, shortDate: d.slice(5), present, absent, total: dayRecs.length, pct };
    });
  }, [attendanceRecords]);

  // Actionable Alerts
  const frequentAbsenceAlerts = useMemo(() => {
    const counts: Record<string, { name: string; type: string; count: number }> = {};
    for (const r of attendanceRecords) {
      if (r.status === 'absent') {
        const key = `${r.personType}-${r.personId}`;
        if (!counts[key]) {
          const personName =
            r.personType === 'beneficiary'
              ? beneficiaries.find((b) => b.id === r.personId)?.fullName || `مستفيد #${r.personId}`
              : staff.find((s) => s.id === r.personId)?.fullName || `إطار #${r.personId}`;
          counts[key] = {
            name: personName,
            type: r.personType === 'beneficiary' ? 'مستفيد' : 'إطار',
            count: 0,
          };
        }
        counts[key].count++;
      }
    }
    return Object.values(counts)
      .filter((x) => x.count >= 2)
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }, [attendanceRecords]);

  const beneficiariesWithoutProject = useMemo(() => {
    const projectBenIds = new Set(projects.map((p) => p.beneficiaryId));
    return beneficiaries.filter((b) => !b.isArchived && !projectBenIds.has(b.id)).length;
  }, [beneficiaries, projects]);

  const consecutiveAbsenceAlerts = useMemo(() => {
    const alerts: Array<{ id: number; name: string; streak: number; lastDate: string }> = [];
    for (const b of beneficiaries.filter((x) => !x.isArchived)) {
      const absentDates = Array.from(
        new Set(
          attendanceRecords
            .filter((r) => r.personType === 'beneficiary' && r.personId === b.id && r.status === 'absent')
            .map((r) => r.date)
        )
      ).sort();
      if (absentDates.length < 3) continue;
      let maxStreak = 1;
      let curStreak = 1;
      for (let i = 1; i < absentDates.length; i++) {
        const prevMs = new Date(absentDates[i - 1]).getTime();
        const curMs = new Date(absentDates[i]).getTime();
        const diffDays = Math.round((curMs - prevMs) / 86400000);
        if (diffDays <= 2) {
          curStreak++;
          if (curStreak > maxStreak) maxStreak = curStreak;
        } else {
          curStreak = 1;
        }
      }
      if (maxStreak >= 3) {
        alerts.push({ id: b.id, name: b.fullName, streak: maxStreak, lastDate: absentDates[absentDates.length - 1] });
      }
    }
    return alerts;
  }, [beneficiaries, attendanceRecords]);

  const expiringContractsAlerts = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const alerts: Array<{ id: number; name: string; specialty: string; endDate: string; daysLeft: number }> = [];
    for (const s of staff.filter((x) => !x.isArchived && x.contractEndDate)) {
      const end = new Date(s.contractEndDate!);
      end.setHours(0, 0, 0, 0);
      const daysLeft = Math.round((end.getTime() - now.getTime()) / 86400000);
      if (daysLeft <= 30) {
        alerts.push({ id: s.id, name: s.fullName, specialty: s.specialty, endDate: s.contractEndDate!, daysLeft });
      }
    }
    return alerts.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [staff]);

  const missingAttachmentsAlerts = useMemo(() => {
    const requiredLabels = ['الشهادة الطبية', 'البطاقة الوطنية لولي الأمر', 'عقد الازدياد'];
    const alerts: Array<{ id: number; name: string; missing: string[] }> = [];
    for (const b of beneficiaries.filter((x) => !x.isArchived)) {
      const existing = new Set((b.attachments || []).map((a) => a.label));
      const missing = requiredLabels.filter((lbl) => !existing.has(lbl));
      if (missing.length > 0) {
        alerts.push({ id: b.id, name: b.fullName, missing });
      }
    }
    return alerts;
  }, [beneficiaries]);

  // SVG Donut geometry for disability severity
  const donutSegments = useMemo(() => {
    const items = [
      { label: 'عميقة', count: deepCount, color: '#102A43' },
      { label: 'متوسطة', count: moderateCount, color: '#0F766E' },
      { label: 'خفيفة', count: lightCount, color: '#64748B' },
    ];
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return items.map((item) => {
      const ratio = total > 0 ? item.count / total : 0;
      const dash = ratio * circumference;
      const seg = { ...item, dash, offset, circumference, pct: (ratio * 100).toFixed(1) };
      offset += dash;
      return seg;
    });
  }, [deepCount, moderateCount, lightCount, total]);

  const totalReportsCount = periodicReports.length + literaryReports.length + visitMinutes.length;

  return (
    <div className="space-y-6">
      {/* Executive Welcome & Period Filter Header */}
      <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4 pb-5 border-b border-[#DCE3EC]">
        <div>
          <p className="text-sm text-[#0F766E] font-medium">
            {settings.city} · {settings.province} · الموسم الدراسي {settings.schoolYear}
          </p>
          <h1 className="font-display font-bold text-2xl text-[#102A43] mt-1">
            لوحة القيادة والإحصائيات الإدارية
          </h1>
          <p className="text-sm text-[#52606D] mt-1">
            {settings.centerNameAr} — إشراف الرئيسة {settings.presidentName} ومدير المركز {settings.directorName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period Switcher */}
          <div className="inline-flex rounded-lg border border-[#DCE3EC] bg-white p-0.5 text-xs font-medium">
            {[
              { id: 'today', label: 'اليوم' },
              { id: 'month', label: 'هذا الشهر' },
              { id: 'season', label: 'الموسم الكامل' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id as PeriodFilter)}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                  period === p.id ? 'bg-[#102A43] text-white' : 'text-[#52606D] hover:text-[#102A43]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarCheck className="w-4 h-4" />
            <span>مسك الغياب</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('certificates')}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileCheck2 className="w-4 h-4" />
            <span>استصدار وثيقة</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 hover:border-[#0F766E]/40 transition-colors">
          <div className="flex items-center justify-between text-[#52606D]">
            <span className="text-sm font-medium">المستفيدون والديموغرافيا</span>
            <div className="w-8 h-8 rounded-lg bg-[#F0F4F8] text-[#102A43] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mt-3">
            <p className="font-display font-bold text-3xl text-[#102A43] tabular-nums">{total}</p>
            <span className="text-xs text-[#0F766E] font-semibold tabular-nums">({femalePct}% إناث)</span>
          </div>
          <p className="text-xs text-[#52606D] mt-2 tabular-nums">
            {males} ذكور · {females} إناث · متوسط العمر {avgAge} سنة
          </p>
        </div>

        <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 hover:border-[#0F766E]/40 transition-colors">
          <div className="flex items-center justify-between text-[#52606D]">
            <span className="text-sm font-medium">مؤشر المواظبة والحضور</span>
            <div className="w-8 h-8 rounded-lg bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mt-3">
            <p className="font-display font-bold text-3xl text-[#0F766E] tabular-nums">{periodAttendanceRate}%</p>
            <span className="text-xs text-[#52606D] tabular-nums">({filteredAttendance.length} سجل)</span>
          </div>
          <p className="text-xs text-[#52606D] mt-2 tabular-nums">
            حاضر: {periodPresent} · غائب: <span className="text-rose-700 font-semibold">{periodAbsent}</span> · مبرر: {periodExcused}
          </p>
        </div>

        <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 hover:border-[#0F766E]/40 transition-colors">
          <div className="flex items-center justify-between text-[#52606D]">
            <span className="text-sm font-medium">الموارد البشرية والزيارات</span>
            <div className="w-8 h-8 rounded-lg bg-[#F0F4F8] text-[#102A43] flex items-center justify-center">
              <Stethoscope className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mt-3">
            <p className="font-display font-bold text-3xl text-[#102A43] tabular-nums">{staff.length}</p>
            <span className="text-xs text-[#52606D]">عضو بالطاقم</span>
          </div>
          <p className="text-xs text-[#52606D] mt-2 tabular-nums">
            {visitMinutes.length} محاضر زيارة · {weeklyPlans.length} جذاذات أسبوعية
          </p>
        </div>

        <div
          onClick={() => onNavigate('finance')}
          className="bg-white border border-[#DCE3EC] rounded-xl p-5 hover:border-[#0F766E]/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#52606D]">
            <span className="text-sm font-medium">التدبير المالي والتقارير</span>
            <div className="w-8 h-8 rounded-lg bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <p className={`font-mono-num font-bold text-2xl mt-3 tabular-nums ${financeSummary.netBalance >= 0 ? 'text-[#0F766E]' : 'text-rose-700'}`}>
            {formatMoney(financeSummary.netBalance)} <span className="text-xs font-body text-[#52606D]">درهم (الرصيد)</span>
          </p>
          <p className="text-xs text-[#52606D] mt-2 tabular-nums">
            مداخيل: <strong className="text-emerald-700">{formatMoney(financeSummary.totalIncome)}</strong> · مصاريف: <strong className="text-rose-700">{formatMoney(financeSummary.totalExpense)}</strong>
          </p>
        </div>
      </div>

      {/* Live Today's Attendance + Pedagogical Summary Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-[#DCE3EC] rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center shrink-0">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-sm text-[#102A43]">
                مواظبة اليوم ({formatDateAr(todayStr)})
              </h2>
              <p className="text-xs text-[#52606D] mt-0.5 tabular-nums">
                المستفيدون: <strong className="text-[#0F766E]">{benPresentIds.size}</strong> / {total}
                {benAbsentIds.size > 0 && <span className="text-rose-700 mr-1">(غياب: {benAbsentIds.size})</span>}
                <span className="mx-2 text-[#CBD5E1]">·</span>
                الأطر: <strong className="text-[#102A43]">{staffPresentIds.size}</strong> / {staff.length}
                {staffAbsentIds.size > 0 && <span className="text-rose-700 mr-1">(غياب: {staffAbsentIds.size})</span>}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>مسك الحضور</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#DCE3EC] rounded-xl px-5 py-4 flex items-center justify-between gap-3">
          <div className="grid grid-cols-3 gap-3 w-full text-center">
            <button
              type="button"
              onClick={() => onNavigate('education')}
              className="p-2 rounded-lg bg-[#F8FAFC] hover:bg-[#E6F4F1] transition-colors cursor-pointer"
            >
              <p className="font-display font-bold text-lg text-[#102A43] tabular-nums">{projects.length}</p>
              <p className="text-[11px] text-[#52606D]">مشاريع فردية</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('education')}
              className="p-2 rounded-lg bg-[#F8FAFC] hover:bg-[#E6F4F1] transition-colors cursor-pointer"
            >
              <p className="font-display font-bold text-lg text-[#0F766E] tabular-nums">{assessments.length}</p>
              <p className="text-[11px] text-[#52606D]">تقييمات المهارات</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('certificates')}
              className="p-2 rounded-lg bg-[#F8FAFC] hover:bg-[#E6F4F1] transition-colors cursor-pointer"
            >
              <p className="font-display font-bold text-lg text-[#102A43] tabular-nums">{totalReportsCount}</p>
              <p className="text-[11px] text-[#52606D]">تقارير ومحاضر</p>
            </button>
          </div>
        </div>
      </div>

      {/* Analytics Row 1: SVG Donut (Disability) + 7-Day Attendance Trend + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* SVG Donut: Disability Severity & Type */}
        <div className="lg:col-span-5 bg-white border border-[#DCE3EC] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE3EC]">
              <h2 className="font-display font-bold text-base text-[#102A43]">
                توزيع درجات ونوع الإعاقة
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('beneficiaries')}
                className="text-xs text-[#0F766E] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <span>عرض اللائحة</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-6 mt-5">
              {/* SVG Donut */}
              <div className="relative w-32 h-32 shrink-0">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#F1F5F9" strokeWidth="14" />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.label}
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="14"
                      strokeDasharray={`${seg.dash} ${seg.circumference - seg.dash}`}
                      strokeDashoffset={-seg.offset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display font-bold text-xl text-[#102A43] tabular-nums">{total}</span>
                  <span className="text-[10px] text-[#52606D]">مستفيد</span>
                </div>
              </div>

              {/* Legend */}
              <div className="flex-1 w-full space-y-3">
                {donutSegments.map((seg) => (
                  <div key={seg.label} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                      <span className="font-medium text-[#102A43]">إعاقة {seg.label}</span>
                    </div>
                    <span className="text-[#52606D] font-mono-num tabular-nums">
                      {seg.count} ({seg.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-6 pt-4 border-t border-[#DCE3EC]">
            {typeStats.map((t) => (
              <div key={t.type} className="text-center py-2 px-1 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]">
                <p className="font-mono-num text-[11px] font-bold text-[#0F766E]">{t.type}</p>
                <p className="font-display font-bold text-lg text-[#102A43] mt-0.5 tabular-nums">{t.count}</p>
                <p className="text-[10px] text-[#52606D] truncate" title={t.label}>{t.label.split(' ')[0]}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 7-Day Attendance Bar Chart + Actionable Alerts */}
        <div className="lg:col-span-7 bg-white border border-[#DCE3EC] rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE3EC]">
              <h2 className="font-display font-bold text-base text-[#102A43] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#0F766E]" />
                <span>تطور نسبة الحضور (آخر 7 أيام مسجلة)</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-xs text-[#0F766E] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <span>التفاصيل</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {last7DaysTrend.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#52606D]">
                لم يتم تسجيل سجلات حضور كافية لعرض المنحنى اليومي بعد.
              </div>
            ) : (
              <div className="mt-5 flex items-end justify-between gap-2 h-36 px-2 border-b border-[#EEF2F6] pb-2">
                {last7DaysTrend.map((d) => (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[11px] font-mono-num font-bold text-[#102A43] tabular-nums">{d.pct}%</span>
                    <div className="w-full max-w-[38px] bg-[#F1F5F9] rounded-t-md h-24 flex items-end overflow-hidden">
                      <div
                        className="w-full bg-[#0F766E] rounded-t-md transition-all duration-300"
                        style={{ height: `${Math.max(4, d.pct)}%` }}
                        title={`${d.date}: حاضر ${d.present} / ${d.total}`}
                      />
                    </div>
                    <span className="text-[10px] font-mono-num text-[#52606D] tabular-nums">{d.shortDate}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actionable Administrative Alerts */}
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 space-y-3">
            <h3 className="text-xs font-bold text-[#102A43] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>تنبيهات إدارية وتربوية تتطلب المتابعة</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <div className="bg-white border border-[#DCE3EC] rounded-lg p-2.5 flex items-center justify-between gap-2">
                <span className="text-[#52606D]">
                  غياب 3 أيام متتالية: <strong className="text-rose-700 tabular-nums">{consecutiveAbsenceAlerts.length}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('attendance')}
                  className="text-[#0F766E] font-semibold hover:underline cursor-pointer shrink-0"
                >
                  مراجعة
                </button>
              </div>
              <div className="bg-white border border-[#DCE3EC] rounded-lg p-2.5 flex items-center justify-between gap-2">
                <span className="text-[#52606D]">
                  عقود قريبة الانتهاء: <strong className="text-amber-700 tabular-nums">{expiringContractsAlerts.length}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('staff')}
                  className="text-[#0F766E] font-semibold hover:underline cursor-pointer shrink-0"
                >
                  الأطر
                </button>
              </div>
              <div className="bg-white border border-[#DCE3EC] rounded-lg p-2.5 flex items-center justify-between gap-2">
                <span className="text-[#52606D]">
                  نقص مرفقات الملفات: <strong className="text-amber-700 tabular-nums">{missingAttachmentsAlerts.length}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('beneficiaries')}
                  className="text-[#0F766E] font-semibold hover:underline cursor-pointer shrink-0"
                >
                  استكمال
                </button>
              </div>
              <div className="bg-white border border-[#DCE3EC] rounded-lg p-2.5 flex items-center justify-between gap-2">
                <span className="text-[#52606D]">
                  بدون مشروع فردي: <strong className="text-[#102A43] tabular-nums">{beneficiariesWithoutProject}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('education')}
                  className="text-[#0F766E] font-semibold hover:underline cursor-pointer shrink-0"
                >
                  استكمال
                </button>
              </div>
            </div>

            {(consecutiveAbsenceAlerts.length > 0 || expiringContractsAlerts.length > 0 || missingAttachmentsAlerts.length > 0 || frequentAbsenceAlerts.length > 0) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {consecutiveAbsenceAlerts.map((ca) => (
                  <span
                    key={`ca-${ca.id}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-[11px]"
                  >
                    <strong>{ca.name}</strong> · غياب {ca.streak} أيام متتالية (آخرها {ca.lastDate})
                  </span>
                ))}
                {expiringContractsAlerts.map((ec) => (
                  <span
                    key={`ec-${ec.id}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[11px]"
                  >
                    عقد <strong>{ec.name}</strong> ({ec.specialty}) · {ec.daysLeft < 0 ? `منتهي منذ ${Math.abs(ec.daysLeft)} يوم` : `ينتهي خلال ${ec.daysLeft} يوم`}
                  </span>
                ))}
                {missingAttachmentsAlerts.slice(0, 4).map((ma) => (
                  <span
                    key={`ma-${ma.id}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-[11px]"
                  >
                    ملف <strong>{ma.name}</strong> ينقصه: {ma.missing.join('، ')}
                  </span>
                ))}
                {missingAttachmentsAlerts.length > 4 && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px]">
                    +{missingAttachmentsAlerts.length - 4} ملفات أخرى ناقصة المرفقات
                  </span>
                )}
                {frequentAbsenceAlerts.map((fa, idx) => (
                  <span
                    key={`fa-${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-[11px]"
                  >
                    <strong>{fa.name}</strong> ({fa.type}) · {fa.count} غيابات
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Analytics Row 2: Services Utilization + Age Groups + Staff Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Services Utilization Overview */}
        <div className="lg:col-span-6 bg-white border border-[#DCE3EC] rounded-xl p-6">
          <div className="flex items-center justify-between pb-3 border-b border-[#DCE3EC]">
            <h2 className="font-display font-bold text-base text-[#102A43]">
              الإقبال على الخدمات التأهيلية والتربوية
            </h2>
            <span className="text-xs text-[#52606D]">من أصل {total} مستفيد</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 mt-5">
            {serviceStats.map((s) => {
              const pct = total > 0 ? (s.count / total) * 100 : 0;
              return (
                <div key={s.key}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[#102A43] font-medium truncate">{s.labelAr}</span>
                    <span className="text-[#52606D] font-mono-num tabular-nums shrink-0 mr-2">
                      {s.count} ({pct.toFixed(0)}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1A3A5C] rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Age Groups & Staff Categories */}
        <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-5">
            <h2 className="font-display font-bold text-sm text-[#102A43] pb-3 border-b border-[#DCE3EC]">
              الفئات العمرية للمستفيدين
            </h2>
            <div className="space-y-3.5 mt-4">
              {ageGroups.map((g) => {
                const pct = total > 0 ? (g.count / total) * 100 : 0;
                return (
                  <div key={g.label} className="text-xs">
                    <div className="flex justify-between mb-1">
                      <span className="font-medium text-[#102A43]">{g.label}</span>
                      <span className="font-mono-num text-[#52606D] tabular-nums">{g.count} ({pct.toFixed(0)}%)</span>
                    </div>
                    <div className="w-full h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                      <div className="h-full bg-[#0F766E] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-[#DCE3EC] rounded-xl p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE3EC]">
              <h2 className="font-display font-bold text-sm text-[#102A43]">توزيع الطاقم حسب الفئة</h2>
              <button
                type="button"
                onClick={() => onNavigate('staff')}
                className="text-[11px] text-[#0F766E] hover:underline font-medium cursor-pointer"
              >
                إدارة الطاقم
              </button>
            </div>
            <div className="space-y-3.5 mt-4">
              {staffByCategory.map((sc) => {
                const pct = staff.length > 0 ? (sc.count / staff.length) * 100 : 0;
                return (
                  <div key={sc.category} className="text-xs">
                    <div className="flex justify-between mb-1">
                      <span className="font-medium text-[#102A43]">{sc.category}</span>
                      <span className="font-mono-num text-[#52606D] tabular-nums">{sc.count} ({pct.toFixed(0)}%)</span>
                    </div>
                    <div className="w-full h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                      <div className="h-full bg-[#102A43] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Recent Records Tabbed Card */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#DCE3EC] bg-[#F8FAFC]">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'receipts', label: `آخر الإشهادات المالية (${receipts.length})`, icon: Receipt },
              { id: 'minutes', label: `محاضر الزيارات الطبية (${visitMinutes.length})`, icon: ClipboardCheck },
              { id: 'reports', label: `التقارير الدورية والأدبية (${periodicReports.length + literaryReports.length})`, icon: FileText },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActivityTab(t.id as typeof activityTab)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activityTab === t.id
                      ? 'bg-[#102A43] text-white'
                      : 'text-[#52606D] hover:bg-white hover:text-[#102A43]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('certificates')}
            className="text-xs text-[#0F766E] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <span>فتح مركز الإشهادات والتقارير</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        {activityTab === 'receipts' && (
          receipts.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#52606D]">لا توجد إشهادات مالية مسجلة بعد.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-white text-[#52606D] border-b border-[#DCE3EC]">
                  <tr>
                    <th className="py-2.5 px-4 text-right font-medium">رقم الإشهاد</th>
                    <th className="py-2.5 px-4 text-right font-medium">المستفيد / الشركة</th>
                    <th className="py-2.5 px-4 text-right font-medium">التاريخ</th>
                    <th className="py-2.5 px-4 text-left font-medium">المبلغ (درهم)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {receipts.slice(0, 5).map((r) => (
                    <tr key={r.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-4 font-mono-num text-[#102A43]">{r.receiptNumber}</td>
                      <td className="py-3 px-4 text-[#102A43] font-medium">
                        <div>{r.beneficiaryName}</div>
                        <div className="text-xs text-[#52606D]">{r.purpose}</div>
                      </td>
                      <td className="py-3 px-4 text-[#52606D] tabular-nums">{formatDateAr(r.receiptDate)}</td>
                      <td className="py-3 px-4 text-left font-mono-num font-semibold text-[#0F766E]">
                        {formatMoney(r.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {activityTab === 'minutes' && (
          visitMinutes.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#52606D]">لا توجد محاضر زيارات مسجلة بعد.</div>
          ) : (
            <div className="divide-y divide-[#EEF2F6]">
              {visitMinutes.slice(0, 5).map((v) => {
                const names = staff
                  .filter((s) => v.staffIds.includes(s.id))
                  .map((s) => s.fullName)
                  .join('، ');
                return (
                  <div key={v.id} className="px-5 py-3.5 hover:bg-[#F8FAFC] transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-semibold text-sm text-[#102A43]">
                        محضر رقم {v.minuteNumber}
                      </span>
                      <span className="text-xs text-[#52606D] tabular-nums inline-flex items-center gap-1">
                        <CalendarClock className="w-3.5 h-3.5" />
                        {formatDateAr(v.visitDate)} · {v.startTime} - {v.endTime}
                      </span>
                    </div>
                    <p className="text-xs text-[#0F766E] mt-1">الأطر الحاضرة: {names || 'غير محدد'}</p>
                    <p className="text-xs text-[#52606D] mt-1 line-clamp-1">{v.observations}</p>
                  </div>
                );
              })}
            </div>
          )
        )}

        {activityTab === 'reports' && (
          periodicReports.length + literaryReports.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#52606D]">لا توجد تقارير دورية أو أدبية مسجلة بعد.</div>
          ) : (
            <div className="divide-y divide-[#EEF2F6]">
              {periodicReports.slice(0, 3).map((pr) => (
                <div key={`pr-${pr.id}`} className="px-5 py-3.5 flex items-center justify-between hover:bg-[#F8FAFC]">
                  <div>
                    <p className="font-display font-semibold text-sm text-[#102A43]">{pr.cycle}</p>
                    <p className="text-xs text-[#52606D]">{pr.monthsCovered} · {formatDateAr(pr.reportDate)}</p>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-[#E6F4F1] text-[#0F766E] font-medium">
                    تقرير دوري
                  </span>
                </div>
              ))}
              {literaryReports.slice(0, 3).map((lr) => (
                <div key={`lr-${lr.id}`} className="px-5 py-3.5 flex items-center justify-between hover:bg-[#F8FAFC]">
                  <div>
                    <p className="font-display font-semibold text-sm text-[#102A43]">{lr.title}</p>
                    <p className="text-xs text-[#52606D]">{lr.periodLabel} · {lr.schoolYear}</p>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-[#F0F4F8] text-[#102A43] font-medium">
                    تقرير أدبي
                  </span>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
};
