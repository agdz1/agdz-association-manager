import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, FileDown, FileSpreadsheet, Pencil, Plus, Printer, Trash2, UserMinus, UserPlus, X } from 'lucide-react';
import {
  PLAN_DAYS,
  SCHOOL_YEAR_MONTHS,
  SKILL_ASSESSMENT_DOMAINS,
  type AssessmentStage,
  type AssociationSettings,
  type Beneficiary,
  type Gender,
  type IndividualProject,
  type MedicalStaff,
  type MeetingSchedule,
  type SkillAssessment,
  type SkillEntry,
  type WeeklyPlan,
} from '../types';
import { OfficialHeader, OfficialSignatures } from '../components/OfficialHeader';
import { EditableSheet } from '../components/EditableSheet';
import { Modal } from '../components/Modal';
import { formatDateAr } from '../utils/tafqeet';
import { exportIndividualProjectDocx, exportSkillAssessmentDocx, exportWeeklyPlanDocx } from '../utils/docxExport';
import { exportAssessmentsWorkbook } from '../utils/officeExport';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';

interface AssessmentsPageProps {
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
  staff: MedicalStaff[];
  assessments: SkillAssessment[];
  projects: IndividualProject[];
  weeklyPlans: WeeklyPlan[];
  meetingSchedule: MeetingSchedule;
  onSaveAssessment: (data: Omit<SkillAssessment, 'id'>, id?: number) => Promise<void>;
  onDeleteAssessment: (id: number) => Promise<void>;
  onSaveProject: (data: Omit<IndividualProject, 'id' | 'updatedAt'>, id?: number) => Promise<void>;
  onDeleteProject: (id: number) => Promise<void>;
  onSavePlan: (data: Omit<WeeklyPlan, 'id'>, id?: number) => Promise<void>;
  onDeletePlan: (id: number) => Promise<void>;
  onSaveMeetingSchedule: (data: Omit<MeetingSchedule, 'id'>) => Promise<void>;
  onSaveBeneficiary: (data: Omit<Beneficiary, 'id'>) => Promise<number>;
  onDeleteBeneficiary: (id: number) => Promise<void>;
}

const TOTAL_SKILL_ITEMS = SKILL_ASSESSMENT_DOMAINS.reduce((acc, d) => acc + d.items.length, 0);

