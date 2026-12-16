import React, { useState } from 'react';
import { FileDown, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import type {
  AssociationSettings,
  MedicalStaff,
  PeriodicActivity,
  PeriodicReport,
  VisitMinute,
} from '../types';
import { OfficialHeader, OfficialSignatures } from '../components/OfficialHeader';
import { EditableSheet } from '../components/EditableSheet';
import { Modal } from '../components/Modal';
import { formatDateAr } from '../utils/tafqeet';
import { exportPeriodicReportDocx, exportVisitMinuteDocx } from '../utils/docxExport';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';

interface MinutesPageProps {
  settings: AssociationSettings;
  staff: MedicalStaff[];
  visitMinutes: VisitMinute[];
  periodicReports: PeriodicReport[];
  initialTab?: 'minutes' | 'reports';
  onSaveMinute: (data: Omit<VisitMinute, 'id' | 'createdAt'>, id?: number) => Promise<void>;
  onDeleteMinute: (id: number) => Promise<void>;
  onSaveReport: (data: Omit<PeriodicReport, 'id'>, id?: number) => Promise<void>;
  onDeleteReport: (id: number) => Promise<void>;
}

export const MinutesPage: React.FC<MinutesPageProps> = ({
  settings,
  staff,
  visitMinutes,
  periodicReports,
  initialTab = 'minutes',
  onSaveMinute,
  onDeleteMinute,
  onSaveReport,
  onDeleteReport,
}) => {
  const [tab, setTab] = useState<'minutes' | 'reports'>(initialTab);
  const [selectedMinuteId, setSelectedMinuteId] = useState<number>(visitMinutes[0]?.id ?? 0);
  const [selectedReportId, setSelectedReportId] = useState<number>(periodicReports[0]?.id ?? 0);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Minute Modal State
  const [minuteModalOpen, setMinuteModalOpen] = useState(false);
  const [editingMinuteId, setEditingMinuteId] = useState<number | undefined>();
  const [minuteForm, setMinuteForm] = useState<Omit<VisitMinute, 'id' | 'createdAt'>>({
    minuteNumber: '',
    visitDate: new Date().toISOString().slice(0, 10),
    startTime: '09:30',
    endTime: '12:00',
    staffIds: [],
    observations: '',
    recommendations: '',
  });

  // Report Modal State
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [editingReportId, setEditingReportId] = useState<number | undefined>();
  const [reportForm, setReportForm] = useState<Omit<PeriodicReport, 'id'>>({
    cycle: 'الدورة الثانية',
    monthsCovered: 'يناير - فبراير - مارس - أبريل 2026',
    reportDate: new Date().toISOString().slice(0, 10),
    summary: '',
    activities: [{ date: new Date().toISOString().slice(0, 10), title: '', location: settings.centerNameAr, participants: '' }],
    staffNotes: '',
    medicalTeamNotes: '',
    beneficiariesNotes: '',
    guardiansNotes: '',
    humanitarianQuote: '',
    conclusions: '',
  });

  const activeMinute = visitMinutes.find((v) => v.id === selectedMinuteId) ?? visitMinutes[0] ?? null;
  const activeReport = periodicReports.find((r) => r.id === selectedReportId) ?? periodicReports[0] ?? null;

  const openAddMinute = () => {
    setEditingMinuteId(undefined);
    setMinuteForm({
      minuteNumber: `PV-${String(visitMinutes.length + 1).padStart(2, '0')}/${new Date().getFullYear()}`,
      visitDate: new Date().toISOString().slice(0, 10),
      startTime: '09:30',
      endTime: '12:00',
      staffIds: staff.map((s) => s.id),
      observations: '',
      recommendations: '',
    });
    setMinuteModalOpen(true);
  };

  const openEditMinute = (v: VisitMinute) => {
    setEditingMinuteId(v.id);
    setMinuteForm({
      minuteNumber: v.minuteNumber,
      visitDate: v.visitDate,
      startTime: v.startTime,
      endTime: v.endTime,
      staffIds: [...v.staffIds],
      observations: v.observations,
      recommendations: v.recommendations,
    });
    setMinuteModalOpen(true);
  };

  const toggleStaffId = (id: number) => {
    setMinuteForm((prev) => ({
      ...prev,
      staffIds: prev.staffIds.includes(id)
        ? prev.staffIds.filter((x) => x !== id)
        : [...prev.staffIds, id],
    }));
  };

  const openAddReport = () => {
    setEditingReportId(undefined);
    setReportForm({
      cycle: 'الدورة الثانية',
      monthsCovered: '',
      reportDate: new Date().toISOString().slice(0, 10),
      summary: '',
      activities: [{ date: new Date().toISOString().slice(0, 10), title: '', location: settings.centerNameAr, participants: '' }],
      staffNotes: '',
      medicalTeamNotes: '',
      beneficiariesNotes: '',
      guardiansNotes: '',
      humanitarianQuote: 'وراء كل رقم في هذا التقرير حكاية طفل يتعلم خطوةً جديدة نحو الاستقلالية، وأسرة تجد في المركز سنداً متجدداً.',
      conclusions: '',
    });
    setReportModalOpen(true);
  };

  const openEditReport = (r: PeriodicReport) => {
    setEditingReportId(r.id);
    setReportForm({
      cycle: r.cycle,
      monthsCovered: r.monthsCovered,
      reportDate: r.reportDate,
      summary: r.summary,
      activities: r.activities.length > 0 ? r.activities.map((a) => ({ ...a })) : [{ date: r.reportDate, title: '', location: '', participants: '' }],
      staffNotes: r.staffNotes || '',
      medicalTeamNotes: r.medicalTeamNotes || '',
      beneficiariesNotes: r.beneficiariesNotes || '',
      guardiansNotes: r.guardiansNotes || '',
      humanitarianQuote: r.humanitarianQuote || '',
      conclusions: r.conclusions,
    });
    setReportModalOpen(true);
  };

  const updateActivity = (idx: number, field: keyof PeriodicActivity, value: string) => {
    setReportForm((prev) => {
      const next = [...prev.activities];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, activities: next };
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#102A43]">
            محاضر الزيارات والتقارير الدورية
          </h1>
          <p className="text-sm text-[#52606D] mt-1">
            توثيق زيارات الوفد الطبي وشبه الطبي وإعداد التقارير الدورية لأنشطة المركز
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('minutes')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tab === 'minutes' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'
              }`}
            >
              محاضر الزيارات ({visitMinutes.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('reports')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tab === 'reports' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'
              }`}
            >
              التقارير الدورية ({periodicReports.length})
            </button>
          </div>

          {tab === 'minutes' ? (
            <>
              <button
                type="button"
                onClick={openAddMinute}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>محضر زيارة جديد</span>
              </button>
              {activeMinute && (
                <>
                  <button
                    type="button"
                    disabled={exportingDocx}
                    onClick={async () => {
                      setExportError(null);
                      setExportingDocx(true);
                      try {
                        await exportVisitMinuteDocx(settings, activeMinute, staff);
                      } catch (err) {
                        setExportError(err instanceof Error ? err.message : 'تعذر تصدير المحضر بصيغة Word.');
                      } finally {
                        setExportingDocx(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <FileDown className="w-4 h-4 text-[#0F766E]" />
                    <span>{exportingDocx ? 'تصدير...' : 'Word'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingPdf}
                    onClick={async () => {
                      setExportError(null);
                      setExportingPdf(true);
                      try {
                        await exportActivePrintContainerPdf(`محضر_زيارة_${activeMinute.minuteNumber}`, {
                          landscape: false,
                          title: `محضر زيارة رقم ${activeMinute.minuteNumber}`,
                        });
                      } catch (err) {
                        setExportError(err instanceof Error ? err.message : 'تعذر تصدير المحضر PDF.');
                      } finally {
                        setExportingPdf(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>{exportingPdf ? 'تصدير...' : 'تصدير PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>طباعة</span>
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={openAddReport}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>تقرير دوري جديد</span>
              </button>
              {activeReport && (
                <>
                  <button
                    type="button"
                    disabled={exportingDocx}
                    onClick={async () => {
                      setExportError(null);
                      setExportingDocx(true);
                      try {
                        await exportPeriodicReportDocx(settings, activeReport);
                      } catch (err) {
                        setExportError(err instanceof Error ? err.message : 'تعذر تصدير التقرير بصيغة Word.');
                      } finally {
                        setExportingDocx(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <FileDown className="w-4 h-4 text-[#0F766E]" />
                    <span>{exportingDocx ? 'تصدير...' : 'Word'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingPdf}
                    onClick={async () => {
                      setExportError(null);
                      setExportingPdf(true);
                      try {
                        await exportActivePrintContainerPdf(`تقرير_دوري_${activeReport.cycle}_${activeReport.reportDate}`, {
                          landscape: false,
                          title: `التقرير الدوري (${activeReport.cycle}) — ${activeReport.monthsCovered}`,
                        });
                      } catch (err) {
                        setExportError(err instanceof Error ? err.message : 'تعذر تصدير التقرير PDF.');
                      } finally {
                        setExportingPdf(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>{exportingPdf ? 'تصدير...' : 'تصدير PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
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
        <div className="no-print bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 rounded-lg text-sm flex items-center justify-between">
          <span>{exportError}</span>
          <button type="button" onClick={() => setExportError(null)} className="text-xs underline cursor-pointer">
            إغلاق
          </button>
        </div>
      )}

      {/* TAB 1: VISIT MINUTES */}
      {tab === 'minutes' && (
        <>
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
            {visitMinutes.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#52606D]">لا توجد محاضر مسجلة بعد.</div>
            ) : (
              <div className="divide-y divide-[#EEF2F6]">
                {visitMinutes.map((v) => {
                  const active = activeMinute?.id === v.id;
                  return (
                    <div
                      key={v.id}
                      onClick={() => setSelectedMinuteId(v.id)}
                      className={`px-5 py-3.5 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                        active ? 'bg-[#E6F4F1]/60' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div>
                        <p className="font-display font-semibold text-sm text-[#102A43]">
                          محضر رقم {v.minuteNumber}
                          <span className="text-xs font-normal text-[#52606D] mr-3 tabular-nums">
                            {formatDateAr(v.visitDate)} · {v.startTime} - {v.endTime}
                          </span>
                        </p>
                        <p className="text-xs text-[#52606D] mt-0.5 line-clamp-1">{v.observations}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button type="button" onClick={() => openEditMinute(v)} className="p-1.5 text-[#1A3A5C] hover:bg-slate-200/70 rounded-lg cursor-pointer">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => onDeleteMinute(v.id)} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {activeMinute && (
            <div className="overflow-x-auto pb-4 print-only-container">
              <EditableSheet
                exportFilename={`محضر_زيارة_${activeMinute.minuteNumber}`}
                exportTitle={`محضر زيارة ${activeMinute.minuteNumber}`}
                label="محضر زيارة قابل للتعديل المباشر قبل الطباعة"
              >
                <OfficialHeader settings={settings} />

                <div className="text-center my-6">
                  <p className="text-sm font-display font-semibold text-[#0F766E]">محضر رسمي</p>
                  <h2 className="font-display font-bold text-2xl text-[#102A43] mt-1">
                    محضر زيارة الوفد الطبي وشبه الطبي
                  </h2>
                  <p className="font-mono-num text-sm text-[#475569] mt-1">
                    رقم المحضر: {activeMinute.minuteNumber}
                  </p>
                </div>

                <p className="text-[16px] leading-9 text-justify my-4">
                  في يوم <strong className="font-mono-num">{formatDateAr(activeMinute.visitDate)}</strong>، ابتداءً من الساعة{' '}
                  <strong className="font-mono-num">{activeMinute.startTime}</strong> وإلى غاية الساعة{' '}
                  <strong className="font-mono-num">{activeMinute.endTime}</strong>، استقبل{' '}
                  <strong>«{settings.centerNameAr}»</strong> زيارة تفقدية وميدانية للوفد الطبي وشبه الطبي، بحضور الأطر المذكورة أسماؤها أسفله:
                </p>

                <table className="text-[14px] my-5">
                  <thead>
                    <tr className="bg-[#102A43] text-white font-display">
                      <th className="p-2 w-12 text-center">ر.ت</th>
                      <th className="p-2 text-right">الاسم الكامل</th>
                      <th className="p-2 text-right">التخصص / الصفة</th>
                      <th className="p-2 w-36 text-center">التوقيع</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staff.filter((s) => activeMinute.staffIds.includes(s.id)).map((s, idx) => (
                      <tr key={s.id}>
                        <td className="p-2 text-center font-mono-num">{idx + 1}</td>
                        <td className="p-2 font-semibold text-[#102A43]">{s.fullName}</td>
                        <td className="p-2">{s.specialty}</td>
                        <td className="p-2 h-10" />
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="my-5">
                  <h3 className="font-display font-bold text-[15px] text-[#102A43] mb-2">
                    أولاً: الملاحظات والمعاينات الميدانية
                  </h3>
                  <div className="p-4 bg-[#F8FAFC] border border-slate-300 rounded text-[15.5px] leading-8 whitespace-pre-line">
                    {activeMinute.observations}
                  </div>
                </div>

                {activeMinute.recommendations && (
                  <div className="my-5">
                    <h3 className="font-display font-bold text-[15px] text-[#0F766E] mb-2">
                      ثانياً: التوصيات والاقتراحات العملية
                    </h3>
                    <div className="p-4 bg-[#E6F4F1]/40 border border-[#0F766E]/30 rounded text-[15.5px] leading-8 whitespace-pre-line">
                      {activeMinute.recommendations}
                    </div>
                  </div>
                )}

                <p className="mt-6 text-left text-[14.5px] font-display font-semibold text-[#102A43]">
                  حرر بـ {settings.city} في: <span className="font-mono-num">{formatDateAr(activeMinute.visitDate)}</span>
                </p>

                <OfficialSignatures
                  items={[
                    { title: 'مدير المركز', subtitle: settings.directorName },
                    { title: 'منسق الوفد الطبي' },
                    { title: 'تأشير رئيسة الجمعية', subtitle: settings.presidentName },
                  ]}
                />
              </EditableSheet>
            </div>
          )}
        </>
      )}

      {/* TAB 2: PERIODIC REPORTS */}
      {tab === 'reports' && (
        <>
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
            {periodicReports.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#52606D]">لا توجد تقارير دورية مسجلة بعد.</div>
            ) : (
              <div className="divide-y divide-[#EEF2F6]">
                {periodicReports.map((r) => {
                  const active = activeReport?.id === r.id;
                  return (
                    <div
                      key={r.id}
                      onClick={() => setSelectedReportId(r.id)}
                      className={`px-5 py-3.5 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                        active ? 'bg-[#E6F4F1]/60' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div>
                        <p className="font-display font-semibold text-sm text-[#102A43]">
                          تقرير {r.cycle}
                          <span className="text-xs font-normal text-[#0F766E] mr-3">{r.monthsCovered}</span>
                        </p>
                        <p className="text-xs text-[#52606D] mt-0.5 tabular-nums">
                          {r.activities.length} أنشطة وزيارات · تاريخ الإعداد: {formatDateAr(r.reportDate)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button type="button" onClick={() => openEditReport(r)} className="p-1.5 text-[#1A3A5C] hover:bg-slate-200/70 rounded-lg cursor-pointer">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => onDeleteReport(r.id)} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {activeReport && (
            <div className="overflow-x-auto pb-4 print-only-container">
              <EditableSheet
                exportFilename={`تقرير_دوري_${activeReport.cycle}`}
                exportTitle={`التقرير الدوري - ${activeReport.cycle}`}
                label="التقرير الدوري المطوّر قابل للتعديل المباشر قبل الطباعة"
              >
                <OfficialHeader settings={settings} />

                <div className="text-center my-5">
                  <p className="font-display font-semibold text-sm text-[#0F766E]">
                    الموسم الدراسي {settings.schoolYear}
                  </p>
                  <h2 className="font-display font-bold text-2xl text-[#102A43] mt-1">
                    التقرير الدوري لأنشطة المركز — {activeReport.cycle}
                  </h2>
                  <p className="text-sm text-[#475569] mt-1">
                    الأشهر المشمولة: {activeReport.monthsCovered} · تاريخ الإعداد: {formatDateAr(activeReport.reportDate)}
                  </p>
                </div>

                {activeReport.humanitarianQuote && (
                  <div className="my-4 px-4 py-3 bg-[#E6F4F1]/60 border border-[#0F766E]/30 rounded text-center text-[14.5px] leading-7 text-[#102A43] italic">
                    «{activeReport.humanitarianQuote}»
                  </div>
                )}

                {activeReport.summary && (
                  <div className="my-4">
                    <h3 className="font-display font-bold text-[15px] text-[#102A43] mb-1.5">تقديم عام</h3>
                    <p className="text-[15.5px] leading-8 text-justify">{activeReport.summary}</p>
                  </div>
                )}

                <h3 className="font-display font-bold text-[15px] text-[#102A43] mt-5 mb-2">
                  سجل الأنشطة والزيارات الرسمية
                </h3>
                <table className="text-[13.5px]">
                  <thead>
                    <tr className="bg-[#102A43] text-white font-display">
                      <th className="p-2 w-28 text-center">التاريخ</th>
                      <th className="p-2 text-right">النشاط / الزيارة الرسمية</th>
                      <th className="p-2 text-right w-40">المكان</th>
                      <th className="p-2 text-right w-40">المشاركون</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeReport.activities.map((a, idx) => (
                      <tr key={idx} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                        <td className="p-2 text-center font-mono-num">{formatDateAr(a.date)}</td>
                        <td className="p-2 font-semibold text-[#102A43]">{a.title}</td>
                        <td className="p-2">{a.location}</td>
                        <td className="p-2">{a.participants}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {(activeReport.staffNotes || activeReport.medicalTeamNotes || activeReport.beneficiariesNotes || activeReport.guardiansNotes) && (
                  <div className="avoid-break my-5">
                    <h3 className="font-display font-bold text-[15px] text-[#0F766E] mb-2">
                      التتبع الإنساني والوظيفي لمكونات المركز
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px] leading-6">
                      <div className="p-3 border border-slate-300 bg-[#F8FAFC] rounded">
                        <p className="font-display font-bold text-[#102A43] mb-1">خانة الموظفين والأطر الإدارية والتقنية</p>
                        <p className="text-[#334155] whitespace-pre-line">{activeReport.staffNotes || '—'}</p>
                      </div>
                      <div className="p-3 border border-[#0F766E]/35 bg-[#E6F4F1]/40 rounded">
                        <p className="font-display font-bold text-[#0F766E] mb-1">خانة الأطر الطبية وشبه الطبية</p>
                        <p className="text-[#334155] whitespace-pre-line">{activeReport.medicalTeamNotes || '—'}</p>
                      </div>
                      <div className="p-3 border border-[#0F766E]/35 bg-[#E6F4F1]/40 rounded">
                        <p className="font-display font-bold text-[#0F766E] mb-1">خانة المستفيدين وتطورهم التربوي والنفسي</p>
                        <p className="text-[#334155] whitespace-pre-line">{activeReport.beneficiariesNotes || '—'}</p>
                      </div>
                      <div className="p-3 border border-slate-300 bg-[#F8FAFC] rounded">
                        <p className="font-display font-bold text-[#102A43] mb-1">خانة أولياء الأمور والشراكة الأسرية</p>
                        <p className="text-[#334155] whitespace-pre-line">{activeReport.guardiansNotes || '—'}</p>
                      </div>
                    </div>
                  </div>
                )}

                {activeReport.conclusions && (
                  <div className="my-5">
                    <h3 className="font-display font-bold text-[15px] text-[#0F766E] mb-1.5">خلاصة وتوصيات</h3>
                    <p className="text-[15.5px] leading-8 text-justify">{activeReport.conclusions}</p>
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
          )}
        </>
      )}

      {/* Visit Minute Modal */}
      <Modal
        isOpen={minuteModalOpen}
        onClose={() => setMinuteModalOpen(false)}
        title={editingMinuteId ? 'تعديل محضر الزيارة' : 'إنشاء محضر زيارة جديد'}
        maxWidth="max-w-2xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!minuteForm.minuteNumber.trim() || !minuteForm.observations.trim()) return;
            await onSaveMinute(minuteForm, editingMinuteId);
            setMinuteModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">رقم المحضر *</label>
              <input
                type="text"
                required
                dir="ltr"
                value={minuteForm.minuteNumber}
                onChange={(e) => setMinuteForm({ ...minuteForm, minuteNumber: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">التاريخ *</label>
              <input
                type="date"
                required
                value={minuteForm.visitDate}
                onChange={(e) => setMinuteForm({ ...minuteForm, visitDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">ساعة البداية *</label>
              <input
                type="time"
                required
                value={minuteForm.startTime}
                onChange={(e) => setMinuteForm({ ...minuteForm, startTime: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">ساعة النهاية *</label>
              <input
                type="time"
                required
                value={minuteForm.endTime}
                onChange={(e) => setMinuteForm({ ...minuteForm, endTime: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-2">
              الأطر الطبية وشبه الطبية الحاضرة
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {staff.map((s) => {
                const checked = minuteForm.staffIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-sm cursor-pointer ${
                      checked ? 'bg-[#E6F4F1] border-[#0F766E] text-[#102A43] font-medium' : 'bg-[#F8FAFC] border-[#DCE3EC] text-[#52606D]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStaffId(s.id)}
                      className="accent-[#0F766E]"
                    />
                    <span>{s.fullName} — <span className="text-xs opacity-80">{s.specialty}</span></span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">الملاحظات والمعاينات *</label>
            <textarea
              required
              rows={4}
              value={minuteForm.observations}
              onChange={(e) => setMinuteForm({ ...minuteForm, observations: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">التوصيات والاقتراحات</label>
            <textarea
              rows={3}
              value={minuteForm.recommendations}
              onChange={(e) => setMinuteForm({ ...minuteForm, recommendations: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setMinuteModalOpen(false)} className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer">
              إلغاء
            </button>
            <button type="submit" className="px-5 py-2 text-sm text-white bg-[#0F766E] hover:bg-[#0B5D56] rounded-lg cursor-pointer">
              حفظ المحضر
            </button>
          </div>
        </form>
      </Modal>

      {/* Periodic Report Modal */}
      <Modal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        title={editingReportId ? 'تعديل التقرير الدوري' : 'إعداد تقرير دوري جديد'}
        maxWidth="max-w-3xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!reportForm.cycle.trim()) return;
            await onSaveReport(
              { ...reportForm, activities: reportForm.activities.filter((a) => a.title.trim()) },
              editingReportId
            );
            setReportModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">الدورة *</label>
              <input
                type="text"
                required
                value={reportForm.cycle}
                onChange={(e) => setReportForm({ ...reportForm, cycle: e.target.value })}
                placeholder="الدورة الأولى / الثانية"
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">الأشهر المشمولة *</label>
              <input
                type="text"
                required
                value={reportForm.monthsCovered}
                onChange={(e) => setReportForm({ ...reportForm, monthsCovered: e.target.value })}
                placeholder="يناير - فبراير - مارس"
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">تاريخ الإعداد</label>
              <input
                type="date"
                value={reportForm.reportDate}
                onChange={(e) => setReportForm({ ...reportForm, reportDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">تقديم عام</label>
            <textarea
              rows={2}
              value={reportForm.summary}
              onChange={(e) => setReportForm({ ...reportForm, summary: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-semibold text-[#102A43]">الأنشطة والزيارات الرسمية</label>
              <button
                type="button"
                onClick={() =>
                  setReportForm((prev) => ({
                    ...prev,
                    activities: [
                      ...prev.activities,
                      { date: prev.reportDate, title: '', location: settings.centerNameAr, participants: '' },
                    ],
                  }))
                }
                className="text-xs font-medium text-[#0F766E] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة نشاط</span>
              </button>
            </div>
            <div className="space-y-2">
              {reportForm.activities.map((a, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg">
                  <input
                    type="date"
                    value={a.date}
                    onChange={(e) => updateActivity(idx, 'date', e.target.value)}
                    className="sm:col-span-3 px-2 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded font-mono-num"
                  />
                  <input
                    type="text"
                    placeholder="عنوان النشاط"
                    value={a.title}
                    onChange={(e) => updateActivity(idx, 'title', e.target.value)}
                    className="sm:col-span-4 px-2 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded"
                  />
                  <input
                    type="text"
                    placeholder="المكان"
                    value={a.location}
                    onChange={(e) => updateActivity(idx, 'location', e.target.value)}
                    className="sm:col-span-2 px-2 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded"
                  />
                  <div className="sm:col-span-3 flex gap-1">
                    <input
                      type="text"
                      placeholder="المشاركون"
                      value={a.participants}
                      onChange={(e) => updateActivity(idx, 'participants', e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setReportForm((prev) => ({
                          ...prev,
                          activities: prev.activities.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1.5 text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EEF2F6]">
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">خانة الموظفين والأطر الإدارية والتقنية</label>
              <textarea
                rows={2}
                value={reportForm.staffNotes}
                onChange={(e) => setReportForm({ ...reportForm, staffNotes: e.target.value })}
                placeholder="مواظبة الإدارة، السائق، المنسقين..."
                className="w-full px-3 py-2 text-xs border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F766E] mb-1">خانة الأطر الطبية وشبه الطبية</label>
              <textarea
                rows={2}
                value={reportForm.medicalTeamNotes}
                onChange={(e) => setReportForm({ ...reportForm, medicalTeamNotes: e.target.value })}
                placeholder="حصص النطق، الترويض الطبي، النفسي حركي، الدعم النفسي..."
                className="w-full px-3 py-2 text-xs border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F766E] mb-1">خانة المستفيدين وتطورهم</label>
              <textarea
                rows={2}
                value={reportForm.beneficiariesNotes}
                onChange={(e) => setReportForm({ ...reportForm, beneficiariesNotes: e.target.value })}
                placeholder="تحسن التواصل، الاستقلالية، الاندماج..."
                className="w-full px-3 py-2 text-xs border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">خانة أولياء الأمور والشراكة الأسرية</label>
              <textarea
                rows={2}
                value={reportForm.guardiansNotes}
                onChange={(e) => setReportForm({ ...reportForm, guardiansNotes: e.target.value })}
                placeholder="تواصل الأسر، حضور الاجتماعات، التفاعل في البيت..."
                className="w-full px-3 py-2 text-xs border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">رسالة إنسانية بارزة في التقرير</label>
              <input
                type="text"
                value={reportForm.humanitarianQuote}
                onChange={(e) => setReportForm({ ...reportForm, humanitarianQuote: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-[#DCE3EC] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">خلاصة وتوصيات</label>
            <textarea
              rows={2}
              value={reportForm.conclusions}
              onChange={(e) => setReportForm({ ...reportForm, conclusions: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setReportModalOpen(false)} className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer">
              إلغاء
            </button>
            <button type="submit" className="px-5 py-2 text-sm text-white bg-[#0F766E] hover:bg-[#0B5D56] rounded-lg cursor-pointer">
              حفظ التقرير
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
