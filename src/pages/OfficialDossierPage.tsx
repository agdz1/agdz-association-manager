import React, { useState } from 'react';
import { FileDown, Printer } from 'lucide-react';
import {
  DISABILITY_TYPE_LABELS,
  OFFICIAL_DISABILITY_CODES,
  type AssociationSettings,
  type Beneficiary,
  type MedicalStaff,
} from '../types';
import { OfficialHeader } from '../components/OfficialHeader';
import { EditableSheet } from '../components/EditableSheet';
import { computePercentage } from '../utils/tafqeet';
import { exportOfficialDossierDocx } from '../utils/docxExport';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';

interface OfficialDossierPageProps {
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
  staff: MedicalStaff[];
}

type DossierFormId = 'm1' | 'm3' | 'm4' | 'm5' | 'm6';

export const OfficialDossierPage: React.FC<OfficialDossierPageProps> = ({
  settings,
  beneficiaries,
  staff,
}) => {
  const [formId, setFormId] = useState<DossierFormId>('m1');
  const [programs, setPrograms] = useState({ a: true, b: false, c: false });
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleDocx = async () => {
    setExportError(null);
    setExporting(true);
    try {
      await exportOfficialDossierDocx(settings, beneficiaries, staff, formId, programs);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير ملف Word.');
    } finally {
      setExporting(false);
    }
  };

  const handlePdf = async () => {
    setExportError(null);
    setExportingPdf(true);
    try {
      await exportActivePrintContainerPdf(`ملف_الدعم_${formId}`, {
        landscape: false,
        singlePage: true,
        title: 'وثائق ورسائل ملف الدعم الإداري',
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير ملف PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const total = beneficiaries.length;
  const females = beneficiaries.filter((b) => b.gender === 'أنثى').length;
  const femalePctNum = total > 0 ? (females / total) * 100 : 0;
  const femalePct = computePercentage(females, total);

  const countSpecialty = (keyword: string) =>
    staff.filter((s) => s.specialty.includes(keyword)).length;

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="font-display font-bold text-xl text-[#102A43]">
            وثائق ورسائل ملف الدعم الإداري
          </h1>
          <p className="text-sm text-[#52606D] mt-1">
            رسائل وإقرارات صندوق دعم الحماية الاجتماعية والتماسك الاجتماعي، تُعبّأ تلقائياً من قاعدة البيانات
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
            {([
              { id: 'm1', label: 'طلب الدعم' },
              { id: 'm3', label: 'تصريح بالشرف' },
              { id: 'm4', label: 'التخصص والمجال' },
              { id: 'm5', label: 'القدرات التدبيرية' },
              { id: 'm6', label: 'التزام الزيارات' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFormId(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  formId === item.id ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleDocx}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <FileDown className="w-4 h-4 text-[#0F766E]" />
            <span>{exporting ? 'تصدير...' : 'Word'}</span>
          </button>

          <button
            type="button"
            onClick={handlePdf}
            disabled={exportingPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <FileDown className="w-4 h-4" />
            <span>{exportingPdf ? 'تصدير...' : 'تصدير PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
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

      {formId === 'm1' && (
        <div className="no-print flex flex-wrap items-center gap-4 bg-white border border-[#DCE3EC] rounded-lg px-4 py-2.5 text-sm">
          <span className="font-semibold text-[#102A43]">البرامج موضوع طلب الدعم:</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={programs.a} onChange={(e) => setPrograms((p) => ({ ...p, a: e.target.checked }))} className="accent-[#0F766E]" />
            <span>أ — داخل المؤسسة المتخصصة</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={programs.b} onChange={(e) => setPrograms((p) => ({ ...p, b: e.target.checked }))} className="accent-[#0F766E]" />
            <span>ب — دعم الإدماج المدرسي</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={programs.c} onChange={(e) => setPrograms((p) => ({ ...p, c: e.target.checked }))} className="accent-[#0F766E]" />
            <span>ت — الخدمات العلاجية التكميلية</span>
          </label>
        </div>
      )}

      {/* Printable Official Sheet */}
      <div className="overflow-x-auto pb-4 print-only-container">
        <EditableSheet
          singlePage
          exportFilename={`وثيقة_ملف_الدعم_${formId}`}
          exportTitle="وثائق ملف الدعم الإداري"
          label="الوثيقة قابلة للتعديل المباشر قبل الطباعة"
        >
          <OfficialHeader settings={settings} compact />

          {/* REQUEST LETTER */}
          {formId === 'm1' && (
            <div className="text-[17px] leading-10 space-y-5 mt-4">
              <p className="font-display font-bold text-sm text-[#475569]">وثيقة إدارية — طلب الدعم</p>
              <div className="text-center space-y-1 my-8 font-display font-bold text-[#102A43]">
                <p>مــــن</p>
                <p>السيد(ة) رئيس(ة) {settings.associationNameAr} ({settings.presidentName})</p>
                <p className="pt-4">إلــــى</p>
                <p>السيد مدير التعاون الوطني</p>
              </div>
              <p className="font-display font-bold text-[#102A43]">
                الموضوع: طلب دعم تحسين ظروف تمدرس الأطفال في وضعية إعاقة.
              </p>
              <p className="text-justify">
                في إطار "صندوق دعم الحماية الاجتماعية والتماسك الاجتماعي"، تتقدم <strong>{settings.associationNameAr}</strong> بطلب دعم تحسين ظروف تمدرس الأشخاص في وضعية إعاقة المعوزين منهم، وذلك في إطار برنامج:
              </p>
              <ul className="space-y-3 pr-6">
                <li className={programs.a ? 'font-bold underline underline-offset-4 text-[#102A43]' : 'text-[#64748B]'}>
                  أ- برنامج للخدمات التربوية والتأهيلية والتكوينية والعلاجية الوظيفية داخل المؤسسة المتخصصة.
                </li>
                <li className={programs.b ? 'font-bold underline underline-offset-4 text-[#102A43]' : 'text-[#64748B]'}>
                  ب- برنامج للخدمات التربوية والتأهيلية والعلاجية الوظيفية لدعم الإدماج المدرسي داخل المؤسسات التعليمية العمومية.
                </li>
                <li className={programs.c ? 'font-bold underline underline-offset-4 text-[#102A43]' : 'text-[#64748B]'}>
                  ت- برنامج للخدمات العلاجية الوظيفية التكميلية داخل المؤسسة المتخصصة.
                </li>
              </ul>
              <div className="text-center pt-16 font-display font-bold text-[#102A43]">
                <p>توقيع رئيس(ة) الجمعية وخاتم الجمعية</p>
                <p className="text-sm font-normal text-[#475569] mt-1">{settings.presidentName}</p>
              </div>
            </div>
          )}

          {/* MODEL 3 */}
          {formId === 'm3' && (
            <div className="text-[18px] leading-10 space-y-6 mt-4">
              <p className="font-display font-bold text-sm text-[#475569]">وثيقة إدارية — تصريح بالشرف</p>
              <h2 className="font-display font-bold text-3xl text-center underline underline-offset-8 text-[#102A43] my-10">
                تصريح بالشرف
              </h2>
              <p>أنا الموقع(ة) أسفله :</p>
              <p>السيد(ة) : <strong>{settings.presidentName}</strong></p>
              <p>بصفتي رئيس(ة) جمعية: <strong>{settings.associationNameAr}</strong></p>
              <p className="pt-6 text-justify font-semibold">
                ألتزم بأن لا يوجه أي دعم مالي من أي جهة عمومية أو خصوصية، لتغطية نفس تعويضات الأطر ولنفس الفترة الزمنية ولنفس الخدمات المندرجة في الدليل المسطري لدعم التمدرس المندرج في إطار صندوق دعم الحماية الاجتماعية والتماسك الاجتماعي.
              </p>
              <div className="text-center pt-16 font-display font-bold text-[#102A43]">
                <p>توقيع رئيس(ة) الجمعية وخاتم الجمعية</p>
                <p className="text-sm text-[#0F766E] mt-1">(توقيع مصادق عليه)</p>
              </div>
            </div>
          )}

          {/* MODEL 4 */}
          {formId === 'm4' && (
            <div className="mt-4">
              <p className="font-display font-bold text-sm text-[#475569]">بطاقة التخصص والمجال الترابي</p>
              <h2 className="font-display font-bold text-2xl text-center text-[#102A43] my-6">
                التخصص والمجال الترابي لتدخل الجمعية
              </h2>
              <table className="text-[14.5px]">
                <tbody>
                  <tr>
                    <td colSpan={4} className="p-3 bg-[#F8FAFC] font-display font-bold text-[#102A43]">
                      اسم الجمعية: {settings.associationNameAr}
                    </td>
                  </tr>
                  <tr>
                    <th className="p-3 text-right w-56 bg-[#E6F4F1] font-display align-top">الإعاقة السائدة ضمن الفئة المستفيدة</th>
                    <td colSpan={3} className="p-3 leading-8">
                      {OFFICIAL_DISABILITY_CODES.map((code) => (
                        <div key={code}>
                          - {DISABILITY_TYPE_LABELS[code].footnote} : عدد المستفيدين:{' '}
                          <strong className="font-mono-num">
                            {beneficiaries.filter((b) => b.disabilityType === code).length}
                          </strong>
                        </div>
                      ))}
                    </td>
                  </tr>
                  <tr>
                    <th className="p-3 text-right bg-[#E6F4F1] font-display">المجال الترابي لتدخل الجمعية</th>
                    <td colSpan={3} className="p-3 leading-7">
                      <div>الجهة: <strong>{settings.region}</strong></div>
                      <div>العمالة / الإقليم: <strong>{settings.province}</strong> ({settings.city})</div>
                    </td>
                  </tr>
                  <tr>
                    <th className="p-3 text-right bg-[#F1F5F9] font-display">
                      <div>مجموع عدد المستفيدين: <span className="font-mono-num">{total}</span></div>
                      <div>عدد المستفيدين الإناث: <span className="font-mono-num">{females}</span></div>
                      <div>نسبة الإناث: <span className="font-mono-num">{femalePct}%</span></div>
                    </th>
                    <td className={`p-3 text-center font-display font-bold ${femalePctNum < 50 ? 'bg-[#E6F4F1] text-[#0F766E]' : ''}`}>
                      أقل من 50% {femalePctNum < 50 ? '☑' : '☐'}
                    </td>
                    <td className={`p-3 text-center font-display font-bold ${femalePctNum === 50 ? 'bg-[#E6F4F1] text-[#0F766E]' : ''}`}>
                      يساوي 50% {femalePctNum === 50 ? '☑' : '☐'}
                    </td>
                    <td className={`p-3 text-center font-display font-bold ${femalePctNum > 50 ? 'bg-[#E6F4F1] text-[#0F766E]' : ''}`}>
                      أكبر من 50% {femalePctNum > 50 ? '☑' : '☐'}
                    </td>
                  </tr>
                </tbody>
              </table>
              <div className="text-center pt-14 font-display font-bold text-[#102A43]">
                <p>توقيع وخاتم رئيس(ة) الجمعية</p>
                <p className="text-sm font-normal text-[#475569] mt-1">{settings.presidentName}</p>
              </div>
            </div>
          )}

          {/* MODEL 5 */}
          {formId === 'm5' && (
            <div className="mt-4">
              <p className="font-display font-bold text-sm text-[#475569]">بطاقة القدرات التدبيرية للجمعية</p>
              <h2 className="font-display font-bold text-2xl text-center text-[#102A43] my-6">
                القدرات التدبيرية للجمعية
              </h2>
              <table className="text-[13.5px] text-center">
                <tbody>
                  <tr>
                    <td colSpan={7} className="p-3 text-right font-display font-bold bg-[#F8FAFC]">
                      اسم الجمعية: {settings.associationNameAr}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} className="p-2.5 font-display font-bold">
                      العدد الإجمالي للمستفيدين: <span className="font-mono-num">{total}</span>
                    </td>
                    <td colSpan={2} className="p-2.5 font-display font-semibold">برنامج أ: <span className="font-mono-num">{total}</span></td>
                    <td colSpan={2} className="p-2.5 font-display font-semibold">برنامج ب: 0</td>
                    <td className="p-2.5 font-display font-semibold">برنامج ت: 0</td>
                  </tr>
                  <tr className="bg-[#102A43] text-white font-display">
                    <th rowSpan={2} className="p-2 w-40">نسبة التغطية والتأطير</th>
                    <th colSpan={6} className="p-2">عدد مختصي العلاج شبه الطبي والدعم النفسي والتأهيل التربوي والمهني</th>
                  </tr>
                  <tr className="bg-[#E6F4F1] text-[#102A43] font-display font-semibold text-[12px]">
                    <th className="p-2">تصحيح النطق</th>
                    <th className="p-2">الترويض الطبي</th>
                    <th className="p-2">العلاج الوظيفي</th>
                    <th className="p-2">النفس حركي</th>
                    <th className="p-2">الدعم النفسي</th>
                    <th className="p-2">التربية الخاصة</th>
                  </tr>
                  <tr>
                    <td className="p-3 text-right font-medium">عدد الأطر التي تتولى تقديم سلة الخدمات موضوع الدعم</td>
                    <td className="p-3 font-mono-num font-bold text-lg">{countSpecialty('النطق')}</td>
                    <td className="p-3 font-mono-num font-bold text-lg">{countSpecialty('الطبي')}</td>
                    <td className="p-3 font-mono-num font-bold text-lg">{countSpecialty('الوظيفي')}</td>
                    <td className="p-3 font-mono-num font-bold text-lg">{countSpecialty('حركي')}</td>
                    <td className="p-3 font-mono-num font-bold text-lg">{countSpecialty('النفس')}</td>
                    <td className="p-3 font-mono-num font-bold text-lg">{countSpecialty('التربية')}</td>
                  </tr>
                </tbody>
              </table>
              <p className="text-xs text-[#475569] mt-3">
                مع إضافة لائحة اسمية للأطر والمختصين المشرفين على تقديم خدمات التربية والتأهيل والعلاج الوظيفي.
              </p>
              <div className="text-center pt-16 font-display font-bold text-[#102A43]">
                <p>توقيع وخاتم رئيس(ة) الجمعية</p>
                <p className="text-sm font-normal text-[#475569] mt-1">{settings.presidentName}</p>
              </div>
            </div>
          )}

          {/* MODEL 6 */}
          {formId === 'm6' && (
            <div className="text-[18px] leading-10 space-y-6 mt-4">
              <p className="font-display font-bold text-sm text-[#475569]">وثيقة إدارية — التزام بتيسير الزيارات</p>
              <h2 className="font-display font-bold text-3xl text-center underline underline-offset-8 text-[#102A43] my-10">
                التزام
              </h2>
              <p>أشهد أنا الموقع(ة) أسفله :</p>
              <p>الاسم الكامل: <strong>{settings.presidentName}</strong></p>
              <p>رئيس(ة) جمعية: <strong>{settings.associationNameAr}</strong></p>
              <p className="pt-4 text-justify font-semibold">
                أن ألتزم بمد لجن الزيارة التابعة للقطب الاجتماعي بالوثائق الضرورية، وأن أعمل على تيسير الزيارات الميدانية للاطلاع على الخدمات المنصوص عليها في الاتفاقية المبرمة مع التعاون الوطني في إطار خدمات صندوق دعم الحماية الاجتماعية والتماسك الاجتماعي.
              </p>
              <div className="text-center pt-16 font-display font-bold text-[#102A43]">
                <p>توقيع وخاتم الجمعية</p>
                <p className="text-sm font-normal text-[#475569] mt-1">{settings.presidentName}</p>
              </div>
            </div>
          )}
        </EditableSheet>
      </div>
    </div>
  );
};
