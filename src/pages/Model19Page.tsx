import React, { useState } from 'react';
import { FileDown, Layers, Printer, User } from 'lucide-react';
import {
  SERVICE_DEFINITIONS,
  type AssociationSettings,
  type Beneficiary,
} from '../types';
import { OfficialHeader } from '../components/OfficialHeader';
import { EditableSheet } from '../components/EditableSheet';
import { formatDateAr } from '../utils/tafqeet';
import { exportModel19Docx } from '../utils/docxExport';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';

interface Model19PageProps {
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
}

export const Model19Page: React.FC<Model19PageProps> = ({ settings, beneficiaries }) => {
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [selectedId, setSelectedId] = useState<number>(beneficiaries[0]?.id ?? 0);
  const [attestationDate, setAttestationDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const selectedList =
    mode === 'batch'
      ? beneficiaries
      : beneficiaries.filter((b) => b.id === selectedId).length > 0
      ? beneficiaries.filter((b) => b.id === selectedId)
      : beneficiaries.slice(0, 1);

  const handleDocx = async () => {
    if (selectedList.length === 0) return;
    setExportError(null);
    setExporting(true);
    try {
      await exportModel19Docx(settings, selectedList, attestationDate);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير ملف Word.');
    } finally {
      setExporting(false);
    }
  };

  const handlePdf = async () => {
    if (selectedList.length === 0) return;
    setExportError(null);
    setExportingPdf(true);
    try {
      const name =
        mode === 'batch'
          ? `إشهادات_أولياء_الأمور_${selectedList.length}`
          : `إشهاد_ولي_الأمر_${selectedList[0]?.fullName || 'مستفيد'}`;
      await exportActivePrintContainerPdf(name, {
        landscape: false,
        singlePage: true,
        title: 'إشهاد ولي الأمر والخدمات المقدمة',
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير ملف PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="font-display font-bold text-xl text-[#102A43]">
            إشهاد ولي الأمر والخدمات المقدمة
          </h1>
          <p className="text-sm text-[#52606D] mt-1">
            إصدار فردي أو جماعي مع جدول الخدمات الثنائي اللغة وخانة توقيع ولي الأمر (مصادق عليه)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'single' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>طفل واحد</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('batch')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'batch' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>طباعة جماعية ({beneficiaries.length})</span>
            </button>
          </div>

          {mode === 'single' && (
            <select
              value={selectedList[0]?.id ?? ''}
              onChange={(e) => setSelectedId(Number(e.target.value))}
              className="px-3 py-2 text-sm bg-white border border-[#DCE3EC] rounded-lg text-[#102A43]"
            >
              {beneficiaries.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.fullName} — ولي الأمر: {b.guardianName}
                </option>
              ))}
            </select>
          )}

          <input
            type="date"
            value={attestationDate}
            onChange={(e) => setAttestationDate(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-[#DCE3EC] rounded-lg font-mono-num"
          />

          <button
            type="button"
            onClick={handleDocx}
            disabled={exporting || selectedList.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-4 h-4 text-[#0F766E]" />
            <span>{exporting ? 'جاري التصدير...' : 'Word'}</span>
          </button>

          <button
            type="button"
            onClick={handlePdf}
            disabled={exportingPdf || selectedList.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <FileDown className="w-4 h-4" />
            <span>{exportingPdf ? 'جاري التصدير...' : mode === 'batch' ? 'تصدير جماعي PDF' : 'تصدير PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={selectedList.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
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

      {/* Printable Official Sheets */}
      <div className="space-y-8 overflow-x-auto pb-4 print-only-container">
        {selectedList.map((b, idx) => (
          <EditableSheet
            key={b.id}
            singlePage
            exportFilename={`إشهاد_ولي_الأمر_${b.fullName}`}
            exportTitle={`إشهاد إداري - ${b.fullName}`}
            label={`إشهاد (${b.fullName}) قابل للتعديل المباشر قبل الطباعة`}
          >
            <OfficialHeader settings={settings} compact />

            <div className="text-right font-display font-bold text-xs text-[#475569] mt-1">
              إشهاد إداري للاستفادة من الخدمات
            </div>

            <div className="text-center my-2.5">
              <h2 className="font-display font-bold text-2xl text-[#102A43] underline underline-offset-8 decoration-2">
                إشهاد
              </h2>
            </div>

            <div className="text-[15px] leading-[1.68] space-y-1.5 my-2.5 text-[#111827]">
              <p className="font-bold">أشهد أنا الموقع(ة) أسفله :</p>
              <p>
                الاسم الكامل:{' '}
                <strong className="underline decoration-dotted underline-offset-4">{b.guardianName}</strong>
              </p>
              <p>
                ولي أمر الطفل(ة):{' '}
                <strong className="underline decoration-dotted underline-offset-4">{b.fullName}</strong>
              </p>
              <p>
                الحامل(ة) لبطاقة التعريف الوطنية:{' '}
                <strong className="font-mono-num">{b.guardianCin}</strong>
              </p>
              <p className="pt-1 text-justify">
                أن ابني(تي) ي(ت)ستفيد من خدمات التمدرس برسم الموسم الدراسي{' '}
                <strong className="font-mono-num">{settings.schoolYear}</strong> المقدمة في إطار{' '}
                <strong>صندوق دعم الحماية الاجتماعية والتماسك الاجتماعي</strong> من طرف :
              </p>
              <p>
                اسم الجمعية: <strong>{settings.associationNameAr}</strong>
              </p>
              <p>
                اسم المركز/المؤسسة التعليمية: <strong>{settings.centerNameAr}</strong>
              </p>
              <p className="pt-1 font-bold">الخدمات:</p>
            </div>

            <table className="text-[14px] my-2">
              <thead>
                <tr className="bg-[#D9E1EC] text-[#102A43] font-display">
                  <th className="py-1.5 px-2.5 text-right">الخدمات</th>
                  <th className="py-1.5 px-2.5 text-center w-24">نعم</th>
                  <th className="py-1.5 px-2.5 text-center w-24">لا</th>
                </tr>
              </thead>
              <tbody>
                {SERVICE_DEFINITIONS.map((s) => {
                  const yes = b.services[s.key];
                  return (
                    <tr key={s.key}>
                      <td className="py-1.5 px-2.5 text-right font-semibold text-[#102A43]">
                        {s.labelAr} <span className="font-body font-normal text-xs text-[#334155]" dir="ltr">{s.officialFr}</span>
                      </td>
                      <td className="py-1.5 px-2.5 text-center font-mono-num font-bold text-base text-[#0F766E]">
                        {yes ? 'X' : ''}
                      </td>
                      <td className="py-1.5 px-2.5 text-center font-mono-num font-bold text-base text-[#475569]">
                        {!yes ? 'X' : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <p className="text-[12px] text-[#334155] mt-1.5">
              (*) وضع علامة X بالخانة الصحيحة
            </p>

            <div className="mt-3 text-left text-[14px] font-display font-semibold text-[#102A43]">
              حرر بـ {settings.city} في: <span className="font-mono-num">{formatDateAr(attestationDate)}</span>
            </div>

            <div className="avoid-break mt-4 grid grid-cols-2 gap-8 text-center">
              <div>
                <p className="font-display font-bold text-[14px] text-[#102A43]">توقيع ولي الأمر</p>
                <p className="font-display font-semibold text-[12px] text-[#0F766E]">(مصادق عليه)</p>
                <p className="text-[11.5px] text-[#52606D] mt-0.5">{b.guardianName}</p>
                <div className="h-9" />
              </div>
              <div>
                <p className="font-display font-bold text-[14px] text-[#102A43]">تأشير رئيسة الجمعية</p>
                <p className="text-[11.5px] text-[#52606D] mt-0.5">{settings.presidentName}</p>
                <div className="h-9" />
              </div>
            </div>

            {mode === 'batch' && (
              <p className="no-print text-center text-xs text-slate-400 mt-6">
                صفحة {idx + 1} من {selectedList.length}
              </p>
            )}
          </EditableSheet>
        ))}
      </div>
    </div>
  );
};
