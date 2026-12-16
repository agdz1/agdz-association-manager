import React, { useState } from 'react';
import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import {
  DISABILITY_TYPE_LABELS,
  MONTHS_AR,
  OFFICIAL_DISABILITY_CODES,
  type AssociationSettings,
  type Beneficiary,
  type MedicalStaff,
} from '../types';
import { OfficialHeader } from '../components/OfficialHeader';
import { EditableSheet } from '../components/EditableSheet';
import { computePercentage } from '../utils/tafqeet';
import { exportModel7Docx } from '../utils/docxExport';
import { exportBeneficiariesWorkbook, type ExcelOrOdsFormat } from '../utils/officeExport';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';

interface Model7PageProps {
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
  staff?: MedicalStaff[];
}

export const Model7Page: React.FC<Model7PageProps> = ({ settings, beneficiaries, staff = [] }) => {
  const [variant, setVariant] = useState<'7' | '7a' | '7b'>('7');
  const [month, setMonth] = useState<string>(MONTHS_AR[new Date().getMonth()] || 'يناير');
  const [year, setYear] = useState<string>(String(new Date().getFullYear()));
  const [hasResourceRoom, setHasResourceRoom] = useState<'نعم' | 'لا'>('نعم');
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingSheet, setExportingSheet] = useState<ExcelOrOdsFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const total = beneficiaries.length;
  const females = beneficiaries.filter((b) => b.gender === 'أنثى').length;
  const femalePct = computePercentage(females, total);

  const countDeep = beneficiaries.filter((b) => b.disabilitySeverity === 'عميقة').length;
  const countMod = beneficiaries.filter((b) => b.disabilitySeverity === 'متوسطة').length;
  const countLight = beneficiaries.filter((b) => b.disabilitySeverity === 'خفيفة').length;

  const variantHeading =
    variant === '7'
      ? {
          code: 'اللائحة الاسمية — البرنامج أ',
          title: 'دعم برنامج الخدمات التربوية والتأهيلية والتكوينية والعلاجية الوظيفية داخل المؤسسة المتخصصة',
        }
      : variant === '7a'
      ? {
          code: 'اللائحة الاسمية — البرنامج ب',
          title: 'برنامج خدمات دعم الإدماج المدرسي داخل المؤسسات التعليمية العمومية',
        }
      : {
          code: 'اللائحة الاسمية — البرنامج ت',
          title: 'برنامج الخدمات العلاجية الوظيفية التكميلية داخل المؤسسة المتخصصة',
        };

  const handleDocx = async () => {
    setExportError(null);
    setExporting(true);
    try {
      await exportModel7Docx(settings, beneficiaries, month, year, variant, staff, hasResourceRoom);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير ملف Word.');
    } finally {
      setExporting(false);
    }
  };

  const handleSheetExport = async (fmt: ExcelOrOdsFormat) => {
    setExportError(null);
    setExportingSheet(fmt);
    try {
      await exportBeneficiariesWorkbook(beneficiaries, fmt);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير الجدول.');
    } finally {
      setExportingSheet(null);
    }
  };

  const handlePdf = async () => {
    setExportError(null);
    setExportingPdf(true);
    try {
      await exportActivePrintContainerPdf(`لائحة_المستفيدين_والخدمات_${variant}`, {
        landscape: true,
        title: variantHeading.code,
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير ملف PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const findStaffCin = (keyword: string) =>
    staff.find((s) => s.specialty.includes(keyword))?.cin || '';

  return (
    <div className="space-y-5">
      {/* Control Toolbar */}
      <div className="no-print flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="font-display font-bold text-xl text-[#102A43]">
            لوائح المستفيدين والخدمات
          </h1>
          <p className="text-sm text-[#52606D] mt-1">
            مصفوفة المستفيدين والخدمات (A / I / SP / T / Dys / H) مع خانات توقيعات المختصين
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
            {([
              { id: '7', label: 'البرنامج A (المؤسسة)' },
              { id: '7a', label: 'البرنامج B (الإدماج)' },
              { id: '7b', label: 'البرنامج C (التكميلي)' },
            ] as const).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVariant(v.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  variant === v.id ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-[#DCE3EC] rounded-lg text-[#102A43]"
          >
            {MONTHS_AR.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>

          <input
            type="text"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="w-20 px-2.5 py-2 text-sm bg-white border border-[#DCE3EC] rounded-lg font-mono-num text-center"
          />

          <button
            type="button"
            onClick={() => handleSheetExport('xlsx')}
            disabled={exportingSheet !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
            <span>{exportingSheet === 'xlsx' ? 'تصدير...' : 'Excel'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSheetExport('ods')}
            disabled={exportingSheet !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#102A43]" />
            <span>{exportingSheet === 'ods' ? 'تصدير...' : 'ODF (.ods)'}</span>
          </button>

          <button
            type="button"
            onClick={handleDocx}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-4 h-4 text-[#0F766E]" />
            <span>{exporting ? 'جاري التصدير...' : 'Word'}</span>
          </button>

          <button
            type="button"
            onClick={handlePdf}
            disabled={exportingPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <FileDown className="w-4 h-4" />
            <span>{exportingPdf ? 'جاري التصدير...' : 'تصدير PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة</span>
          </button>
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

      {variant === '7a' && (
        <div className="no-print flex items-center gap-3 text-sm bg-white border border-[#DCE3EC] rounded-lg px-4 py-2.5">
          <span className="font-medium text-[#102A43]">مؤسسة تعليمية تتوفر على قاعات للموارد للتأهيل والدعم:</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="radio" checked={hasResourceRoom === 'نعم'} onChange={() => setHasResourceRoom('نعم')} className="accent-[#0F766E]" />
            <span>نعم</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="radio" checked={hasResourceRoom === 'لا'} onChange={() => setHasResourceRoom('لا')} className="accent-[#0F766E]" />
            <span>لا</span>
          </label>
        </div>
      )}

      {/* Printable Official A4 Landscape Sheet */}
      <div className="overflow-x-auto pb-4 print-only-container">
        <EditableSheet
          landscape
          exportFilename={`لائحة_المستفيدين_والخدمات_${variant}`}
          exportTitle={variantHeading.code}
          label="لائحة المستفيدين والخدمات قابلة للتعديل المباشر قبل الطباعة"
        >
          <OfficialHeader settings={settings} compact />

          <div className="flex items-start justify-between gap-4 mb-2.5">
            <div className="text-right">
              <p className="font-display font-bold text-sm text-[#0F766E]">{variantHeading.code}</p>
              <h2 className="font-display font-bold text-[15px] text-[#102A43]">
                - {variantHeading.title}
              </h2>
            </div>
            <div className="text-left text-[11px] font-display font-semibold text-[#334155] shrink-0 tabular-nums">
              شهر: {month} {year}
            </div>
          </div>

          <table className="text-[10.5px] text-center">
            <thead>
              <tr className="bg-[#102A43] text-white font-display">
                <th rowSpan={2} className="p-1.5 w-8">رت</th>
                <th rowSpan={2} className="p-1.5 text-right min-w-[155px]">اسم المرشح المستفيد(ة)</th>
                <th rowSpan={2} className="p-1.5 w-10">السن</th>
                <th rowSpan={2} className="p-1.5 w-14">نوع الإعاقة</th>
                <th colSpan={3} className="p-1 bg-[#1A3A5C]">درجة الإعاقة (وضع علامة * بالخانة الصحيحة)</th>
                <th rowSpan={2} className="p-1.5 w-16 bg-[#0F766E]">التربية الخاصة</th>
                <th colSpan={4} className="p-1 bg-[#0F766E]">العلاجات الشبه الطبية (X)</th>
                <th rowSpan={2} className="p-1.5 w-20 bg-[#0F766E]">الدعم والمواكبة النفسية</th>
                <th rowSpan={2} className="p-1.5 w-16 bg-[#0F766E]">التأهيل المهني</th>
              </tr>
              <tr className="bg-[#F1F5F9] text-[#102A43] font-display font-semibold text-[9.5px]">
                <th className="p-1 w-11">عميقة</th>
                <th className="p-1 w-12">متوسطة</th>
                <th className="p-1 w-11">خفيفة</th>
                <th className="p-1 w-12 font-mono-num">Ergo</th>
                <th className="p-1 w-12 font-mono-num">Ortho</th>
                <th className="p-1 w-12 font-mono-num">Kiné</th>
                <th className="p-1 w-14 font-mono-num">Psychmot</th>
              </tr>
            </thead>
            <tbody>
              {beneficiaries.map((b, idx) => (
                <tr key={b.id} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                  <td className="p-1.5 font-mono-num">{idx + 1}</td>
                  <td className="p-1.5 text-right font-semibold text-[#102A43]">{b.fullName}</td>
                  <td className="p-1.5 font-mono-num">{b.age}</td>
                  <td className="p-1.5 font-mono-num font-bold text-[#102A43]">{b.disabilityType}</td>
                  <td className="p-1.5 font-mono-num font-bold text-[#0F766E]">{b.disabilitySeverity === 'عميقة' ? '*' : ''}</td>
                  <td className="p-1.5 font-mono-num font-bold text-[#0F766E]">{b.disabilitySeverity === 'متوسطة' ? '*' : ''}</td>
                  <td className="p-1.5 font-mono-num font-bold text-[#0F766E]">{b.disabilitySeverity === 'خفيفة' ? '*' : ''}</td>
                  <td className="p-1.5 font-mono-num font-bold">{b.services.specialEducation ? 'X' : ''}</td>
                  <td className="p-1.5 font-mono-num font-bold">{b.services.ergo ? 'X' : ''}</td>
                  <td className="p-1.5 font-mono-num font-bold">{b.services.ortho ? 'X' : ''}</td>
                  <td className="p-1.5 font-mono-num font-bold">{b.services.kine ? 'X' : ''}</td>
                  <td className="p-1.5 font-mono-num font-bold">{b.services.psychomot ? 'X' : ''}</td>
                  <td className="p-1.5 font-mono-num font-bold">{b.services.psychologicalSupport ? 'X' : ''}</td>
                  <td className="p-1.5 font-mono-num font-bold">{b.services.vocationalTraining ? 'X' : ''}</td>
                </tr>
              ))}
              {/* Official Totals Row */}
              <tr className="bg-[#E6F4F1] font-display font-bold text-[#102A43]">
                <td colSpan={4} className="p-1.5 text-right pr-3">المجموع</td>
                <td className="p-1.5 font-mono-num">{countDeep}</td>
                <td className="p-1.5 font-mono-num">{countMod}</td>
                <td className="p-1.5 font-mono-num">{countLight}</td>
                <td className="p-1.5 font-mono-num">{beneficiaries.filter((b) => b.services.specialEducation).length}</td>
                <td className="p-1.5 font-mono-num">{beneficiaries.filter((b) => b.services.ergo).length}</td>
                <td className="p-1.5 font-mono-num">{beneficiaries.filter((b) => b.services.ortho).length}</td>
                <td className="p-1.5 font-mono-num">{beneficiaries.filter((b) => b.services.kine).length}</td>
                <td className="p-1.5 font-mono-num">{beneficiaries.filter((b) => b.services.psychomot).length}</td>
                <td className="p-1.5 font-mono-num">{beneficiaries.filter((b) => b.services.psychologicalSupport).length}</td>
                <td className="p-1.5 font-mono-num">{beneficiaries.filter((b) => b.services.vocationalTraining).length}</td>
              </tr>

              {/* Exact Official Specialists Signature Row from PDF p.12 */}
              <tr className="bg-white text-[9.5px]">
                <td colSpan={7} className="p-2 text-right leading-relaxed">
                  <strong>
                    توقيعات المختصين مع كتابة رقم البطاقة الوطنية للتعريف وعبارة:
                  </strong>{' '}
                  "اطلعت على لائحة المستفيدين والخدمات المقترحة ووافقت".
                </td>
                <td className="p-1.5 align-top h-16">
                  <div className="font-display font-semibold">توقيع</div>
                  <div className="text-[8px] font-mono-num text-slate-500 mt-6">{findStaffCin('التربية') || '.........'}</div>
                </td>
                <td className="p-1.5 align-top">
                  <div className="font-display font-semibold">توقيع</div>
                  <div className="text-[8px] font-mono-num text-slate-500 mt-6">{findStaffCin('الوظيفي') || '.........'}</div>
                </td>
                <td className="p-1.5 align-top">
                  <div className="font-display font-semibold">توقيع</div>
                  <div className="text-[8px] font-mono-num text-slate-500 mt-6">{findStaffCin('النطق') || '.........'}</div>
                </td>
                <td className="p-1.5 align-top">
                  <div className="font-display font-semibold">توقيع</div>
                  <div className="text-[8px] font-mono-num text-slate-500 mt-6">{findStaffCin('الطبي') || '.........'}</div>
                </td>
                <td className="p-1.5 align-top">
                  <div className="font-display font-semibold">توقيع</div>
                  <div className="text-[8px] font-mono-num text-slate-500 mt-6">{findStaffCin('حركي') || '.........'}</div>
                </td>
                <td className="p-1.5 align-top">
                  <div className="font-display font-semibold">توقيع</div>
                  <div className="text-[8px] font-mono-num text-slate-500 mt-6">{findStaffCin('النفسية') || '.........'}</div>
                </td>
                <td className="p-1.5 align-top bg-[#F8FAFC]">
                  <div className="font-display font-bold text-[#102A43]">توقيع رئيس(ة) الجمعية</div>
                  <div className="text-[8.5px] text-[#334155] mt-1">{settings.presidentName}</div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* Official Summary Line */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-4 text-[12px] font-display font-bold text-[#102A43] tabular-nums">
            <span>العدد الإجمالي للمستفيدين: {total}</span>
            <span>عدد المستفيدين الإناث: {females}</span>
            <span>النسبة المئوية (%) للإناث: {femalePct}%</span>
            {variant === '7a' && (
              <span>مؤسسة تتوفر على قاعات للموارد: {hasResourceRoom} · توقيع مدير(ة) المؤسسة التعليمية: ..................</span>
            )}
          </div>

          {/* Exact Official Footnote */}
          <div className="mt-2 pt-2 border-t border-slate-300 text-[9.5px] text-[#475569] leading-relaxed">
            {OFFICIAL_DISABILITY_CODES.map((c) => DISABILITY_TYPE_LABELS[c].footnote).join(' · ')} · ضع علامة (X) أمام الخدمة المستفاد منها وعلامة (*) في درجة الإعاقة.
          </div>
        </EditableSheet>
      </div>
    </div>
  );
};
