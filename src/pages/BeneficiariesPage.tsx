import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Archive,
  Camera,
  FileSpreadsheet,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  DISABILITY_SEVERITIES,
  DISABILITY_TYPE_LABELS,
  OFFICIAL_DISABILITY_CODES,
  SERVICE_DEFINITIONS,
  type Beneficiary,
  type DigitalAttachment,
  type DisabilitySeverity,
  type DisabilityType,
  type Gender,
  type ServiceKey,
} from '../types';
import { Modal } from '../components/Modal';
import { AttachmentsPanel } from '../components/AttachmentsPanel';
import { computePercentage } from '../utils/tafqeet';
import { exportBeneficiariesWorkbook, type ExcelOrOdsFormat } from '../utils/officeExport';
import { openWhatsAppChat } from '../utils/whatsapp';

interface BeneficiariesPageProps {
  beneficiaries: Beneficiary[];
  onSave: (data: Omit<Beneficiary, 'id'>, id?: number) => Promise<void>;
  onArchive: (id: number, reason: string) => Promise<void>;
  onRestore: (id: number) => Promise<void>;
}

const EMPTY_SERVICES: Record<ServiceKey, boolean> = {
  specialEducation: true,
  ortho: false,
  kine: false,
  psychomot: false,
  ergo: false,
  psychologicalSupport: false,
  vocationalTraining: false,
  transport: true,
};

function createEmptyForm(): Omit<Beneficiary, 'id'> {
  return {
    fullName: '',
    gender: 'ذكر',
    age: 8,
    birthDate: '',
    disabilityType: 'A',
    disabilitySeverity: 'متوسطة',
    guardianName: '',
    guardianCin: '',
    guardianPhone: '',
    fatherName: '',
    motherName: '',
    address: '',
    diagnosis: '',
    services: { ...EMPTY_SERVICES },
    enrollmentDate: new Date().toISOString().slice(0, 10),
    photoUrl: '',
    isArchived: false,
    archivedAt: '',
    archiveReason: '',
    attachments: [],
    notes: '',
  };
}

