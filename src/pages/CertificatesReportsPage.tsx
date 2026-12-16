import React, { useEffect, useMemo, useState } from 'react';
import {
  BookText,
  CheckCircle2,
  ClipboardList,
  FileBadge,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  FileText,
  History,
  PenTool,
  Printer,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  SERVICE_DEFINITIONS,
  type AssociationSettings,
  type AttendancePersonType,
  type AttendanceRecord,
  type Beneficiary,
  type FinancialReceipt,
  type FinancialTransaction,
  type IssuedCertificate,
  type LiteraryReport,
  type MedicalStaff,
  type PeriodicReport,
  type VisitMinute,
  type WriterDocument,
} from '../types';
import { OfficialHeader, OfficialSignatures } from '../components/OfficialHeader';
import { EditableSheet } from '../components/EditableSheet';
import { CertificateQrBlock } from '../components/CertificateQrBlock';
import { getNextCertificateRef } from '../db/sqliteDb';
import { Model19Page } from './Model19Page';
import { Model7Page } from './Model7Page';
import { OfficialDossierPage } from './OfficialDossierPage';
import { MinutesPage } from './MinutesPage';
import { LiteraryReportSection } from './LiteraryReportSection';
import { WriterStudioPage } from './WriterStudioPage';
import { computePercentage, formatDateAr } from '../utils/tafqeet';
import {
  exportAttendanceCertificateDocx,
  exportEnrollmentCertificateDocx,
} from '../utils/docxExport';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';

type DocStudioId =
  | 'enrollment'
  | 'attendance_cert'
  | 'literary_report'
  | 'writer'
  | 'guardian_attest'
  | 'periodic_report'
  | 'visit_minute'
  | 'support_dossier'
  | 'services_roster'
  | 'issued_registry';

interface CertificatesReportsPageProps {
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
  staff: MedicalStaff[];
  receipts: FinancialReceipt[];
  transactions?: FinancialTransaction[];
  writerDocuments?: WriterDocument[];
  visitMinutes: VisitMinute[];
  periodicReports: PeriodicReport[];
  literaryReports: LiteraryReport[];
  attendanceRecords: AttendanceRecord[];
  issuedCertificates?: IssuedCertificate[];
  onRecordIssuedCertificate?: (cert: Omit<IssuedCertificate, 'id' | 'createdAt'>) => Promise<IssuedCertificate>;
  onDeleteIssuedCertificate?: (id: number) => Promise<void>;
  onSaveBeneficiary: (data: Omit<Beneficiary, 'id'>) => Promise<number>;
  onDeleteBeneficiary: (id: number) => Promise<void>;
  onSaveReceipt: (data: Omit<FinancialReceipt, 'id'>, id?: number) => Promise<void>;
  onDeleteReceipt: (id: number) => Promise<void>;
  onSaveTransaction?: (data: Omit<FinancialTransaction, 'id' | 'createdAt'>, id?: number) => Promise<void>;
  onDeleteTransaction?: (id: number) => Promise<void>;
  onSaveWriterDocument?: (data: Omit<WriterDocument, 'id' | 'updatedAt'>, id?: number) => Promise<number>;
  onDeleteWriterDocument?: (id: number) => Promise<void>;
  onSaveMinute: (data: Omit<VisitMinute, 'id' | 'createdAt'>, id?: number) => Promise<void>;
  onDeleteMinute: (id: number) => Promise<void>;
  onSaveReport: (data: Omit<PeriodicReport, 'id'>, id?: number) => Promise<void>;
  onDeleteReport: (id: number) => Promise<void>;
  onSaveLiteraryReport: (data: Omit<LiteraryReport, 'id' | 'createdAt'>, id?: number) => Promise<number>;
  onDeleteLiteraryReport: (id: number) => Promise<void>;
}