export const AssessmentsPage: React.FC<AssessmentsPageProps> = ({
  settings,
  beneficiaries,
  staff,
  assessments,
  projects,
  weeklyPlans,
  meetingSchedule,
  onSaveAssessment,
  onDeleteAssessment,
  onSaveProject,
  onDeleteProject,
  onSavePlan,
  onDeletePlan,
  onSaveMeetingSchedule,
  onSaveBeneficiary,
  onDeleteBeneficiary,
}) => {
  const [tab, setTab] = useState<'skills' | 'model12' | 'plans' | 'meetings'>('skills');
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<number>(assessments[0]?.id ?? 0);
  const [selectedProjectId, setSelectedProjectId] = useState<number>(projects[0]?.id ?? 0);
  const [selectedPlanId, setSelectedPlanId] = useState<number>(weeklyPlans[0]?.id ?? 0);
  const [quickBenOpen, setQuickBenOpen] = useState(false);
  const [quickDeleteBenOpen, setQuickDeleteBenOpen] = useState(false);
  const [deleteInitialBenId, setDeleteInitialBenId] = useState<number | undefined>();
  const [pendingBenId, setPendingBenId] = useState<number | null>(null);
  const [benCreatedNotice, setBenCreatedNotice] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportingOffice, setExportingOffice] = useState(false);

  // Weekly Plan Modal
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

  // Skill Assessment Creation Modal
  const [newAssessOpen, setNewAssessOpen] = useState(false);
  const [newAssessForm, setNewAssessForm] = useState({
    beneficiaryId: beneficiaries[0]?.id ?? 0,
    educatorName: 'ذة. فاطمة الزهراء التازي',
    assessorName: settings.psychologistName || 'إلياس كريم',
    assessmentDate: new Date().toISOString().slice(0, 10),
    assessmentStage: 'أولي' as AssessmentStage,
  });

  // Model 12 Editor Modal
  const [projModalOpen, setProjModalOpen] = useState(false);
  const [editingProjId, setEditingProjId] = useState<number | undefined>();
  const [projForm, setProjForm] = useState<Omit<IndividualProject, 'id' | 'updatedAt'>>({
    beneficiaryId: beneficiaries[0]?.id ?? 0,
    schoolYear: settings.schoolYear,
    disabilityDescription: '',
    spaceOfSchooling: 'specialized',
    objEducation: '',
    objSocial: '',
    objCommunication: '',
    objMotor: '',
    objVocational: '',
    inclusionHoursPerWeek: '',
    certExamCandidate: 'لا',
  });

  const educatorNames = useMemo(() => {
    const names = staff
      .filter((s) => s.staffCategory === 'تربوي')
      .map((s) => s.fullName);
    if (!names.some((n) => n.includes('وجدان'))) {
      names.push('ذة. وجدان اخلف');
    }
    return Array.from(new Set(names));
  }, [staff]);

  useEffect(() => {
    if (pendingBenId == null) return;
    const created = beneficiaries.find((b) => b.id === pendingBenId);
    if (!created) return;
    setNewAssessForm((prev) => ({ ...prev, beneficiaryId: created.id }));
    setProjForm((prev) => ({
      ...prev,
      beneficiaryId: created.id,
      disabilityDescription: prev.disabilityDescription || created.diagnosis || '',
    }));
    setPendingBenId(null);
    setBenCreatedNotice(`تمت إضافة الطفل «${created.fullName}» وتحديده في قوائم الجوانب التربوية بنجاح.`);
    const timer = setTimeout(() => setBenCreatedNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [beneficiaries, pendingBenId]);

  const runOfficeExport = async (fn: () => Promise<void>) => {
    setExportError(null);
    setExportingOffice(true);
    try {
      await fn();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر إتمام عملية التصدير. يرجى المحاولة مجدداً.');
    } finally {
      setExportingOffice(false);
    }
  };

  const activeAssessment = assessments.find((a) => a.id === selectedAssessmentId) ?? assessments[0] ?? null;
  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? projects[0] ?? null;
  const activeProjectChild = activeProject
    ? beneficiaries.find((b) => b.id === activeProject.beneficiaryId) ?? beneficiaries[0]
    : null;
  const activePlan = weeklyPlans.find((p) => p.id === selectedPlanId) ?? weeklyPlans[0] ?? null;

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

  const toggleMeetingCell = async (kind: 'multidisciplinary' | 'families', month: string) => {
    if (month === 'غشت') return;
    await onSaveMeetingSchedule({
      mode: meetingSchedule.mode,
      yearLabel: meetingSchedule.yearLabel,
      multidisciplinary:
        kind === 'multidisciplinary'
          ? {
              ...meetingSchedule.multidisciplinary,
              [month]: !meetingSchedule.multidisciplinary[month],
            }
          : meetingSchedule.multidisciplinary,
      families:
        kind === 'families'
          ? {
              ...meetingSchedule.families,
              [month]: !meetingSchedule.families[month],
            }
          : meetingSchedule.families,
    });
  };

  const updateSkillEntry = async (
    assessment: SkillAssessment,
    itemId: string,
    patch: Partial<SkillEntry>
  ) => {
    const prev = assessment.entries[itemId] || { status: '', attempts: '', notes: '' };
    const nextEntries = { ...assessment.entries, [itemId]: { ...prev, ...patch } };
    await onSaveAssessment({ ...assessment, entries: nextEntries }, assessment.id);
  };

  const countMastered = (a: SkillAssessment) =>
    Object.values(a.entries).filter((e) => e.status === 'pass').length;

  const countEvaluated = (a: SkillAssessment) =>
    Object.values(a.entries).filter((e) => e.status === 'pass' || e.status === 'fail').length;

  const openAddProject = () => {
    const child = beneficiaries[0];
    setEditingProjId(undefined);
    setProjForm({
      beneficiaryId: child?.id ?? 0,
      schoolYear: settings.schoolYear,
      disabilityDescription: child?.diagnosis || '',
      spaceOfSchooling: 'specialized',
      objEducation: '',
      objSocial: '',
      objCommunication: '',
      objMotor: '',
      objVocational: '',
      inclusionHoursPerWeek: '6 ساعات',
      certExamCandidate: 'لا',
    });
    setProjModalOpen(true);
  };

  const openEditProject = (p: IndividualProject) => {
    setEditingProjId(p.id);
    setProjForm({
      beneficiaryId: p.beneficiaryId,
      schoolYear: p.schoolYear,
      disabilityDescription: p.disabilityDescription,
      spaceOfSchooling: p.spaceOfSchooling,
      objEducation: p.objEducation,
      objSocial: p.objSocial,
      objCommunication: p.objCommunication,
      objMotor: p.objMotor,
      objVocational: p.objVocational,
      inclusionHoursPerWeek: p.inclusionHoursPerWeek,
      certExamCandidate: p.certExamCandidate,
    });
    setProjModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="no-print flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#102A43]">
            الجوانب التربوية
          </h1>
          <p className="text-sm text-[#52606D] mt-1">
            شبكة تقييم المهارات، المشروع الفردي لكل طفل، الجذاذات الأسبوعية، وبرمجة الاجتماعات التربوية والأسرية
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('skills')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'skills' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'
              }`}
            >
              تقييم المهارات ({assessments.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('model12')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'model12' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'
              }`}
            >
              المشروع الفردي ({projects.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('plans')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'plans' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'
              }`}
            >
              الجذاذات الأسبوعية ({weeklyPlans.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('meetings')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'meetings' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'
              }`}
            >
              برمجة الاجتماعات
            </button>
          </div>

          <button
            type="button"
            disabled={exportingOffice}
            onClick={() => runOfficeExport(() => exportAssessmentsWorkbook(assessments, projects, weeklyPlans, beneficiaries, 'xlsx'))}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            disabled={exportingOffice}
            onClick={() => runOfficeExport(() => exportAssessmentsWorkbook(assessments, projects, weeklyPlans, beneficiaries, 'ods'))}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#102A43]" />
            <span>ODF (.ods)</span>
          </button>

          {tab === 'skills' && (
            <button
              type="button"
              onClick={() => setNewAssessOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>تقييم جديد</span>
            </button>
          )}
          {tab === 'model12' && (
            <button
              type="button"
              onClick={openAddProject}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>مشروع فردي جديد</span>
            </button>
          )}
          {tab === 'plans' && (
            <button
              type="button"
              onClick={openAddPlan}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>جذاذة جديدة</span>
            </button>
          )}
        </div>
      </div>

      {benCreatedNotice && (
        <div className="no-print flex items-center justify-between gap-3 px-4 py-2.5 bg-[#E6F4F1] border border-[#0F766E]/30 text-[#0F766E] text-sm rounded-lg">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{benCreatedNotice}</span>
          </span>
          <button type="button" onClick={() => setBenCreatedNotice(null)} className="text-xs underline cursor-pointer">
            إغلاق
          </button>
        </div>
      )}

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

      {/* TAB 1: SKILLS ASSESSMENT (Attachment 2) */}
      {tab === 'skills' && (
        <div className="space-y-4">
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
            {assessments.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#52606D]">لا توجد بطاقات تقييم مسجلة بعد.</p>
            ) : (
              <div className="divide-y divide-[#EEF2F6]">
                {assessments.map((a) => {
                  const active = activeAssessment?.id === a.id;
                  const mastered = countMastered(a);
                  const evaluated = countEvaluated(a);
                  return (
                    <div
                      key={a.id}
                      onClick={() => setSelectedAssessmentId(a.id)}
                      className={`px-5 py-3 flex items-center justify-between gap-4 cursor-pointer ${active ? 'bg-[#E6F4F1]/60' : 'hover:bg-[#F8FAFC]'}`}
                    >
                      <div>
                        <p className="font-display font-semibold text-sm text-[#102A43]">
                          {a.childName} · <span className="text-xs font-normal text-[#0F766E]">{a.diagnosis || 'بدون تشخيص'}</span>
                        </p>
                        <p className="text-xs text-[#52606D] mt-0.5 tabular-nums">
                          تاريخ التقييم: {formatDateAr(a.assessmentDate)} · المربية: {a.educatorName || '—'} · مكتسب: {mastered}/{evaluated} من أصل {TOTAL_SKILL_ITEMS} عنصر
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteAssessment(a.id);
                        }}
                        className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {activeAssessment && (
            <div className="overflow-x-auto pb-4 print-only-container">
              <EditableSheet
                label="بطاقة تقييم المهارات قابلة للتعديل المباشر قبل الطباعة"
                exportFilename={`تقييم_المهارات_${activeAssessment.childName}`}
                exportTitle={`تقييم المهارات — ${activeAssessment.childName}`}
              >
                <OfficialHeader settings={settings} compact />

                <div className="text-center my-4">
                  <h2 className="font-display font-bold text-xl text-[#102A43]">
                    تقييم المهارات للأطفال ذوي الاحتياجات الخاصة
                  </h2>
                  <p className="text-xs font-display font-semibold text-[#0F766E] mt-1">
                    {settings.city} - {settings.province} · إعداد: الأخصائي النفسي {activeAssessment.assessorName || settings.psychologistName}
                  </p>
                </div>

                <h3 className="font-display font-bold text-sm text-[#102A43] mb-1.5">المعلومات العامة عن الطفل</h3>
                <table className="text-[12.5px] mb-4">
                  <tbody>
                    <tr>
                      <th className="p-2 bg-[#F1F5F9] text-right w-40 font-display">الاسم الكامل</th>
                      <td className="p-2 font-semibold text-[#102A43]">{activeAssessment.childName}</td>
                      <th className="p-2 bg-[#F1F5F9] text-right w-32 font-display">العمر / الجنس</th>
                      <td className="p-2 tabular-nums">{activeAssessment.age} سنوات · {activeAssessment.gender}</td>
                    </tr>
                    <tr>
                      <th className="p-2 bg-[#F1F5F9] text-right font-display">التشخيص</th>
                      <td className="p-2">{activeAssessment.diagnosis || '—'}</td>
                      <th className="p-2 bg-[#F1F5F9] text-right font-display">اسم المربية</th>
                      <td className="p-2">{activeAssessment.educatorName || '—'}</td>
                    </tr>
                    <tr>
                      <th className="p-2 bg-[#F1F5F9] text-right font-display">تاريخ التقييم / المرحلة</th>
                      <td className="p-2 font-mono-num">
                        <span>{formatDateAr(activeAssessment.assessmentDate)}</span>
                        <span className="mx-1.5 text-[#64748B]">·</span>
                        <select
                          value={activeAssessment.assessmentStage || 'أولي'}
                          onChange={(e) =>
                            onSaveAssessment(
                              { ...activeAssessment, assessmentStage: e.target.value as AssessmentStage },
                              activeAssessment.id
                            )
                          }
                          className="no-print px-2 py-0.5 text-xs font-bold border border-[#DCE3EC] rounded bg-white text-[#0F766E]"
                        >
                          <option value="أولي">تقييم أولي</option>
                          <option value="مرحلي">تقييم مرحلي</option>
                          <option value="نهائي">تقييم نهائي</option>
                        </select>
                        <span className="hidden print:inline font-display font-bold text-[#0F766E]">
                          تقييم {activeAssessment.assessmentStage || 'أولي'}
                        </span>
                      </td>
                      <th className="p-2 bg-[#F1F5F9] text-right font-display">حصيلة الإتقان</th>
                      <td className="p-2 font-mono-num font-bold text-[#0F766E]">
                        {countMastered(activeAssessment)} مكتسب / {TOTAL_SKILL_ITEMS} ({Math.round((countMastered(activeAssessment) / TOTAL_SKILL_ITEMS) * 100)}%)
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* 6 Domains */}
                {SKILL_ASSESSMENT_DOMAINS.map((domain) => (
                  <div key={domain.key} className="avoid-break mb-3.5">
                    <h3 className="font-display font-bold text-[13px] text-[#0F766E] mb-1">
                      {domain.title}
                    </h3>
                    <table className="text-[11.5px]">
                      <thead>
                        <tr className="bg-[#102A43] text-white font-display">
                          <th className="p-1.5 text-right w-[34%]">العنصر</th>
                          <th className="p-1.5 text-center w-[16%]">التقييم (✓ / X)</th>
                          <th className="p-1.5 text-center w-[20%]">عدد المحاولات الناجحة/الإجمالية</th>
                          <th className="p-1.5 text-right w-[30%]">ملاحظات المربية</th>
                        </tr>
                      </thead>
                      <tbody>
                        {domain.items.map((item) => {
                          const entry = activeAssessment.entries[item.id] || { status: '', attempts: '', notes: '' };
                          return (
                            <tr key={item.id} className="bg-white">
                              <td className="p-1.5 font-medium text-[#102A43]">{item.label}</td>
                              <td className="p-1 text-center">
                                <div className="no-print inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSkillEntry(activeAssessment, item.id, {
                                        status: entry.status === 'pass' ? '' : 'pass',
                                      })
                                    }
                                    className={`w-6 h-6 inline-flex items-center justify-center rounded border cursor-pointer ${
                                      entry.status === 'pass'
                                        ? 'bg-[#0F766E] border-[#0F766E] text-white'
                                        : 'border-slate-300 text-slate-400 hover:border-[#0F766E]'
                                    }`}
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSkillEntry(activeAssessment, item.id, {
                                        status: entry.status === 'fail' ? '' : 'fail',
                                      })
                                    }
                                    className={`w-6 h-6 inline-flex items-center justify-center rounded border cursor-pointer ${
                                      entry.status === 'fail'
                                        ? 'bg-rose-700 border-rose-700 text-white'
                                        : 'border-slate-300 text-slate-400 hover:border-rose-700'
                                    }`}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <span className="hidden print:inline font-bold text-sm">
                                  {entry.status === 'pass' ? '✓' : entry.status === 'fail' ? 'X' : ''}
                                </span>
                              </td>
                              <td className="p-1 text-center">
                                <input
                                  type="text"
                                  value={entry.attempts}
                                  placeholder="4/5"
                                  onChange={(e) => updateSkillEntry(activeAssessment, item.id, { attempts: e.target.value })}
                                  className="no-print w-full text-center font-mono-num text-[11px] px-1 py-0.5 border border-transparent focus:border-[#0F766E] rounded focus:outline-none"
                                />
                                <span className="hidden print:inline font-mono-num">{entry.attempts}</span>
                              </td>
                              <td className="p-1">
                                <input
                                  type="text"
                                  value={entry.notes}
                                  placeholder="ملاحظة..."
                                  onChange={(e) => updateSkillEntry(activeAssessment, item.id, { notes: e.target.value })}
                                  className="no-print w-full text-[11px] px-1 py-0.5 border border-transparent focus:border-[#0F766E] rounded focus:outline-none"
                                />
                                <span className="hidden print:inline">{entry.notes}</span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ))}

                {/* General Notes & Goals */}
                <div className="avoid-break mt-4">
                  <h3 className="font-display font-bold text-sm text-[#102A43] mb-1.5">ملاحظات إضافية وتوصيات</h3>
                  <table className="text-[12px]">
                    <thead>
                      <tr className="bg-[#F1F5F9] text-[#102A43] font-display">
                        <th className="p-2 text-right w-40">النقطة</th>
                        <th className="p-2 text-right">الملاحظات أو التوصيات</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="p-2 font-semibold">ملاحظات عامة</td>
                        <td className="p-1.5">
                          <textarea
                            rows={2}
                            value={activeAssessment.generalNotes}
                            onChange={(e) => onSaveAssessment({ ...activeAssessment, generalNotes: e.target.value }, activeAssessment.id)}
                            className="no-print w-full text-xs p-1 border border-transparent focus:border-[#0F766E] rounded focus:outline-none"
                          />
                          <div className="hidden print:block">{activeAssessment.generalNotes}</div>
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2 font-semibold">أهداف قصيرة الأمد</td>
                        <td className="p-1.5">
                          <textarea
                            rows={2}
                            value={activeAssessment.shortTermGoals}
                            onChange={(e) => onSaveAssessment({ ...activeAssessment, shortTermGoals: e.target.value }, activeAssessment.id)}
                            className="no-print w-full text-xs p-1 border border-transparent focus:border-[#0F766E] rounded focus:outline-none"
                          />
                          <div className="hidden print:block">{activeAssessment.shortTermGoals}</div>
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2 font-semibold">أهداف طويلة الأمد</td>
                        <td className="p-1.5">
                          <textarea
                            rows={2}
                            value={activeAssessment.longTermGoals}
                            onChange={(e) => onSaveAssessment({ ...activeAssessment, longTermGoals: e.target.value }, activeAssessment.id)}
                            className="no-print w-full text-xs p-1 border border-transparent focus:border-[#0F766E] rounded focus:outline-none"
                          />
                          <div className="hidden print:block">{activeAssessment.longTermGoals}</div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Longitudinal Progression Chart (Initial / Midterm / Final) */}
                {(() => {
                  const childAssessments = assessments.filter(
                    (a) =>
                      (activeAssessment.beneficiaryId && a.beneficiaryId === activeAssessment.beneficiaryId) ||
                      a.childName.trim() === activeAssessment.childName.trim()
                  );
                  const stages: AssessmentStage[] = ['أولي', 'مرحلي', 'نهائي'];
                  const stagePoints = stages.map((stage) => {
                    const match = childAssessments.find((a) => (a.assessmentStage || 'أولي') === stage);
                    const pct = match ? Math.round((countMastered(match) / TOTAL_SKILL_ITEMS) * 100) : null;
                    return { stage, match, pct };
                  });
                  const validPoints = stagePoints.filter((p) => p.pct !== null);
                  const delta =
                    validPoints.length >= 2
                      ? (validPoints[validPoints.length - 1].pct ?? 0) - (validPoints[0].pct ?? 0)
                      : null;

                  return (
                    <div className="avoid-break mt-4 border border-[#DCE3EC] rounded-xl p-4 bg-[#F8FAFC]">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h3 className="font-display font-bold text-[13px] text-[#102A43]">
                          الرسم البياني للمقارنة الزمنية — تطور نسبة إتقان المهارات ({activeAssessment.childName})
                        </h3>
                        {delta !== null && (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono-num ${
                              delta >= 0 ? 'bg-[#E6F4F1] text-[#0F766E]' : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            مؤشر التطور: {delta >= 0 ? `+${delta}%` : `${delta}%`}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-4 items-end h-36 px-4 pt-4 pb-2 bg-white border border-[#E2E8F0] rounded-lg">
                        {stagePoints.map((pt, idx) => {
                          const barColor =
                            idx === 0 ? '#64748B' : idx === 1 ? '#0EA5E9' : '#0F766E';
                          return (
                            <div key={pt.stage} className="flex flex-col items-center justify-end h-full gap-1.5">
                              <span className="text-xs font-mono-num font-bold text-[#102A43]">
                                {pt.pct !== null ? `${pt.pct}%` : 'غير منجز'}
                              </span>
                              <div className="w-full max-w-[64px] h-20 bg-[#F1F5F9] rounded-t-md flex items-end overflow-hidden border border-slate-200">
                                <div
                                  className="w-full rounded-t-md transition-all"
                                  style={{
                                    height: `${pt.pct !== null ? Math.max(6, pt.pct) : 0}%`,
                                    backgroundColor: barColor,
                                  }}
                                />
                              </div>
                              <div className="text-center">
                                <p className="text-[11px] font-display font-bold text-[#102A43]">
                                  التقييم {pt.stage === 'أولي' ? 'الأولي' : pt.stage === 'مرحلي' ? 'المرحلي' : 'النهائي'}
                                </p>
                                <p className="text-[10px] font-mono-num text-[#64748B]">
                                  {pt.match ? pt.match.assessmentDate : '—'}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </EditableSheet>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MODEL 12 (Individual Project) */}
      {tab === 'model12' && (
        <div className="space-y-4">
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
            {projects.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#52606D]">لا توجد مشاريع فردية مسجلة بعد.</p>
            ) : (
              <div className="divide-y divide-[#EEF2F6]">
                {projects.map((p) => {
                  const child = beneficiaries.find((b) => b.id === p.beneficiaryId);
                  const active = activeProject?.id === p.id;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedProjectId(p.id)}
                      className={`px-5 py-3 flex items-center justify-between gap-4 cursor-pointer ${active ? 'bg-[#E6F4F1]/60' : 'hover:bg-[#F8FAFC]'}`}
                    >
                      <div>
                        <p className="font-display font-semibold text-sm text-[#102A43]">
                          المشروع الفردي — {child?.fullName || 'مستفيد'}
                        </p>
                        <p className="text-xs text-[#52606D] mt-0.5">
                          الموسم {p.schoolYear} · {p.spaceOfSchooling === 'specialized' ? 'مؤسسة متخصصة' : 'مؤسسة تعليمية دامجة'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <button type="button" onClick={() => openEditProject(p)} className="px-3 py-1 text-xs border border-[#DCE3EC] rounded-lg hover:bg-white cursor-pointer">
                          تعديل
                        </button>
                        <button type="button" onClick={() => onDeleteProject(p.id)} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {activeProject && activeProjectChild && (
            <div className="overflow-x-auto pb-4 print-only-container">
              <EditableSheet
                label="بطاقة المشروع الفردي قابلة للتعديل المباشر قبل الطباعة"
                exportFilename={`المشروع_الفردي_${activeProjectChild.fullName}`}
                exportTitle={`المشروع الفردي — ${activeProjectChild.fullName}`}
              >
                <OfficialHeader settings={settings} compact />

                <div className="text-right font-display font-bold text-xs text-[#475569] mb-1">وثيقة تربوية — المشروع الفردي</div>
                <div className="bg-[#EEF2F6] border border-[#102A43] text-center py-2 mb-3">
                  <h2 className="font-display font-bold text-lg text-[#102A43]">
                    محاور المشروع الفردي — Projet Individuel
                  </h2>
                </div>

                <table className="text-[12px] mb-3">
                  <tbody>
                    <tr>
                      <td className="p-2 w-1/2"><strong>الاسم الكامل:</strong> {activeProjectChild.fullName}</td>
                      <td dir="ltr" className="p-2 w-1/2 text-left"><strong>Nom/ Prénom:</strong> {activeProjectChild.fullName}</td>
                    </tr>
                    <tr>
                      <td className="p-2"><strong>تاريخ الازدياد:</strong> <span className="font-mono-num">{formatDateAr(activeProjectChild.birthDate)}</span></td>
                      <td dir="ltr" className="p-2 text-left"><strong>Date de naissance:</strong> <span className="font-mono-num">{formatDateAr(activeProjectChild.birthDate)}</span></td>
                    </tr>
                    <tr>
                      <td className="p-2"><strong>اسم الأب:</strong> {activeProjectChild.fatherName || activeProjectChild.guardianName}</td>
                      <td className="p-2"><strong>اسم الأم:</strong> {activeProjectChild.motherName || '—'}</td>
                    </tr>
                    <tr>
                      <td className="p-2"><strong>العنوان السكني:</strong> {activeProjectChild.address || settings.city}</td>
                      <td className="p-2"><strong>الهاتف:</strong> <span className="font-mono-num">{activeProjectChild.guardianPhone || '—'}</span></td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold">توصيف موجز لوضعية الإعاقة</td>
                      <td dir="ltr" className="p-2 text-left font-bold">Description succincte de la situation du handicap</td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="p-2.5 leading-7 min-h-[55px]">{activeProject.disabilityDescription || '—'}</td>
                    </tr>
                  </tbody>
                </table>

                <table className="text-[12px] mb-3">
                  <tbody>
                    <tr>
                      <td className="p-2 font-bold w-1/2">تحديد مجال التمدرس:</td>
                      <td dir="ltr" className="p-2 text-left font-bold w-1/2">Préciser l'espace de scolarisation:</td>
                    </tr>
                    <tr className={activeProject.spaceOfSchooling === 'specialized' ? 'bg-[#E6F4F1] font-bold' : ''}>
                      <td className="p-2">{activeProject.spaceOfSchooling === 'specialized' ? '☑ ' : '☐ '}داخل مؤسسة متخصصة</td>
                      <td dir="ltr" className="p-2 text-left">Établissement spécialisé</td>
                    </tr>
                    <tr className={activeProject.spaceOfSchooling === 'inclusive' ? 'bg-[#E6F4F1] font-bold' : ''}>
                      <td className="p-2">{activeProject.spaceOfSchooling === 'inclusive' ? '☑ ' : '☐ '}داخل مؤسسة تعليمية دامجة</td>
                      <td dir="ltr" className="p-2 text-left">Établissement scolaire</td>
                    </tr>
                  </tbody>
                </table>

                <div className="flex justify-between font-display font-bold text-[12.5px] text-[#102A43] mb-1.5">
                  <span>الأهداف الإجرائية المنتظرة:</span>
                  <span dir="ltr">Objectifs opérationnels escomptés:</span>
                </div>

                <table className="text-[12px] mb-3">
                  <tbody>
                    {[
                      ['مجال التربية والتعلمات الدراسية', 'Education et apprentissages scolaires', activeProject.objEducation],
                      ['التعلمات الاجتماعية', 'Apprentissages sociaux', activeProject.objSocial],
                      ['التواصل والتفاعل الاجتماعي', 'Communication et interaction sociale', activeProject.objCommunication],
                      ['المهارات الحركية', 'Habiletés motrices', activeProject.objMotor],
                      ['التعلمات المهنية', 'Apprentissages professionnels', activeProject.objVocational],
                    ].map(([ar, fr, val]) => (
                      <React.Fragment key={ar}>
                        <tr className="bg-[#F1F5F9]">
                          <th className="p-1.5 text-right w-1/2 font-display">{ar}</th>
                          <th dir="ltr" className="p-1.5 text-left w-1/2 font-body">{fr}</th>
                        </tr>
                        <tr>
                          <td colSpan={2} className="p-2 leading-6 min-h-[42px]">{val || '—'}</td>
                        </tr>
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>

                <div className="text-[12px] my-3 space-y-1">
                  <p className="font-bold">بالنسبة للإدماج المدرسي:</p>
                  <p>- عدد الساعات الأسبوعية المتوقعة للدمج داخل الأقسام الدراسية العادية: <strong>{activeProject.inclusionHoursPerWeek || '—'}</strong></p>
                  <p>- هل سيتم ترشيح الطفل(ة) للامتحان الإشهادي: <strong>{activeProject.certExamCandidate}</strong></p>
                </div>

                {/* Official 7-column Multidisciplinary Team Signature Matrix (p.19) */}
                <p className="font-display font-bold text-center text-[12.5px] text-[#102A43] mt-4 mb-1">
                  توقيعات أعضاء الفريق
                </p>
                <table className="text-[9.5px] text-center">
                  <thead>
                    <tr className="bg-[#F8FAFC]">
                      <th className="p-1.5">Formateur / Educateur technique<br />مكون/مربي تقني</th>
                      <th className="p-1.5">Educateur(trice) spécialisé(e)<br />التربية الخاصة</th>
                      <th className="p-1.5">Psychologue / Psychiatre<br />الدعم النفسي</th>
                      <th className="p-1.5">Kinésithérapeute<br />الترويض الطبي</th>
                      <th className="p-1.5">Psychomotricien(ne)<br />النفس حركي</th>
                      <th className="p-1.5">Orthophoniste<br />تصحيح النطق</th>
                      <th className="p-1.5">Ergothérapie<br />العلاج الوظيفي</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="h-14" />
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                    </tr>
                    <tr>
                      <td colSpan={7} className="p-2.5 h-20 align-top">
                        <div className="font-display font-bold text-[11px] text-[#102A43]">
                          Directeur(trice) de l'établissement — مدير(ة) المؤسسة المتخصصة ({settings.directorName})
                        </div>
                        <div className="text-[10px] text-[#475569] mt-0.5">
                          منسق(ة) البرنامج أو رئيس(ة) الجمعية ({settings.presidentName})
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </EditableSheet>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: WEEKLY PEDAGOGICAL PLANS */}
      {tab === 'plans' && (
        <div className="space-y-4">
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl overflow-hidden divide-y divide-[#EEF2F6]">
            {weeklyPlans.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#52606D]">لا توجد جذاذات أسبوعية مسجلة بعد.</p>
            ) : (
              weeklyPlans.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedPlanId(p.id)}
                  className={`px-5 py-3 flex items-center justify-between cursor-pointer ${activePlan?.id === p.id ? 'bg-[#E6F4F1]/60' : 'hover:bg-[#F8FAFC]'}`}
                >
                  <div>
                    <p className="font-display font-semibold text-sm text-[#102A43]">
                      جذاذة الأسبوع {p.weekNumber} — {p.specialty}
                    </p>
                    <p className="text-xs text-[#52606D]">
                      {p.schoolYear} · {p.specialistName}
                    </p>
                  </div>
                  <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                    <button type="button" onClick={() => openEditPlan(p)} className="p-1.5 text-[#1A3A5C] hover:bg-slate-200/70 rounded-lg cursor-pointer">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => onDeletePlan(p.id)} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {activePlan && (
            <div className="overflow-x-auto pb-4 print-only-container">
              <EditableSheet
                label="الجذاذة الأسبوعية قابلة للتعديل المباشر قبل الطباعة"
                exportFilename={`جذاذة_الأسبوع_${activePlan.weekNumber}`}
                exportTitle={`الجذاذة الأسبوعية — الأسبوع ${activePlan.weekNumber}`}
              >
                <OfficialHeader settings={settings} />
                <div className="text-center my-6">
                  <p className="font-display font-semibold text-sm text-[#0F766E]">التخطيط البيداغوجي والتأهيلي الأسبوعي</p>
                  <h2 className="font-display font-bold text-2xl text-[#102A43] mt-1">
                    الجذاذة الأسبوعية — {activePlan.specialty}
                  </h2>
                  <p className="text-sm text-[#475569] mt-1">
                    الأسبوع {activePlan.weekNumber} · الموسم {activePlan.schoolYear} · {activePlan.specialistName}
                  </p>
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
                <OfficialSignatures
                  items={[
                    { title: 'الأخصائي(ة)', subtitle: activePlan.specialistName },
                    { title: 'مدير المركز', subtitle: settings.directorName },
                    { title: 'تأشير رئيسة الجمعية', subtitle: settings.presidentName },
                  ]}
                />
              </EditableSheet>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ANNUAL MEETINGS SCHEDULE */}
      {tab === 'meetings' && (
        <div className="space-y-3">
          <p className="no-print text-xs text-[#52606D]">
            انقر على الأشهر لتفعيل أو إلغاء اجتماعات الفريق المتعدد التخصصات واجتماعات الأسر (يُستثنى شهر غشت تلقائياً).
          </p>
          <div className="overflow-x-auto pb-4 print-only-container">
            <EditableSheet
              landscape
              label="برمجة الاجتماعات قابلة للتعديل المباشر قبل الطباعة"
              exportFilename={`برمجة_الاجتماعات_${settings.schoolYear}`}
              exportTitle={`البرمجة الزمنية للاجتماعات — ${settings.schoolYear}`}
            >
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

      {/* Create Skill Assessment Modal */}
      <Modal
        isOpen={newAssessOpen}
        onClose={() => setNewAssessOpen(false)}
        title="إنشاء بطاقة تقييم مهارات جديدة"
        maxWidth="max-w-lg"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const child = beneficiaries.find((b) => b.id === newAssessForm.beneficiaryId);
            if (!child) return;
            await onSaveAssessment({
              beneficiaryId: child.id,
              childName: child.fullName,
              age: child.age,
              gender: child.gender as Gender,
              diagnosis: child.diagnosis,
              educatorName: newAssessForm.educatorName,
              assessorName: newAssessForm.assessorName,
              assessmentDate: newAssessForm.assessmentDate,
              assessmentStage: newAssessForm.assessmentStage,
              entries: {},
              generalNotes: '',
              shortTermGoals: '',
              longTermGoals: '',
            });
            setNewAssessOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-sm font-medium text-[#102A43]">اختر الطفل المستفيد *</label>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setQuickBenOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>+ مستفيد جديد</span>
                </button>
                <button
                  type="button"
                  disabled={beneficiaries.length === 0}
                  onClick={() => {
                    setDeleteInitialBenId(newAssessForm.beneficiaryId || beneficiaries[0]?.id);
                    setQuickDeleteBenOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline cursor-pointer disabled:opacity-50"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  <span>حذف مستفيد</span>
                </button>
              </div>
            </div>
            <select
              value={newAssessForm.beneficiaryId}
              onChange={(e) => setNewAssessForm({ ...newAssessForm, beneficiaryId: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            >
              {beneficiaries.map((b) => (
                <option key={b.id} value={b.id}>{b.fullName} ({b.age} سنوات)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">اسم المربية</label>
            <input
              type="text"
              list="educators-datalist"
              value={newAssessForm.educatorName}
              onChange={(e) => setNewAssessForm({ ...newAssessForm, educatorName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
            <datalist id="educators-datalist">
              {educatorNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">الأخصائي النفسي المعد للتقييم</label>
            <input
              type="text"
              value={newAssessForm.assessorName}
              onChange={(e) => setNewAssessForm({ ...newAssessForm, assessorName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">تاريخ التقييم</label>
              <input
                type="date"
                value={newAssessForm.assessmentDate}
                onChange={(e) => setNewAssessForm({ ...newAssessForm, assessmentDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">مرحلة التقييم</label>
              <select
                value={newAssessForm.assessmentStage}
                onChange={(e) => setNewAssessForm({ ...newAssessForm, assessmentStage: e.target.value as AssessmentStage })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
              >
                <option value="أولي">التقييم الأولي</option>
                <option value="مرحلي">التقييم المرحلي</option>
                <option value="نهائي">التقييم النهائي</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setNewAssessOpen(false)} className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer">إلغاء</button>
            <button type="submit" className="px-5 py-2 text-sm text-white bg-[#0F766E] rounded-lg cursor-pointer">إنشاء البطاقة</button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Model 12 Modal */}
      <Modal
        isOpen={projModalOpen}
        onClose={() => setProjModalOpen(false)}
        title={editingProjId ? 'تعديل المشروع الفردي' : 'مشروع فردي جديد'}
        maxWidth="max-w-3xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSaveProject(projForm, editingProjId);
            setProjModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-sm font-medium text-[#102A43]">الطفل المستفيد *</label>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setQuickBenOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>+ مستفيد جديد</span>
                  </button>
                  <button
                    type="button"
                    disabled={beneficiaries.length === 0}
                    onClick={() => {
                      setDeleteInitialBenId(projForm.beneficiaryId || beneficiaries[0]?.id);
                      setQuickDeleteBenOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    <span>حذف مستفيد</span>
                  </button>
                </div>
              </div>
              <select
                value={projForm.beneficiaryId}
                onChange={(e) => setProjForm({ ...projForm, beneficiaryId: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              >
                {beneficiaries.map((b) => (
                  <option key={b.id} value={b.id}>{b.fullName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">مجال التمدرس</label>
              <select
                value={projForm.spaceOfSchooling}
                onChange={(e) => setProjForm({ ...projForm, spaceOfSchooling: e.target.value as 'specialized' | 'inclusive' })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              >
                <option value="specialized">داخل مؤسسة متخصصة</option>
                <option value="inclusive">داخل مؤسسة تعليمية دامجة</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">الموسم الدراسي</label>
              <input
                type="text"
                value={projForm.schoolYear}
                onChange={(e) => setProjForm({ ...projForm, schoolYear: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">توصيف موجز لوضعية الإعاقة</label>
            <textarea rows={2} value={projForm.disabilityDescription} onChange={(e) => setProjForm({ ...projForm, disabilityDescription: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">مجال التربية والتعلمات الدراسية</label>
              <textarea rows={2} value={projForm.objEducation} onChange={(e) => setProjForm({ ...projForm, objEducation: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">التعلمات الاجتماعية</label>
              <textarea rows={2} value={projForm.objSocial} onChange={(e) => setProjForm({ ...projForm, objSocial: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">التواصل والتفاعل الاجتماعي</label>
              <textarea rows={2} value={projForm.objCommunication} onChange={(e) => setProjForm({ ...projForm, objCommunication: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">المهارات الحركية</label>
              <textarea rows={2} value={projForm.objMotor} onChange={(e) => setProjForm({ ...projForm, objMotor: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#102A43] mb-1">التعلمات المهنية</label>
              <textarea rows={2} value={projForm.objVocational} onChange={(e) => setProjForm({ ...projForm, objVocational: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">ساعات الدمج الأسبوعية</label>
              <input type="text" value={projForm.inclusionHoursPerWeek} onChange={(e) => setProjForm({ ...projForm, inclusionHoursPerWeek: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">الترشيح للامتحان الإشهادي</label>
              <select value={projForm.certExamCandidate} onChange={(e) => setProjForm({ ...projForm, certExamCandidate: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg">
                <option value="لا">لا</option>
                <option value="نعم">نعم</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setProjModalOpen(false)} className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer">إلغاء</button>
            <button type="submit" className="px-5 py-2 text-sm text-white bg-[#0F766E] rounded-lg cursor-pointer">حفظ المشروع الفردي</button>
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
              <label className="block text-sm font-medium mb-1">الأخصائي(ة) / المربي(ة)</label>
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
    </div>
  );
};