export const BeneficiariesPage: React.FC<BeneficiariesPageProps> = ({
  beneficiaries,
  onSave,
  onArchive,
  onRestore,
}) => {
  const [viewMode, setViewMode] = useState<'active' | 'archive'>('active');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | DisabilityType>('ALL');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | DisabilitySeverity>('ALL');
  const [genderFilter, setGenderFilter] = useState<'ALL' | Gender>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [form, setForm] = useState<Omit<Beneficiary, 'id'>>(createEmptyForm());
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Beneficiary | null>(null);
  const [archiveReason, setArchiveReason] = useState('');
  const [importingExcel, setImportingExcel] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [exportingFormat, setExportingFormat] = useState<ExcelOrOdsFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleExcelImport = async (file: File) => {
    setExportError(null);
    setImportingExcel(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
      let count = 0;
      for (const row of rows) {
        const fullName = String(
          row['الاسم الكامل'] || row['الاسم الكامل للطفل'] || row['الاسم'] || row['fullName'] || row['Name'] || ''
        ).trim();
        if (!fullName) continue;
        const rawGender = String(row['الجنس'] || row['gender'] || 'ذكر').trim();
        const gender: Gender = rawGender.includes('أنثى') || rawGender.toLowerCase() === 'f' ? 'أنثى' : 'ذكر';
        const age = Number(row['السن'] || row['العمر'] || row['age'] || 8) || 8;
        const rawType = String(row['نوع الإعاقة'] || row['الرمز'] || row['disabilityType'] || 'H').trim() as DisabilityType;
        const disabilityType: DisabilityType = OFFICIAL_DISABILITY_CODES.includes(rawType) ? rawType : 'H';
        const rawSev = String(row['درجة الإعاقة'] || row['الدرجة'] || row['disabilitySeverity'] || 'متوسطة').trim();
        const disabilitySeverity: DisabilitySeverity =
          rawSev === 'عميقة' || rawSev === 'متوسطة' || rawSev === 'خفيفة' ? rawSev : 'متوسطة';
        const guardianName = String(row['ولي الأمر'] || row['اسم ولي الأمر'] || row['guardianName'] || 'ولي الأمر').trim();
        const guardianCin = String(row['CIN'] || row['رقم البطاقة الوطنية'] || row['guardianCin'] || 'PB000000').trim();
        const guardianPhone = String(row['الهاتف'] || row['هاتف ولي الأمر'] || row['guardianPhone'] || '').trim();
        await onSave({
          ...createEmptyForm(),
          fullName,
          gender,
          age,
          disabilityType,
          disabilitySeverity,
          guardianName,
          guardianCin,
          guardianPhone,
          notes: String(row['ملاحظات'] || row['notes'] || ''),
        });
        count++;
      }
      setImportNotice(`تم استيراد ${count} مستفيداً من ملف Excel بنجاح.`);
      setTimeout(() => setImportNotice(null), 5000);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر قراءة ملف Excel.');
    } finally {
      setImportingExcel(false);
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  };

  const handleExport = async (fmt: ExcelOrOdsFormat) => {
    setExportError(null);
    setExportingFormat(fmt);
    try {
      await exportBeneficiariesWorkbook(beneficiaries, fmt);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير لائحة المستفيدين.');
    } finally {
      setExportingFormat(null);
    }
  };

  const activeBeneficiaries = useMemo(() => beneficiaries.filter((b) => !b.isArchived), [beneficiaries]);
  const archivedBeneficiaries = useMemo(() => beneficiaries.filter((b) => Boolean(b.isArchived)), [beneficiaries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = viewMode === 'archive' ? archivedBeneficiaries : activeBeneficiaries;
    return base.filter((b) => {
      if (typeFilter !== 'ALL' && b.disabilityType !== typeFilter) return false;
      if (severityFilter !== 'ALL' && b.disabilitySeverity !== severityFilter) return false;
      if (genderFilter !== 'ALL' && b.gender !== genderFilter) return false;
      if (q) {
        return (
          b.fullName.toLowerCase().includes(q) ||
          b.guardianName.toLowerCase().includes(q) ||
          b.guardianCin.toLowerCase().includes(q) ||
          b.diagnosis.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeBeneficiaries, archivedBeneficiaries, viewMode, search, typeFilter, severityFilter, genderFilter]);

  const females = activeBeneficiaries.filter((b) => b.gender === 'أنثى').length;

  const openAdd = () => {
    setEditingId(undefined);
    setForm(createEmptyForm());
    setModalOpen(true);
  };

  const openEdit = (b: Beneficiary) => {
    setEditingId(b.id);
    setForm({
      fullName: b.fullName,
      gender: b.gender,
      age: b.age,
      birthDate: b.birthDate,
      disabilityType: b.disabilityType,
      disabilitySeverity: b.disabilitySeverity,
      guardianName: b.guardianName,
      guardianCin: b.guardianCin,
      guardianPhone: b.guardianPhone,
      fatherName: b.fatherName,
      motherName: b.motherName,
      address: b.address,
      diagnosis: b.diagnosis,
      services: { ...b.services },
      enrollmentDate: b.enrollmentDate,
      photoUrl: b.photoUrl || '',
      isArchived: Boolean(b.isArchived),
      archivedAt: b.archivedAt || '',
      archiveReason: b.archiveReason || '',
      attachments: b.attachments || [],
      notes: b.notes,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.guardianName.trim() || !form.guardianCin.trim()) return;
    setSaving(true);
    try {
      await onSave(form, editingId);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const toggleService = (key: ServiceKey) => {
    setForm((prev) => ({
      ...prev,
      services: { ...prev.services, [key]: !prev.services[key] },
    }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#102A43]">
            سجل المستفيدين وأولياء الأمور
          </h1>
          <p className="text-sm text-[#52606D] mt-1 tabular-nums">
            النشطون: {activeBeneficiaries.length} · الأرشيف: {archivedBeneficiaries.length} · الإناث: {females} ({computePercentage(females, activeBeneficiaries.length)}%)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-[#DCE3EC] bg-white p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('active')}
              className={`px-3 py-1.5 rounded-md cursor-pointer ${viewMode === 'active' ? 'bg-[#102A43] text-white' : 'text-[#52606D]'}`}
            >
              النشطون ({activeBeneficiaries.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('archive')}
              className={`px-3 py-1.5 rounded-md cursor-pointer ${viewMode === 'archive' ? 'bg-amber-600 text-white' : 'text-[#52606D]'}`}
            >
              الأرشيف ({archivedBeneficiaries.length})
            </button>
          </div>
          <button
            type="button"
            disabled={importingExcel}
            onClick={() => excelInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-[#E6F4F1] border border-[#0F766E]/30 hover:bg-[#d2ebe5] text-[#0F766E] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Upload className="w-4 h-4" />
            <span>{importingExcel ? 'جاري الاستيراد...' : 'استيراد من Excel'}</span>
          </button>
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleExcelImport(e.target.files[0])}
          />
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
            <span>{exportingFormat === 'xlsx' ? 'تصدير...' : 'Excel'}</span>
          </button>
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleExport('ods')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#102A43]" />
            <span>{exportingFormat === 'ods' ? 'تصدير...' : 'ODF (.ods)'}</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مستفيد جديد</span>
          </button>
        </div>
      </div>

      {importNotice && (
        <div className="bg-[#E6F4F1] border border-[#0F766E]/30 text-[#0F766E] px-4 py-2.5 rounded-lg text-sm font-semibold">
          {importNotice}
        </div>
      )}

      {exportError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 rounded-lg text-sm flex items-center justify-between">
          <span>{exportError}</span>
          <button type="button" onClick={() => setExportError(null)} className="text-xs underline cursor-pointer">
            إغلاق
          </button>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="البحث باسم الطفل، التشخيص، ولي الأمر، أو CIN..."
            className="w-full pr-9 pl-3 py-2 text-sm bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | DisabilityType)}
            className="px-3 py-2 text-sm bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg text-[#102A43]"
          >
            <option value="ALL">جميع أنواع الإعاقة</option>
            {OFFICIAL_DISABILITY_CODES.map((code) => (
              <option key={code} value={code}>
                {code} — {DISABILITY_TYPE_LABELS[code].ar}
              </option>
            ))}
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | DisabilitySeverity)}
            className="px-3 py-2 text-sm bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg text-[#102A43]"
          >
            <option value="ALL">جميع الدرجات</option>
            {DISABILITY_SEVERITIES.map((sev) => (
              <option key={sev} value={sev}>{sev}</option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
            {([
              { id: 'ALL', label: 'الكل' },
              { id: 'ذكر', label: 'ذكور' },
              { id: 'أنثى', label: 'إناث' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setGenderFilter(opt.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  genderFilter === opt.id
                    ? 'bg-white text-[#102A43] shadow-sm'
                    : 'text-[#52606D] hover:text-[#102A43]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-10 h-10 text-[#CBD5E1] mx-auto mb-3" />
            <p className="font-display font-semibold text-[#102A43]">لا توجد سجلات مطابقة</p>
            <p className="text-sm text-[#52606D] mt-1">قم بتعديل شروط البحث أو إضافة مستفيد جديد إلى قاعدة البيانات.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F8FAFC] text-[#52606D] border-b border-[#DCE3EC]">
                <tr>
                  <th className="py-3 px-4 text-right font-semibold">#</th>
                  <th className="py-3 px-4 text-right font-semibold">الاسم الكامل للطفل</th>
                  <th className="py-3 px-3 text-center font-semibold">الجنس / السن</th>
                  <th className="py-3 px-3 text-right font-semibold">الرمز والدرجة</th>
                  <th className="py-3 px-4 text-right font-semibold">ولي الأمر / CIN</th>
                  <th className="py-3 px-4 text-right font-semibold">الخدمات المستفاد منها</th>
                  <th className="py-3 px-4 text-center font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {filtered.map((b, idx) => {
                  const activeServices = SERVICE_DEFINITIONS.filter((s) => b.services[s.key]).map((s) => s.shortAr);
                  return (
                    <tr key={b.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-4 font-mono-num text-[#64748B]">{idx + 1}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {b.photoUrl ? (
                            <img
                              src={b.photoUrl}
                              alt={b.fullName}
                              className="w-10 h-10 rounded-full object-cover border border-[#DCE3EC] shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-[#E6F4F1] text-[#0F766E] font-bold text-xs flex items-center justify-center shrink-0">
                              {b.fullName.trim().slice(0, 2)}
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-[#102A43]">{b.fullName}</div>
                            <div className="text-xs text-[#64748B] mt-0.5 max-w-xs truncate">
                              {b.diagnosis || b.notes}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center text-[#334155] tabular-nums whitespace-nowrap">
                        {b.gender} · {b.age} س
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-[#102A43]">
                          {DISABILITY_TYPE_LABELS[b.disabilityType]?.short || b.disabilityType}
                        </div>
                        <div className="text-xs text-[#0F766E]">درجة {b.disabilitySeverity}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-[#102A43] font-medium">{b.guardianName}</div>
                        <div className="text-xs text-[#52606D] font-mono-num flex items-center gap-1.5 mt-0.5">
                          <span>{b.guardianCin}{b.guardianPhone ? ` · ${b.guardianPhone}` : ''}</span>
                          {b.guardianPhone && (
                            <button
                              type="button"
                              onClick={() =>
                                openWhatsAppChat(
                                  b.guardianPhone,
                                  `السلام عليكم ورحمة الله، نحييكم من ${'جمعية أكدز لذوي الاحتياجات الخاصة'} بخصوص الطفل(ة) ${b.fullName}.`
                                )
                              }
                              title="فتح محادثة واتساب مع ولي الأمر"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 text-[10px] font-bold cursor-pointer"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>واتساب</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-xs text-[#334155] leading-relaxed max-w-sm">
                          {activeServices.length > 0 ? activeServices.join(' · ') : 'لا توجد خدمات محددة'}
                        </p>
                        {b.attachments && b.attachments.length > 0 && (
                          <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded bg-slate-100 text-[#102A43] font-medium">
                            {b.attachments.length} مرفقات رقمية
                          </span>
                        )}
                        {b.isArchived && b.archiveReason && (
                          <span className="inline-block mt-1 mr-1 text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-800">
                            سبب المغادرة: {b.archiveReason} ({b.archivedAt})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(b)}
                            title="تعديل والاطلاع على المرفقات"
                            className="p-2 text-[#1A3A5C] hover:bg-[#E2E8F0]/70 rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {b.isArchived ? (
                            <button
                              type="button"
                              onClick={() => onRestore(b.id)}
                              title="استعادة من الأرشيف"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#0F766E] bg-[#E6F4F1] hover:bg-[#d2ebe5] rounded-lg cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>استعادة</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setArchiveReason('');
                                setArchiveTarget(b);
                              }}
                              title="أرشفة / مغادرة"
                              className="p-2 text-amber-700 hover:bg-amber-50 rounded-lg cursor-pointer"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'تعديل ملف المستفيد' : 'إضافة مستفيد جديد'}
        subtitle="بيانات الطفل وولي الأمر وتصنيف الإعاقة المعتمد في دليل المساطر"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Beneficiary Photo Upload */}
          <div className="flex items-center gap-4 bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl p-3">
            {form.photoUrl ? (
              <img
                src={form.photoUrl}
                alt="صورة المستفيد"
                className="w-16 h-16 rounded-full object-cover border-2 border-[#0F766E] shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center shrink-0">
                <Camera className="w-6 h-6" />
              </div>
            )}
            <div className="flex-1">
              <p className="text-xs font-bold text-[#102A43] mb-1">صورة الطفل المستفيد</p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-medium cursor-pointer hover:bg-[#1A3A5C]">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{form.photoUrl ? 'تغيير الصورة' : 'رفع صورة'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => setForm((prev) => ({ ...prev, photoUrl: String(reader.result || '') }));
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {form.photoUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, photoUrl: '' }))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs hover:bg-rose-50 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>إزالة</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#102A43] mb-1">الاسم الكامل للطفل *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">الجنس *</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              >
                <option value="ذكر">ذكر</option>
                <option value="أنثى">أنثى</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">تاريخ الازدياد</label>
              <input
                type="date"
                value={form.birthDate}
                onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">السن *</label>
              <input
                type="number"
                min={1}
                max={40}
                required
                value={form.age}
                onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">درجة الإعاقة *</label>
              <select
                value={form.disabilitySeverity}
                onChange={(e) => setForm({ ...form, disabilitySeverity: e.target.value as DisabilitySeverity })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              >
                {DISABILITY_SEVERITIES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#102A43] mb-1">نوع الإعاقة (الرمز الرسمي) *</label>
              <select
                value={form.disabilityType}
                onChange={(e) => setForm({ ...form, disabilityType: e.target.value as DisabilityType })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              >
                {OFFICIAL_DISABILITY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code} — {DISABILITY_TYPE_LABELS[code].ar} ({DISABILITY_TYPE_LABELS[code].fr})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">التشخيص الدقيق</label>
              <input
                type="text"
                value={form.diagnosis}
                onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
                placeholder="مثال: اضطراب طيف التوحد"
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">اسم ولي الأمر *</label>
              <input
                type="text"
                required
                value={form.guardianName}
                onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">رقم البطاقة الوطنية (CIN) *</label>
              <input
                type="text"
                required
                dir="ltr"
                value={form.guardianCin}
                onChange={(e) => setForm({ ...form, guardianCin: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left"
                placeholder="PB145820"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">هاتف ولي الأمر</label>
              <input
                type="text"
                dir="ltr"
                value={form.guardianPhone}
                onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left"
                placeholder="0661000000"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">اسم الأب (للمشروع الفردي)</label>
              <input
                type="text"
                value={form.fatherName}
                onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">اسم الأم (للمشروع الفردي)</label>
              <input
                type="text"
                value={form.motherName}
                onChange={(e) => setForm({ ...form, motherName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">العنوان السكني</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#DCE3EC]">
            <label className="block text-sm font-semibold text-[#102A43] mb-3">
              الخدمات المستفاد منها بالمركز
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {SERVICE_DEFINITIONS.map((s) => {
                const checked = form.services[s.key];
                return (
                  <label
                    key={s.key}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-sm cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#E6F4F1] border-[#0F766E] text-[#102A43] font-medium'
                        : 'bg-[#F8FAFC] border-[#DCE3EC] text-[#52606D] hover:bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleService(s.key)}
                      className="w-4 h-4 accent-[#0F766E] rounded"
                    />
                    <span>{s.labelAr}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">ملاحظات تربوية أو طبية</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>

          {/* Digital Attachments inside Beneficiary Profile */}
          <AttachmentsPanel
            attachments={form.attachments || []}
            onChange={(next: DigitalAttachment[]) => setForm({ ...form, attachments: next })}
            presetLabels={['الشهادة الطبية', 'البطاقة الوطنية لولي الأمر', 'عقد الازدياد', 'وثيقة أخرى']}
            title="المرفقات الرقمية للمستفيد (PDF / صور)"
          />

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#DCE3EC]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[#52606D] bg-white border border-[#DCE3EC] rounded-lg cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#0B5D56] rounded-lg disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'جاري الحفظ...' : editingId ? 'حفظ التعديلات' : 'إضافة المستفيد'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="تأكيد أرشفة / مغادرة المستفيد"
        maxWidth="max-w-md"
      >
        <div className="space-y-3">
          <p className="text-sm text-[#334155]">
            سيتم نقل ملف الطفل <strong className="text-[#102A43]">{archiveTarget?.fullName}</strong> إلى{' '}
            <strong>الأرشيف</strong> مع الاحتفاظ بسجله في الإحصائيات السنوية وإمكانية استعادته لاحقاً.
          </p>
          <div>
            <label className="block text-xs font-semibold text-[#102A43] mb-1">سبب المغادرة / الأرشفة (اختياري)</label>
            <input
              type="text"
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder="مثال: انتقال لمدينة أخرى، إدماج مدرسي كامل..."
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2.5 mt-6">
          <button
            type="button"
            onClick={() => setArchiveTarget(null)}
            className="px-4 py-2 text-sm font-medium text-[#52606D] bg-white border border-[#DCE3EC] rounded-lg cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!archiveTarget) return;
              await onArchive(archiveTarget.id, archiveReason.trim());
              setArchiveTarget(null);
            }}
            className="px-4 py-2 text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer"
          >
            تأكيد الأرشفة
          </button>
        </div>
      </Modal>
    </div>
  );
};