const DOC_TYPES: Array<{
  id: DocStudioId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'enrollment', label: 'شهادة تسجيل', desc: 'تعبئة تلقائية لبيانات الطفل والخدمات', icon: FileBadge },
  { id: 'attendance_cert', label: 'شهادة حضور ومواظبة', desc: 'إحصائيات حضور حقيقية من السجل', icon: UserCheck },
  { id: 'literary_report', label: 'تقرير أدبي دوري', desc: 'تقرير قابل للتعديل وإدراج الصور', icon: BookText },
  { id: 'writer', label: 'الكاتب (محرر متقدم)', desc: 'تنسيق Word وتصدير بترويسة أو بدون', icon: PenTool },
  { id: 'guardian_attest', label: 'إشهاد إداري / ولي الأمر', desc: 'فردي أو جماعي مع جدول الخدمات', icon: FileCheck2 },
  { id: 'periodic_report', label: 'تقرير تربوي ودوري', desc: 'تقرير إنساني بأربع خانات للأطراف', icon: ClipboardList },
  { id: 'visit_minute', label: 'محضر زيارة ميدانية', desc: 'حضور الأطر والملاحظات والتوصيات', icon: FileText },
  { id: 'support_dossier', label: 'وثائق ملف الدعم', desc: 'طلب دعم، تصريح بالشرف، والتزام', icon: FileText },
  { id: 'services_roster', label: 'لوائح المستفيدين والخدمات', desc: 'مصفوفة أفقية للخدمات والتوقيعات', icon: FileSpreadsheet },
  { id: 'issued_registry', label: 'سجل الشهادات الصادرة', desc: 'توثيق تلقائي بالمرجع التسلسلي وQR', icon: History },
];

export const CertificatesReportsPage: React.FC<CertificatesReportsPageProps> = ({
  settings,
  beneficiaries,
  staff,
  receipts,
  transactions = [],
  writerDocuments = [],
  visitMinutes,
  periodicReports,
  literaryReports,
  attendanceRecords,
  issuedCertificates = [],
  onRecordIssuedCertificate,
  onDeleteIssuedCertificate,
  onSaveBeneficiary,
  onDeleteBeneficiary,
  onSaveReceipt,
  onDeleteReceipt,
  onSaveTransaction,
  onDeleteTransaction,
  onSaveWriterDocument,
  onDeleteWriterDocument,
  onSaveMinute,
  onDeleteMinute,
  onSaveReport,
  onDeleteReport,
  onSaveLiteraryReport,
  onDeleteLiteraryReport,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [docType, setDocType] = useState<DocStudioId>('enrollment');
  const [showDigitalStamp, setShowDigitalStamp] = useState<boolean>(true);
  const [registrySearch, setRegistrySearch] = useState<string>('');
  const [registryFeedback, setRegistryFeedback] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const computeSequentialRef = useMemo(() => {
    const yearTag = (settings.schoolYear || todayIso.slice(0, 4)).replace(/[^0-9/]/g, '');
    const prefix = `AGDZ-${yearTag}-`;
    let maxSeq = 0;
    for (const c of issuedCertificates) {
      const m = c.referenceNumber.match(/(\d+)$/);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    }
    return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
  }, [issuedCertificates, settings.schoolYear, todayIso]);

  // Enrollment Certificate Assisted Drafting State
  const [enrollChildId, setEnrollChildId] = useState<number>(beneficiaries[0]?.id ?? 0);
  const [enrollRef, setEnrollRef] = useState<string>(() => getNextCertificateRef(settings.schoolYear));
  const [enrollDate, setEnrollDate] = useState<string>(todayIso);
  const [enrollNote, setEnrollNote] = useState<string>(
    'يتابع المستفيد حصصه بصفة منتظمة في إطار برنامج التأهيل التربوي والنفسي وشبه الطبي داخل المركز.'
  );

  // Attendance Certificate Assisted Drafting State
  const [attPersonType, setAttPersonType] = useState<AttendancePersonType>('beneficiary');
  const [attPersonId, setAttPersonId] = useState<number>(beneficiaries[0]?.id ?? 0);
  const [attStart, setAttStart] = useState<string>(`${todayIso.slice(0, 7)}-01`);
  const [attEnd, setAttEnd] = useState<string>(todayIso);
  const [attRef, setAttRef] = useState<string>(() => getNextCertificateRef(settings.schoolYear));
  const [attIssueDate, setAttIssueDate] = useState<string>(todayIso);
  const [attNote, setAttNote] = useState<string>(
    'تثمن إدارة المركز التزام المعني(ة) بالأمر ومواظبته الفاعلة على الأنشطة والحصص المبرمجة.'
  );

  useEffect(() => {
    if (issuedCertificates.some((c) => c.referenceNumber === enrollRef)) {
      setEnrollRef(computeSequentialRef);
    }
    if (issuedCertificates.some((c) => c.referenceNumber === attRef)) {
      setAttRef(computeSequentialRef);
    }
  }, [issuedCertificates, computeSequentialRef, enrollRef, attRef]);

  const recordCertIssue = async (
    kind: string,
    label: string,
    benId: number | null,
    benName: string,
    refNum: string,
    issueDate: string,
    summary: string
  ) => {
    if (!onRecordIssuedCertificate) return;
    if (issuedCertificates.some((c) => c.referenceNumber === refNum)) return;
    const saved = await onRecordIssuedCertificate({
      referenceNumber: refNum,
      docType: kind,
      docTypeLabel: label,
      beneficiaryId: benId,
      beneficiaryName: benName,
      issueDate,
      schoolYear: settings.schoolYear,
      summary,
    });
    setRegistryFeedback(`تم توثيق الوثيقة في سجل الشهادات الصادرة بالمرجع ${saved.referenceNumber}`);
    setTimeout(() => setRegistryFeedback(null), 3500);
  };

  const selectedEnrollChild =
    beneficiaries.find((b) => b.id === enrollChildId) ?? beneficiaries[0] ?? null;

  const attPersonList = attPersonType === 'beneficiary' ? beneficiaries : staff;
  const selectedAttPerson =
    attPersonList.find((p) => p.id === attPersonId) ?? attPersonList[0] ?? null;

  const attStats = useMemo(() => {
    if (!selectedAttPerson) {
      return { present: 0, late: 0, excused: 0, absent: 0, total: 0, ratePct: '0.0' };
    }
    const list = attendanceRecords.filter(
      (r) =>
        r.personType === attPersonType &&
        r.personId === selectedAttPerson.id &&
        (!attStart || r.date >= attStart) &&
        (!attEnd || r.date <= attEnd)
    );
    const present = list.filter((r) => r.status === 'present').length;
    const late = list.filter((r) => r.status === 'late').length;
    const excused = list.filter((r) => r.status === 'excused').length;
    const absent = list.filter((r) => r.status === 'absent').length;
    const total = list.length;
    const ratePct = total > 0 ? computePercentage(present + late, total) : '100.0';
    return { present, late, excused, absent, total, ratePct };
  }, [attendanceRecords, attPersonType, selectedAttPerson, attStart, attEnd]);

  const attPersonRoleLabel =
    attPersonType === 'beneficiary'
      ? 'طفل(ة) مستفيد(ة) بالمركز السوسيوتربوي'
      : (selectedAttPerson as MedicalStaff | null)?.specialty || 'إطار بالمركز';

  const attPersonIdentifier =
    attPersonType === 'beneficiary'
      ? (selectedAttPerson as Beneficiary | null)?.guardianCin
        ? `ولي الأمر: ${(selectedAttPerson as Beneficiary).guardianCin}`
        : ''
      : (selectedAttPerson as MedicalStaff | null)?.cin || '';

  const attPeriodLabel = `من ${formatDateAr(attStart)} إلى ${formatDateAr(attEnd)}`;

  return (
    <div className="space-y-5">
      {/* Studio Heading */}
      <div className="no-print pb-4 border-b border-[#DCE3EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#102A43]">
            استصدار الإشهادات والتقارير
          </h1>
          <p className="text-sm text-[#52606D] mt-1">
            اختر نوع الوثيقة ليتم إعدادها تلقائياً من قاعدة البيانات مع إمكانية التعديل المباشر والطباعة (PDF) أو التصدير (Word / ODT)
          </p>
        </div>
      </div>

      {exportError && (
        <div className="no-print bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 rounded-lg text-sm flex items-center justify-between">
          <span>{exportError}</span>
          <button type="button" onClick={() => setExportError(null)} className="text-xs underline cursor-pointer">
            إغلاق
          </button>
        </div>
      )}

      {/* Document Type Selector Strip */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {DOC_TYPES.map((dt) => {
          const Icon = dt.icon;
          const active = docType === dt.id;
          return (
            <button
              key={dt.id}
              type="button"
              onClick={() => setDocType(dt.id)}
              className={`text-right px-3.5 py-3 rounded-xl border transition-colors cursor-pointer flex items-start gap-2.5 ${
                active
                  ? 'bg-[#102A43] text-white border-[#102A43]'
                  : 'bg-white text-[#102A43] border-[#DCE3EC] hover:bg-[#F8FAFC]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${active ? 'text-[#5EEAD4]' : 'text-[#0F766E]'}`} />
              <div className="min-w-0">
                <p className="font-display font-semibold text-sm truncate">{dt.label}</p>
                <p className={`text-[11px] truncate mt-0.5 ${active ? 'text-slate-300' : 'text-[#64748B]'}`}>
                  {dt.desc}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* 1. ENROLLMENT CERTIFICATE (شهادة تسجيل) */}
      {docType === 'enrollment' && selectedEnrollChild && (
        <div className="space-y-4">
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-4">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">المستفيد(ة)</label>
              <select
                value={selectedEnrollChild.id}
                onChange={(e) => setEnrollChildId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
              >
                {beneficiaries.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.fullName} — {b.guardianName}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">رقم المرجع</label>
              <input
                type="text"
                dir="ltr"
                value={enrollRef}
                onChange={(e) => setEnrollRef(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">تاريخ الإصدار</label>
              <input
                type="date"
                value={enrollDate}
                onChange={(e) => setEnrollDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div className="lg:col-span-4 flex flex-wrap items-center justify-end gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102A43] bg-[#F8FAFC] border border-[#DCE3EC] px-3 py-2 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={showDigitalStamp}
                  onChange={(e) => setShowDigitalStamp(e.target.checked)}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>إظهار الختم والتوقيع الرقمي عند الطباعة</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  recordCertIssue(
                    'enrollment',
                    'شهادة تسجيل',
                    selectedEnrollChild.id,
                    selectedEnrollChild.fullName,
                    enrollRef,
                    enrollDate,
                    `ولي الأمر: ${selectedEnrollChild.guardianName}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>اعتماد وحفظ في السجل</span>
              </button>
            </div>
            {registryFeedback && (
              <div className="sm:col-span-2 lg:col-span-12 px-3 py-2 bg-[#E6F4F1] border border-[#0F766E]/30 text-[#0F766E] text-xs font-semibold rounded-lg">
                {registryFeedback}
              </div>
            )}
            <div className="sm:col-span-2 lg:col-span-12">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">ملاحظة إضافية مقترحة (تُدرج في نص الشهادة)</label>
              <input
                type="text"
                value={enrollNote}
                onChange={(e) => setEnrollNote(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
          </div>

          <div className="overflow-x-auto pb-4 print-only-container">
            <EditableSheet
              singlePage
              exportFilename={`شهادة_تسجيل_${selectedEnrollChild.fullName}`}
              exportTitle={`شهادة تسجيل - ${selectedEnrollChild.fullName}`}
              label="شهادة التسجيل جاهزة وقابلة للتعديل المباشر قبل الطباعة"
              onBeforeExport={() =>
                recordCertIssue(
                  'enrollment',
                  'شهادة تسجيل',
                  selectedEnrollChild.id,
                  selectedEnrollChild.fullName,
                  enrollRef,
                  enrollDate,
                  `ولي الأمر: ${selectedEnrollChild.guardianName}`
                )
              }
            >
              <OfficialHeader settings={settings} compact />
              <div className="text-right font-mono-num text-xs text-[#475569] mt-1">
                المرجع: {enrollRef}
              </div>
              <div className="text-center my-4">
                <h2 className="font-display font-bold text-2xl text-[#102A43] underline underline-offset-8 decoration-2">
                  شهادة تسجيل
                </h2>
                <p className="text-sm font-display font-semibold text-[#0F766E] mt-2">
                  الموسم الدراسي {settings.schoolYear}
                </p>
              </div>
              <div className="text-[15.5px] leading-[1.75] text-justify space-y-3 my-4 text-[#111827]">
                <p>
                  تشهد إدارة <strong>{settings.associationNameAr}</strong>، الكائن مقرها بـ{' '}
                  <strong>{settings.city} ({settings.province})</strong>، بأن الطفل(ة):
                </p>
                <table className="text-[14px] my-3">
                  <tbody>
                    <tr>
                      <th className="py-2 px-3 bg-[#E6F4F1] text-right w-52 font-display">الاسم الكامل</th>
                      <td className="py-2 px-3 font-bold text-[#102A43]">{selectedEnrollChild.fullName}</td>
                    </tr>
                    <tr>
                      <th className="py-2 px-3 bg-[#F8FAFC] text-right font-display">تاريخ الازدياد / السن</th>
                      <td className="py-2 px-3 tabular-nums">
                        {selectedEnrollChild.birthDate ? formatDateAr(selectedEnrollChild.birthDate) : '—'} ({selectedEnrollChild.age} سنوات)
                      </td>
                    </tr>
                    <tr>
                      <th className="py-2 px-3 bg-[#F8FAFC] text-right font-display">ولي الأمر ورقم البطاقة الوطنية</th>
                      <td className="py-2 px-3">
                        {selectedEnrollChild.guardianName}
                        {selectedEnrollChild.guardianCin ? ` — ${selectedEnrollChild.guardianCin}` : ''}
                      </td>
                    </tr>
                    <tr>
                      <th className="py-2 px-3 bg-[#F8FAFC] text-right font-display">تاريخ التسجيل بالمركز</th>
                      <td className="py-2 px-3 font-mono-num">{formatDateAr(selectedEnrollChild.enrollmentDate)}</td>
                    </tr>
                    <tr>
                      <th className="py-2 px-3 bg-[#E6F4F1] text-right font-display">الخدمات المستفاد منها</th>
                      <td className="py-2 px-3 text-[#102A43]">
                        {SERVICE_DEFINITIONS.filter((s) => selectedEnrollChild.services[s.key])
                          .map((s) => s.labelAr)
                          .join('، ') || 'الخدمات التربوية والتأهيلية'}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p>
                  مسجل(ة) بصفة رسمية لدى <strong>{settings.centerNameAr}</strong> برسم الموسم الدراسي{' '}
                  <strong className="font-mono-num">{settings.schoolYear}</strong>.
                </p>
                {enrollNote && <p className="text-[14.5px] text-[#334155]">{enrollNote}</p>}
                <p>وقد سُلِّمت هذه الشهادة للمعني(ة) بالأمر قصد الإدلاء بها عند الحاجة.</p>
              </div>
              <div className="mt-4 text-left text-[14.5px] font-display font-semibold text-[#102A43]">
                حرر بـ {settings.city} في: <span className="font-mono-num">{formatDateAr(enrollDate)}</span>
              </div>
              <OfficialSignatures
                compact
                items={[
                  { title: 'مدير المركز', subtitle: settings.directorName },
                  { title: 'رئيسة الجمعية وخاتمها', subtitle: settings.presidentName },
                ]}
              />
              <CertificateQrBlock
                referenceNumber={enrollRef}
                beneficiaryName={selectedEnrollChild.fullName}
                issueDate={enrollDate}
                docTypeLabel="شهادة تسجيل"
                showDigitalStamp={showDigitalStamp}
                associationName={settings.associationNameAr}
              />
            </EditableSheet>
          </div>
        </div>
      )}

      {/* 2. ATTENDANCE CERTIFICATE (شهادة حضور ومواظبة) */}
      {docType === 'attendance_cert' && selectedAttPerson && (
        <div className="space-y-4">
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">الفئة</label>
              <select
                value={attPersonType}
                onChange={(e) => {
                  const next = e.target.value as AttendancePersonType;
                  setAttPersonType(next);
                  setAttPersonId(next === 'beneficiary' ? beneficiaries[0]?.id ?? 0 : staff[0]?.id ?? 0);
                }}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
              >
                <option value="beneficiary">المستفيدون</option>
                <option value="staff">الأطر والعاملات والإدارة</option>
              </select>
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">المعني(ة) بالأمر</label>
              <select
                value={selectedAttPerson.id}
                onChange={(e) => setAttPersonId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
              >
                {attPersonList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">من تاريخ</label>
              <input
                type="date"
                value={attStart}
                onChange={(e) => setAttStart(e.target.value)}
                className="w-full px-2.5 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">إلى تاريخ</label>
              <input
                type="date"
                value={attEnd}
                onChange={(e) => setAttEnd(e.target.value)}
                className="w-full px-2.5 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div className="lg:col-span-3 flex flex-wrap items-center justify-end gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102A43] bg-[#F8FAFC] border border-[#DCE3EC] px-2.5 py-2 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={showDigitalStamp}
                  onChange={(e) => setShowDigitalStamp(e.target.checked)}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>الختم الرقمي</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  recordCertIssue(
                    'attendance_cert',
                    'شهادة حضور ومواظبة',
                    attPersonType === 'beneficiary' ? selectedAttPerson.id : null,
                    selectedAttPerson.fullName,
                    attRef,
                    attIssueDate,
                    `نسبة المواظبة: ${attStats.ratePct}% (${attPeriodLabel})`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>حفظ بالسجل</span>
              </button>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">المرجع</label>
              <input
                type="text"
                dir="ltr"
                value={attRef}
                onChange={(e) => setAttRef(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">تاريخ الإصدار</label>
              <input
                type="date"
                value={attIssueDate}
                onChange={(e) => setAttIssueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-8">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">عبارة ختامية / تقديرية</label>
              <input
                type="text"
                value={attNote}
                onChange={(e) => setAttNote(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
          </div>

          <div className="overflow-x-auto pb-4 print-only-container">
            <EditableSheet
              singlePage
              exportFilename={`شهادة_حضور_${selectedAttPerson.fullName}`}
              exportTitle={`شهادة حضور ومواظبة - ${selectedAttPerson.fullName}`}
              label="شهادة الحضور والمواظبة مملوءة تلقائياً من السجل وقابلة للتعديل المباشر"
              onBeforeExport={() =>
                recordCertIssue(
                  'attendance_cert',
                  'شهادة حضور ومواظبة',
                  attPersonType === 'beneficiary' ? selectedAttPerson.id : null,
                  selectedAttPerson.fullName,
                  attRef,
                  attIssueDate,
                  `نسبة المواظبة: ${attStats.ratePct}% (${attPeriodLabel})`
                )
              }
            >
              <OfficialHeader settings={settings} compact />
              <div className="text-right font-mono-num text-xs text-[#475569] mt-1">
                المرجع: {attRef}
              </div>
              <div className="text-center my-4">
                <h2 className="font-display font-bold text-2xl text-[#102A43] underline underline-offset-8 decoration-2">
                  شهادة حضور ومواظبة
                </h2>
                <p className="text-sm font-display font-semibold text-[#0F766E] mt-2">
                  {attPeriodLabel}
                </p>
              </div>
              <div className="text-[15.5px] leading-[1.75] text-justify space-y-3.5 my-4 text-[#111827]">
                <p>
                  تشهد إدارة <strong>{settings.centerNameAr}</strong> التابع لـ{' '}
                  <strong>{settings.associationNameAr}</strong> بأن{' '}
                  {attPersonType === 'beneficiary' ? 'الطفل(ة)' : 'السيد(ة)'}{' '}
                  <strong className="underline decoration-dotted underline-offset-4">
                    {selectedAttPerson.fullName}
                  </strong>{' '}
                  ({attPersonRoleLabel})
                  {attPersonIdentifier ? (
                    <>
                      ، الحامل(ة) لرقم التعريف:{' '}
                      <strong className="font-mono-num">{attPersonIdentifier}</strong>
                    </>
                  ) : null}
                  ، قد سُجلت له/لها خلال الفترة المذكورة الحصيلة الرسمية التالية:
                </p>

                <table className="text-[14px] text-center my-3">
                  <thead>
                    <tr className="bg-[#102A43] text-white font-display">
                      <th className="py-2 px-2.5 bg-[#0F766E]">حصص الحضور</th>
                      <th className="py-2 px-2.5">التأخر</th>
                      <th className="py-2 px-2.5">الغياب المبرر</th>
                      <th className="py-2 px-2.5">الغياب غير المبرر</th>
                      <th className="py-2 px-2.5 bg-[#0F766E]">نسبة المواظبة</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="font-mono-num font-bold text-base">
                      <td className="py-2.5 px-2.5 text-[#0F766E]">{attStats.present}</td>
                      <td className="py-2.5 px-2.5 text-sky-700">{attStats.late}</td>
                      <td className="py-2.5 px-2.5 text-amber-700">{attStats.excused}</td>
                      <td className="py-2.5 px-2.5 text-rose-700">{attStats.absent}</td>
                      <td className="py-2.5 px-2.5 text-[#0F766E]">{attStats.ratePct}%</td>
                    </tr>
                  </tbody>
                </table>

                {attStats.total === 0 && (
                  <p className="no-print text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    ملاحظة: لا توجد تسجيلات حضور محفوظة لهذا الشخص ضمن الفترة المختارة؛ يمكنك تعديل الأرقام مباشرة أو تغيير نطاق التاريخ.
                  </p>
                )}

                {attNote && <p className="text-[14.5px] text-[#334155]">{attNote}</p>}
                <p>وقد سُلِّمت هذه الشهادة بطلب من المعني(ة) بالأمر للإدلاء بها لدى من يهمه الأمر.</p>
              </div>
              <div className="mt-4 text-left text-[14.5px] font-display font-semibold text-[#102A43]">
                حرر بـ {settings.city} في: <span className="font-mono-num">{formatDateAr(attIssueDate)}</span>
              </div>
              <OfficialSignatures
                compact
                items={[
                  { title: 'مدير المركز', subtitle: settings.directorName },
                  { title: 'رئيسة الجمعية وخاتمها', subtitle: settings.presidentName },
                ]}
              />
              <CertificateQrBlock
                referenceNumber={attRef}
                beneficiaryName={selectedAttPerson.fullName}
                issueDate={attIssueDate}
                docTypeLabel="شهادة حضور ومواظبة"
                showDigitalStamp={showDigitalStamp}
                associationName={settings.associationNameAr}
              />
            </EditableSheet>
          </div>
        </div>
      )}

      {/* 3. PERIODIC LITERARY REPORT (تقرير أدبي دوري) */}
      {docType === 'literary_report' && (
        <LiteraryReportSection
          settings={settings}
          beneficiaries={beneficiaries}
          staff={staff}
          attendanceRecords={attendanceRecords}
          reports={literaryReports}
          onSaveReport={onSaveLiteraryReport}
          onDeleteReport={onDeleteLiteraryReport}
        />
      )}

      {/* 3B. ADVANCED WRITER STUDIO */}
      {docType === 'writer' && (
        <WriterStudioPage
          settings={settings}
          documents={writerDocuments}
          onSaveDocument={onSaveWriterDocument || (async () => 0)}
          onDeleteDocument={onDeleteWriterDocument || (async () => {})}
        />
      )}

      {/* 4. GUARDIAN ATTESTATION */}
      {docType === 'guardian_attest' && (
        <Model19Page settings={settings} beneficiaries={beneficiaries} />
      )}

      {/* 5. PERIODIC & EDUCATIONAL REPORTS */}
      {docType === 'periodic_report' && (
        <MinutesPage
          key="reports"
          settings={settings}
          staff={staff}
          visitMinutes={visitMinutes}
          periodicReports={periodicReports}
          initialTab="reports"
          onSaveMinute={onSaveMinute}
          onDeleteMinute={onDeleteMinute}
          onSaveReport={onSaveReport}
          onDeleteReport={onDeleteReport}
        />
      )}

      {/* 7. VISIT MINUTES */}
      {docType === 'visit_minute' && (
        <MinutesPage
          key="minutes"
          settings={settings}
          staff={staff}
          visitMinutes={visitMinutes}
          periodicReports={periodicReports}
          initialTab="minutes"
          onSaveMinute={onSaveMinute}
          onDeleteMinute={onDeleteMinute}
          onSaveReport={onSaveReport}
          onDeleteReport={onDeleteReport}
        />
      )}

      {/* 8. SUPPORT DOSSIER LETTERS */}
      {docType === 'support_dossier' && (
        <OfficialDossierPage settings={settings} beneficiaries={beneficiaries} staff={staff} />
      )}

      {/* 9. BENEFICIARIES SERVICES MATRIX */}
      {docType === 'services_roster' && (
        <Model7Page settings={settings} beneficiaries={beneficiaries} staff={staff} />
      )}

      {/* 10. ISSUED CERTIFICATES REGISTRY */}
      {docType === 'issued_registry' && (
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-[#102A43]">
                سجل الشهادات الصادرة ({issuedCertificates.length})
              </h2>
              <p className="text-xs text-[#52606D]">
                يُحفظ في هذا السجل تلقائياً كل شهادة يتم تصديرها أو طباعتها برقم مرجعي تسلسلي يمنع التكرار.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={registrySearch}
                  onChange={(e) => setRegistrySearch(e.target.value)}
                  placeholder="بحث بالمرجع أو المستفيد أو النوع..."
                  className="pr-9 pl-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg w-64"
                />
              </div>
              <button
                type="button"
                disabled={issuedCertificates.length === 0}
                onClick={() => {
                  const rows = issuedCertificates.map((c) => ({
                    'الرقم المرجعي': c.referenceNumber,
                    'نوع الوثيقة': c.docTypeLabel,
                    'المستفيد / المعني': c.beneficiaryName,
                    'تاريخ الإصدار': c.issueDate,
                    'الموسم الدراسي': c.schoolYear,
                    'ملاحظات': c.summary,
                    'تاريخ التوثيق': c.createdAt,
                  }));
                  const ws = XLSX.utils.json_to_sheet(rows);
                  const wb = XLSX.utils.book_new();
                  XLSX.utils.book_append_sheet(wb, ws, 'سجل الشهادات');
                  XLSX.writeFile(wb, `سجل_الشهادات_الصادرة_${settings.schoolYear}.xlsx`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>تصدير Excel</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-[#DCE3EC] rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-[#F8FAFC] text-[#52606D] border-b border-[#DCE3EC]">
                <tr>
                  <th className="py-2.5 px-3 text-right font-semibold">الرقم المرجعي</th>
                  <th className="py-2.5 px-3 text-right font-semibold">نوع الوثيقة</th>
                  <th className="py-2.5 px-3 text-right font-semibold">المستفيد / المعني</th>
                  <th className="py-2.5 px-3 text-center font-semibold">تاريخ الإصدار</th>
                  <th className="py-2.5 px-3 text-center font-semibold">الموسم</th>
                  <th className="py-2.5 px-3 text-right font-semibold">ملخص</th>
                  <th className="py-2.5 px-3 text-center font-semibold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {issuedCertificates
                  .filter((c) => {
                    const q = registrySearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      c.referenceNumber.toLowerCase().includes(q) ||
                      c.beneficiaryName.toLowerCase().includes(q) ||
                      c.docTypeLabel.toLowerCase().includes(q)
                    );
                  })
                  .map((c) => (
                    <tr key={c.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-mono-num font-bold text-[#0F766E]" dir="ltr">
                        {c.referenceNumber}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#102A43]">{c.docTypeLabel}</td>
                      <td className="py-2.5 px-3 font-semibold text-[#102A43]">{c.beneficiaryName}</td>
                      <td className="py-2.5 px-3 text-center font-mono-num">{c.issueDate}</td>
                      <td className="py-2.5 px-3 text-center font-mono-num">{c.schoolYear}</td>
                      <td className="py-2.5 px-3 text-[#52606D]">{c.summary || '—'}</td>
                      <td className="py-2.5 px-3 text-center">
                        {onDeleteIssuedCertificate && (
                          <button
                            type="button"
                            onClick={() => onDeleteIssuedCertificate(c.id)}
                            className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                            title="حذف من السجل"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                {issuedCertificates.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#64748B]">
                      لم يتم توثيق أي شهادة صادرة بعد. عند طباعة أو تصدير أي شهادة سيتم تسجيلها هنا تلقائياً.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  );
};
