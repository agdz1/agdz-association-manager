import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeftRight,
  Bold,
  BookOpen,
  Camera,
  Columns3,
  FileDown,
  Heading2,
  Heading3,
  Italic,
  LayoutGrid,
  List,
  ListOrdered,
  Minus,
  Pencil,
  Plus,
  Printer,
  Quote,
  Redo2,
  RefreshCw,
  Rows3,
  Save,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Underline,
  Undo2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AssociationSettings,
  AttendanceRecord,
  Beneficiary,
  LiteraryEducatorBox,
  LiteraryReport,
  MedicalStaff,
} from '../types';
import { OfficialHeader, OfficialSignatures } from '../components/OfficialHeader';
import { EditableSheet } from '../components/EditableSheet';
import { Modal } from '../components/Modal';
import { computePercentage, formatDateAr } from '../utils/tafqeet';
import { exportLiteraryReportDocx } from '../utils/docxExport';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';
import {
  SMART_CATEGORIES,
  SMART_LIBRARY_BLOCKS,
  SMART_TOKENS,
  buildCompleteSmartReportHtml,
  compileBoxesToRichHtml,
  hydrateElementWithSafeHtml,
  resolveSmartTokens,
  sanitizeRichHtml,
  syncEducatorBoxesWithStaff,
  type SmartLibraryItem,
} from '../utils/smartReportLibrary';

interface LiteraryReportSectionProps {
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
  staff: MedicalStaff[];
  attendanceRecords: AttendanceRecord[];
  reports: LiteraryReport[];
  onSaveReport: (data: Omit<LiteraryReport, 'id' | 'createdAt'>, id?: number) => Promise<number>;
  onDeleteReport: (id: number) => Promise<void>;
}

const CYCLE_OPTIONS = ['شهري', 'فصلي', 'نصف سنوي', 'سنوي', 'الجمع العام'] as const;

export const LiteraryReportSection: React.FC<LiteraryReportSectionProps> = ({
  settings,
  beneficiaries,
  staff,
  attendanceRecords,
  reports,
  onSaveReport,
  onDeleteReport,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const year = todayIso.slice(0, 4);

  const liveStats = useMemo(() => {
    const totalBen = beneficiaries.length;
    const females = beneficiaries.filter((b) => b.gender === 'أنثى').length;
    const totalStaff = staff.length;
    const marked = attendanceRecords.length;
    const present = attendanceRecords.filter((r) => r.status === 'present' || r.status === 'late').length;
    const rate = marked > 0 ? computePercentage(present, marked) : '—';
    return { totalBen, females, totalStaff, rate };
  }, [beneficiaries, staff, attendanceRecords]);

  const smartCtx = useMemo(
    () => ({ settings, beneficiaries, staff, attendanceRecords }),
    [settings, beneficiaries, staff, attendanceRecords]
  );

  const [selectedId, setSelectedId] = useState<number>(reports[0]?.id ?? 0);
  const [editing, setEditing] = useState<boolean>(reports.length === 0);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LiteraryReport | null>(null);

  // Smart Library sidebar filter state
  const [libSearch, setLibSearch] = useState('');
  const [libCategory, setLibCategory] = useState<'ALL' | SmartLibraryItem['category']>('ALL');

  const activeReport = reports.find((r) => r.id === selectedId) ?? reports[0] ?? null;

  const makeBlankDraft = (): Omit<LiteraryReport, 'id' | 'createdAt'> => ({
    reportNumber: `LA-${year}/${String(reports.length + 1).padStart(2, '0')}`,
    cycle: 'فصلي',
    periodLabel: `الفصل الحالي من الموسم الدراسي ${settings.schoolYear}`,
    schoolYear: settings.schoolYear,
    reportDate: todayIso,
    preparedPlace: settings.city,
    title: 'التقرير الأدبي الدوري — حصيلة الأنشطة التربوية والتأهيلية والاجتماعية',
    creationMode: 'boxes',
    introContext: `في إطار تنزيل البرنامج السنوي لـ ${settings.associationNameAr}، وتفعيلاً لبرامج الرعاية والتأهيل داخل ${settings.centerNameAr}، يعرض هذا التقرير الأدبي الدوري حصيلة المنجزات التربوية والشبه طبية والإدارية خلال الفترة المحددة.`,
    objectives:
      '• ضمان استمرارية وجودة خدمات التربية الخاصة والتأهيل الشبه طبي.\n• تعزيز المواكبة النفسية والاجتماعية للأطفال وأولياء أمورهم.\n• تحسين نسب المواظبة وتتبع الأطر والمستفيدين بدقة وانتظام.',
    educationalActivities:
      '• تنفيذ المشاريع التربوية الفردية والجذاذات الأسبوعية وتقييم مهارات الأطفال.\n• مواكبة المستفيدين في أنشطة التواصل والاستقلالية الذاتية والإدماج المدرسي.',
    medicalRehabActivities:
      '• تأمين حصص تصحيح النطق، الترويض الطبي، الترويض النفسي حركي، العلاج الوظيفي، والدعم النفسي.',
    parallelSocialActivities:
      '• تنظيم أنشطة فنية وترفيهية دامجة، تأمين النقل المدرسي، وتقوية جسور التواصل مع الأسر.',
    partnershipsGovernance:
      '• عقد اجتماعات الفريق المتعدد التخصصات وتحيين السجلات الإدارية والمالية والموارد البشرية.',
    constraintsChallenges:
      '• حاجيات التجهيزات التأهيلية، وتكاليف النقل المدرسي، والتكوين المستمر للأطر.',
    recommendationsProspects:
      '• توسيع الشراكات المحلية، تعزيز الإرشاد الأسري، ومواصلة تثمين مجهودات الفريق.',
    directorNotes: `تم السهر على التنسيق العام وتتبع المواظبة اليومية للأطر والمستفيدين وضمان جودة الاستقبال والتأطير داخل ${settings.centerNameAr}.`,
    educatorBoxes: syncEducatorBoxesWithStaff([], staff),
    richBodyHtml: '',
    photos: [],
    statsBeneficiaries: liveStats.totalBen,
    statsFemales: liveStats.females,
    statsStaff: liveStats.totalStaff,
    statsAttendanceRate: liveStats.rate,
    secretaryName: 'الكاتب(ة) العام(ة) للجمعية',
  });

  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [form, setForm] = useState<Omit<LiteraryReport, 'id' | 'createdAt'>>(makeBlankDraft());

  // WYSIWYG Editor refs
  const richEditorRef = useRef<HTMLDivElement | null>(null);
  const activeCellRef = useRef<HTMLTableCellElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const previewRichRef = useRef<HTMLDivElement | null>(null);

  // Hydrate WYSIWYG editor safely whenever editing switches into smart_editor mode
  useEffect(() => {
    if (!editing || form.creationMode !== 'smart_editor') return;
    const el = richEditorRef.current;
    if (!el) return;
    const initialHtml =
      form.richBodyHtml.trim() || compileBoxesToRichHtml(form, smartCtx);
    hydrateElementWithSafeHtml(el, initialHtml);
    if (!form.richBodyHtml.trim()) {
      setForm((prev) => ({ ...prev, richBodyHtml: sanitizeRichHtml(initialHtml) }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, form.creationMode, editingId]);

  // Hydrate safe read-only rich HTML on preview sheet when activeReport uses smart_editor
  useEffect(() => {
    if (editing || !activeReport) return;
    if (activeReport.creationMode !== 'smart_editor' || !activeReport.richBodyHtml.trim()) return;
    if (previewRichRef.current) {
      hydrateElementWithSafeHtml(previewRichRef.current, activeReport.richBodyHtml);
    }
  }, [editing, activeReport]);

  const openNew = () => {
    setEditingId(undefined);
    setForm(makeBlankDraft());
    setEditing(true);
  };

  const openEdit = (r: LiteraryReport, targetMode?: LiteraryReport['creationMode']) => {
    setEditingId(r.id);
    const syncedBoxes = syncEducatorBoxesWithStaff(r.educatorBoxes || [], staff);
    setForm({
      reportNumber: r.reportNumber,
      cycle: r.cycle,
      periodLabel: r.periodLabel,
      schoolYear: r.schoolYear,
      reportDate: r.reportDate,
      preparedPlace: r.preparedPlace,
      title: r.title,
      creationMode: targetMode ?? (r.creationMode || 'boxes'),
      introContext: r.introContext,
      objectives: r.objectives,
      educationalActivities: r.educationalActivities,
      medicalRehabActivities: r.medicalRehabActivities,
      parallelSocialActivities: r.parallelSocialActivities,
      partnershipsGovernance: r.partnershipsGovernance,
      constraintsChallenges: r.constraintsChallenges,
      recommendationsProspects: r.recommendationsProspects,
      directorNotes:
        r.directorNotes ||
        `تم السهر على التنسيق العام وتتبع المواظبة اليومية للأطر والمستفيدين داخل ${settings.centerNameAr}.`,
      educatorBoxes: syncedBoxes,
      richBodyHtml: r.richBodyHtml || '',
      photos: r.photos || [],
      statsBeneficiaries: r.statsBeneficiaries,
      statsFemales: r.statsFemales,
      statsStaff: r.statsStaff,
      statsAttendanceRate: r.statsAttendanceRate,
      secretaryName: r.secretaryName,
    });
    setEditing(true);
  };

  const syncLiveStats = () => {
    setForm((prev) => ({
      ...prev,
      educatorBoxes: syncEducatorBoxesWithStaff(prev.educatorBoxes, staff),
      statsBeneficiaries: liveStats.totalBen,
      statsFemales: liveStats.females,
      statsStaff: liveStats.totalStaff,
      statsAttendanceRate: liveStats.rate,
    }));
  };

  const syncEditorDomToForm = (): string => {
    const el = richEditorRef.current;
    if (!el) return form.richBodyHtml;
    const cleaned = sanitizeRichHtml(el.innerHTML);
    setForm((prev) => ({ ...prev, richBodyHtml: cleaned }));
    return cleaned;
  };

  const switchToSmartEditorFromBoxes = () => {
    const compiled = compileBoxesToRichHtml(form, smartCtx);
    const cleaned = sanitizeRichHtml(compiled);
    setForm((prev) => ({
      ...prev,
      creationMode: 'smart_editor',
      richBodyHtml: cleaned,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.periodLabel.trim()) return;
    setSaving(true);
    try {
      const latestHtml =
        form.creationMode === 'smart_editor' ? syncEditorDomToForm() : form.richBodyHtml;
      const savedId = await onSaveReport({ ...form, richBodyHtml: latestHtml }, editingId);
      setSelectedId(savedId);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  // Selection & Table tracking in Rich Editor
  const captureSelection = () => {
    const ed = richEditorRef.current;
    if (!ed) return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && ed.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
      const anchor = sel.anchorNode;
      const el = anchor?.nodeType === Node.ELEMENT_NODE ? (anchor as Element) : anchor?.parentElement;
      const td = el?.closest('td, th') as HTMLTableCellElement | null;
      activeCellRef.current = td && ed.contains(td) ? td : null;
    }
  };

  const execEditorCmd = (cmd: string, value?: string) => {
    const ed = richEditorRef.current;
    if (!ed) return;
    ed.focus();
    if (savedRangeRef.current) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      }
    }
    document.execCommand(cmd, false, value);
    captureSelection();
    syncEditorDomToForm();
  };

  const insertHtmlAtCursor = (rawHtml: string) => {
    const ed = richEditorRef.current;
    if (!ed) return;
    const resolved = resolveSmartTokens(rawHtml, smartCtx);
    const cleaned = sanitizeRichHtml(resolved);
    const parser = new DOMParser();
    const doc = parser.parseFromString(cleaned, 'text/html');
    const frag = document.createDocumentFragment();
    for (const n of Array.from(doc.body.childNodes)) {
      frag.appendChild(document.importNode(n, true));
    }

    ed.focus();
    const sel = window.getSelection();
    let range: Range | null = null;
    if (savedRangeRef.current && ed.contains(savedRangeRef.current.startContainer)) {
      range = savedRangeRef.current;
    } else if (sel && sel.rangeCount > 0 && ed.contains(sel.anchorNode)) {
      range = sel.getRangeAt(0);
    }

    if (range) {
      range.deleteContents();
      const marker = document.createTextNode('');
      frag.appendChild(marker);
      range.insertNode(frag);
      range.setStartAfter(marker);
      range.collapse(true);
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } else {
      ed.appendChild(frag);
    }
    captureSelection();
    syncEditorDomToForm();
  };

  const handleGenerateFullReport = () => {
    const ed = richEditorRef.current;
    const full = buildCompleteSmartReportHtml(smartCtx);
    const cleaned = sanitizeRichHtml(full);
    if (ed) {
      hydrateElementWithSafeHtml(ed, cleaned);
    }
    setForm((prev) => ({ ...prev, richBodyHtml: cleaned }));
  };

  // Rich Editor Table Helpers
  const getTargetTableCell = (): HTMLTableCellElement | null => {
    const ed = richEditorRef.current;
    if (!ed) return null;
    if (activeCellRef.current && ed.contains(activeCellRef.current)) return activeCellRef.current;
    return ed.querySelector('table td, table th') as HTMLTableCellElement | null;
  };

  const insertRichTable = () => {
    insertHtmlAtCursor(
      `<table><thead><tr style="background-color:#102A43;color:#FFFFFF;"><th style="text-align:right;padding:7px;">المحور / النشاط</th><th style="padding:7px;">الفئة المستهدفة</th><th style="padding:7px;">النتائج والملاحظات</th></tr></thead><tbody><tr><td style="padding:6px;">نشاط تربوي</td><td style="padding:6px;">الأطفال المستفيدون</td><td style="padding:6px;">تحسن ملحوظ</td></tr><tr><td style="padding:6px;">تأطير المربيات</td><td style="padding:6px;">القسم التربوي</td><td style="padding:6px;">مواظبة منتظمة</td></tr></tbody></table><p></p>`
    );
  };

  const addRichRow = (pos: 'above' | 'below') => {
    const cell = getTargetTableCell();
    if (!cell) return;
    const row = cell.closest('tr');
    if (!row || !row.parentElement) return;
    const colCount = Math.max(1, row.cells.length);
    const tr = document.createElement('tr');
    for (let i = 0; i < colCount; i++) {
      const td = document.createElement('td');
      td.style.padding = '6px';
      td.textContent = '—';
      tr.appendChild(td);
    }
    row.parentElement.insertBefore(tr, pos === 'above' ? row : row.nextSibling);
    syncEditorDomToForm();
  };

  const removeRichRow = () => {
    const cell = getTargetTableCell();
    const row = cell?.closest('tr');
    const table = row?.closest('table');
    if (!row || !table || table.querySelectorAll('tr').length <= 1) return;
    row.remove();
    activeCellRef.current = null;
    syncEditorDomToForm();
  };

  const addRichColumn = () => {
    const cell = getTargetTableCell();
    const table = cell?.closest('table');
    if (!table) return;
    for (const r of Array.from(table.querySelectorAll('tr'))) {
      const isHead = r.parentElement?.tagName === 'THEAD' || Boolean(r.querySelector('th'));
      const newCell = document.createElement(isHead ? 'th' : 'td');
      newCell.style.padding = '6px';
      newCell.textContent = isHead ? 'عمود جديد' : '—';
      r.appendChild(newCell);
    }
    syncEditorDomToForm();
  };

  const removeRichColumn = () => {
    const cell = getTargetTableCell();
    const row = cell?.closest('tr');
    const table = row?.closest('table');
    if (!cell || !row || !table || row.cells.length <= 1) return;
    const idx = cell.cellIndex;
    for (const r of Array.from(table.querySelectorAll('tr'))) {
      if (r.cells[idx]) r.deleteCell(idx);
    }
    syncEditorDomToForm();
  };

  const filteredLibrary = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return SMART_LIBRARY_BLOCKS.filter((item) => {
      if (libCategory !== 'ALL' && item.category !== libCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [libSearch, libCategory]);

  const updateEducatorBox = (staffId: number, content: string) => {
    setForm((prev) => ({
      ...prev,
      educatorBoxes: prev.educatorBoxes.map((b) => (b.staffId === staffId ? { ...b, content } : b)),
    }));
  };

  const renderMultiline = (text: string) => {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return <p className="text-slate-400 italic">—</p>;
    return (
      <div className="space-y-1.5">
        {lines.map((line, i) => (
          <p key={i} className="leading-8 text-justify">
            {line}
          </p>
        ))}
      </div>
    );
  };

  const activeEducatorBoxes = useMemo(() => {
    if (!activeReport) return [];
    return syncEducatorBoxesWithStaff(activeReport.educatorBoxes || [], staff);
  }, [activeReport, staff]);

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="no-print bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {reports.length > 0 && (
            <select
              value={activeReport?.id ?? ''}
              onChange={(e) => {
                setSelectedId(Number(e.target.value));
                setEditing(false);
              }}
              className="px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white text-[#102A43] min-w-[260px]"
            >
              {reports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.reportNumber} — ({r.cycle}) {r.periodLabel}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>تقرير أدبي جديد</span>
          </button>
          {activeReport && !editing && (
            <>
              <button
                type="button"
                onClick={() => openEdit(activeReport, 'boxes')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg cursor-pointer"
              >
                <Pencil className="w-4 h-4 text-[#0F766E]" />
                <span>تعديل بالخانات</span>
              </button>
              <button
                type="button"
                onClick={() => openEdit(activeReport, 'smart_editor')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#E6F4F1] border border-[#0F766E]/30 hover:bg-[#d3ece7] text-[#0F766E] text-sm font-medium rounded-lg cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>المكتبة الذكية والمحرر المتقدم</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(activeReport)}
                className="inline-flex items-center gap-1 px-3 py-2 text-rose-700 bg-rose-50 hover:bg-rose-100 text-sm font-medium rounded-lg cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>حذف</span>
              </button>
            </>
          )}
        </div>

        {activeReport && !editing && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={async () => {
                setExportError(null);
                setExporting(true);
                try {
                  await exportLiteraryReportDocx(settings, {
                    ...activeReport,
                    educatorBoxes: activeEducatorBoxes,
                  });
                } catch (err) {
                  setExportError(err instanceof Error ? err.message : 'تعذر تصدير التقرير الأدبي بصيغة Word.');
                } finally {
                  setExporting(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-[#0F766E]" />
              <span>{exporting ? 'جاري التصدير...' : 'Word'}</span>
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={async () => {
                setExportError(null);
                setExportingPdf(true);
                try {
                  await exportActivePrintContainerPdf(`تقرير_أدبي_${activeReport.reportNumber}`, {
                    landscape: false,
                    title: activeReport.title,
                  });
                } catch (err) {
                  setExportError(err instanceof Error ? err.message : 'تعذر تصدير التقرير الأدبي بصيغة PDF.');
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
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة</span>
            </button>
          </div>
        )}
      </div>

      {exportError && (
        <div className="no-print p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
          {exportError}
        </div>
      )}

      {/* Two-Stage Editor: Stage 1 (Boxes) -> Stage 2 (Smart Library + Advanced Rich Text Editor) */}
      {editing && (
        <form
          onSubmit={handleSave}
          className="no-print bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[#EEF2F6]">
            <div>
              <h3 className="font-display font-bold text-base text-[#102A43]">
                {editingId ? 'تعديل التقرير الأدبي الدوري' : 'إعداد تقرير أدبي دوري جديد'}
              </h3>
              <p className="text-xs text-[#52606D] mt-0.5">
                المرحلة 1: بناء التقرير عبر الخانات (بما فيها فضاء المدير والمربيات) · المرحلة 2: صياغة وتحرير متقدم بالمكتبة الذكية المدمجة
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    if (form.creationMode === 'smart_editor') {
                      syncEditorDomToForm();
                    }
                    setForm((prev) => ({ ...prev, creationMode: 'boxes' }));
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    form.creationMode === 'boxes'
                      ? 'bg-white text-[#102A43] shadow-sm'
                      : 'text-[#52606D]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>1. صناعة التقرير بالخانات</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (form.creationMode === 'boxes') {
                      switchToSmartEditorFromBoxes();
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    form.creationMode === 'smart_editor'
                      ? 'bg-[#0F766E] text-white shadow-sm'
                      : 'text-[#52606D]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>2. المكتبة الذكية والمحرر المتقدم</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="p-1.5 text-[#52606D] hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="إغلاق التعديل"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Report Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">رقم المرجع</label>
              <input
                type="text"
                dir="ltr"
                value={form.reportNumber}
                onChange={(e) => setForm({ ...form, reportNumber: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">الدورية</label>
              <select
                value={form.cycle}
                onChange={(e) => setForm({ ...form, cycle: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
              >
                {CYCLE_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">الفترة المشمولة *</label>
              <input
                type="text"
                required
                value={form.periodLabel}
                onChange={(e) => setForm({ ...form, periodLabel: e.target.value })}
                placeholder="مثال: الأسدوس الأول 2025/2026"
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">تاريخ الإعداد</label>
              <input
                type="date"
                value={form.reportDate}
                onChange={(e) => setForm({ ...form, reportDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">عنوان التقرير *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">مكان التحرير</label>
              <input
                type="text"
                value={form.preparedPlace}
                onChange={(e) => setForm({ ...form, preparedPlace: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">اسم/صفة الكاتب(ة) العام(ة)</label>
              <input
                type="text"
                value={form.secretaryName}
                onChange={(e) => setForm({ ...form, secretaryName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
          </div>

          {/* Stats Strip with Live Sync */}
          <div className="bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl p-3.5 flex flex-wrap items-end gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 min-w-[260px]">
              <div>
                <label className="block text-[11px] text-[#52606D] mb-1">عدد المستفيدين</label>
                <input
                  type="number"
                  min={0}
                  value={form.statsBeneficiaries}
                  onChange={(e) => setForm({ ...form, statsBeneficiaries: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 text-sm border border-[#DCE3EC] rounded bg-white font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#52606D] mb-1">عدد الإناث</label>
                <input
                  type="number"
                  min={0}
                  value={form.statsFemales}
                  onChange={(e) => setForm({ ...form, statsFemales: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 text-sm border border-[#DCE3EC] rounded bg-white font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#52606D] mb-1">عدد الأطر والعاملات</label>
                <input
                  type="number"
                  min={0}
                  value={form.statsStaff}
                  onChange={(e) => setForm({ ...form, statsStaff: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 text-sm border border-[#DCE3EC] rounded bg-white font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#52606D] mb-1">نسبة المواظبة (%)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.statsAttendanceRate}
                  onChange={(e) => setForm({ ...form, statsAttendanceRate: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-sm border border-[#DCE3EC] rounded bg-white font-mono-num text-left"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={syncLiveStats}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#E6F4F1] text-[#0F766E] hover:bg-[#D1EDE7] text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تحديث الأرقام والمربيات</span>
            </button>
          </div>

          {/* STAGE 1: BOXES BUILDER */}
          {form.creationMode === 'boxes' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {([
                  { key: 'introContext', label: 'أولاً: السياق العام ومقدمة التقرير', rows: 3 },
                  { key: 'objectives', label: 'ثانياً: الأهداف المسطرة خلال الفترة', rows: 3 },
                  { key: 'educationalActivities', label: 'ثالثاً: الأنشطة التربوية والتأهيلية المنجزة', rows: 3 },
                  { key: 'medicalRehabActivities', label: 'رابعاً: الخدمات الطبية وشبه الطبية والدعم النفسي', rows: 3 },
                  { key: 'parallelSocialActivities', label: 'خامساً: الأنشطة الموازية والاجتماعية والمواكبة الأسرية', rows: 3 },
                  { key: 'partnershipsGovernance', label: 'سادساً: الحكامة والتدبير الإداري والشراكات', rows: 3 },
                  { key: 'constraintsChallenges', label: 'سابعاً: الإكراهات والتحديات المرصودة', rows: 3 },
                  { key: 'recommendationsProspects', label: 'ثامناً: التوصيات والآفاق المستقبلية', rows: 3 },
                ] as const).map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-semibold text-[#102A43] mb-1">
                      {field.label}
                    </label>
                    <textarea
                      rows={field.rows}
                      value={form[field.key]}
                      onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg leading-6 focus:outline-none focus:border-[#0F766E]"
                    />
                  </div>
                ))}
              </div>

              {/* Dedicated Director & Educators Boxes */}
              <div className="pt-3 border-t border-[#DCE3EC] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-display font-bold text-sm text-[#102A43]">
                      خانات المربيات ومدير المركز ({form.educatorBoxes.length + 1} خانات)
                    </h4>
                    <p className="text-xs text-[#52606D]">
                      خانة مستقلة لمدير المركز ({settings.directorName}) ولكل مربية لإدراج مساهمتها وتقريرها داخل التقرير الأدبي
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={switchToSmartEditorFromBoxes}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-xs font-medium rounded-lg cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#5EEAD4]" />
                    <span>تجميع الخانات وتحريرها في المكتبة الذكية المتقدمة</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="p-3.5 bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl space-y-1.5 md:col-span-2">
                    <label className="flex items-center gap-2 text-xs font-bold text-[#102A43]">
                      <UserCheck className="w-4 h-4 text-[#0F766E]" />
                      <span>خانة مدير المركز: {settings.directorName}</span>
                    </label>
                    <textarea
                      rows={2}
                      value={form.directorNotes}
                      onChange={(e) => setForm({ ...form, directorNotes: e.target.value })}
                      placeholder="كلمة المدير وحصيلة التنسيق الإداري والتتبع اليومي..."
                      className="w-full px-3 py-2 text-sm bg-white border border-[#DCE3EC] rounded-lg leading-6 focus:outline-none focus:border-[#0F766E]"
                    />
                  </div>

                  {form.educatorBoxes.map((box) => (
                    <div key={box.staffId} className="p-3.5 bg-[#E6F4F1]/40 border border-[#0F766E]/25 rounded-xl space-y-1.5">
                      <label className="flex items-center justify-between gap-2 text-xs font-bold text-[#0F766E]">
                        <span>خانة المربية: {box.educatorName}</span>
                        <span className="font-normal text-[#52606D]">{box.specialty}</span>
                      </label>
                      <textarea
                        rows={3}
                        value={box.content}
                        onChange={(e) => updateEducatorBox(box.staffId, e.target.value)}
                        placeholder={`تقرير المربية ${box.educatorName} حول الأنشطة والمشاريع الفردية...`}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#DCE3EC] rounded-lg leading-6 focus:outline-none focus:border-[#0F766E]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STAGE 2: SMART LIBRARY + ADVANCED RICH TEXT & TABLE EDITOR */}
          {form.creationMode === 'smart_editor' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-[#DCE3EC]">
              {/* Right Sidebar: Built-in Offline Smart Library */}
              <div className="lg:col-span-4 bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl p-3.5 space-y-3 flex flex-col max-h-[720px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#0F766E]" />
                    <h4 className="font-display font-bold text-sm text-[#102A43]">المكتبة الذكية المدمجة</h4>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateFullReport}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-[11px] font-medium rounded-md cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>توليد مسودة شاملة</span>
                  </button>
                </div>

                {/* Clickable Dynamic Tokens */}
                <div className="bg-white border border-[#DCE3EC] rounded-lg p-2.5 space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#52606D]">
                    إدراج معطيات حية من قاعدة البيانات:
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {SMART_TOKENS.map((tok) => (
                      <button
                        key={tok.token}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => insertHtmlAtCursor(`<strong>${tok.token}</strong> `)}
                        className="px-2 py-0.5 text-[11px] bg-[#E6F4F1] hover:bg-[#d3ece7] text-[#0F766E] rounded cursor-pointer"
                        title={tok.resolve(smartCtx)}
                      >
                        + {tok.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Search & Category Filter */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={libSearch}
                      onChange={(e) => setLibSearch(e.target.value)}
                      placeholder="ابحث في المكتبة الذكية (مربيات، جداول...)"
                      className="w-full pr-8 pl-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
                    />
                  </div>
                  <select
                    value={libCategory}
                    onChange={(e) => setLibCategory(e.target.value as 'ALL' | SmartLibraryItem['category'])}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
                  >
                    <option value="ALL">جميع تصنيفات المكتبة ({SMART_LIBRARY_BLOCKS.length})</option>
                    {SMART_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Library Cards */}
                <div className="flex-1 overflow-y-auto space-y-2 pl-1">
                  {filteredLibrary.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white border border-[#DCE3EC] rounded-lg p-2.5 space-y-1.5 hover:border-[#0F766E]/60 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10.5px] text-[#0F766E] font-medium">{item.category}</p>
                          <p className="font-display font-bold text-xs text-[#102A43]">{item.title}</p>
                        </div>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => insertHtmlAtCursor(item.buildHtml(smartCtx))}
                          className="px-2 py-1 text-[11px] font-medium bg-[#102A43] hover:bg-[#1A3A5C] text-white rounded shrink-0 cursor-pointer"
                        >
                          + إدراج
                        </button>
                      </div>
                      <p className="text-[11px] text-[#52606D] leading-4">{item.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Left Main Panel: Advanced Text & Table Editor */}
              <div className="lg:col-span-8 flex flex-col border border-[#DCE3EC] rounded-xl overflow-hidden bg-white">
                {/* Formatting + Table Toolbar */}
                <div className="bg-[#F8FAFC] border-b border-[#DCE3EC] p-2 flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center gap-0.5 pl-2 border-l border-[#DCE3EC]">
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('undo')} title="تراجع" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><Undo2 className="w-3.5 h-3.5" /></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('redo')} title="إعادة" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><Redo2 className="w-3.5 h-3.5" /></button>
                  </div>

                  <div className="flex items-center gap-0.5 pl-2 border-l border-[#DCE3EC]">
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('formatBlock', '<h2>')} title="عنوان رئيسي" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><Heading2 className="w-3.5 h-3.5" /></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('formatBlock', '<h3>')} title="عنوان فرعي" className="p-1.5 rounded hover:bg-white text-[#0F766E] cursor-pointer"><Heading3 className="w-3.5 h-3.5" /></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('formatBlock', '<p>')} title="فقرة عادية" className="px-2 py-1 text-[11px] font-medium rounded hover:bg-white text-[#102A43] cursor-pointer">فقرة</button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('formatBlock', '<blockquote>')} title="اقتباس" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><Quote className="w-3.5 h-3.5" /></button>
                  </div>

                  <div className="flex items-center gap-0.5 pl-2 border-l border-[#DCE3EC]">
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('bold')} title="عريض" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><Bold className="w-3.5 h-3.5" /></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('italic')} title="مائل" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><Italic className="w-3.5 h-3.5" /></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('underline')} title="تسطير" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><Underline className="w-3.5 h-3.5" /></button>
                    <select
                      onChange={(e) => {
                        if (e.target.value) execEditorCmd('foreColor', e.target.value);
                      }}
                      defaultValue=""
                      className="px-1.5 py-1 text-[11px] border border-[#DCE3EC] rounded bg-white text-[#102A43]"
                      title="لون النص"
                    >
                      <option value="" disabled>لون النص</option>
                      <option value="#111827">أسود رسمي</option>
                      <option value="#102A43">أزرق داكن</option>
                      <option value="#0F766E">أخضر زمردي</option>
                      <option value="#991B1B">أحمر داكن</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-0.5 pl-2 border-l border-[#DCE3EC]">
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('justifyRight')} title="يمين" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><AlignRight className="w-3.5 h-3.5" /></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('justifyCenter')} title="توسيط" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><AlignCenter className="w-3.5 h-3.5" /></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('justifyLeft')} title="يسار" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><AlignLeft className="w-3.5 h-3.5" /></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('justifyFull')} title="ضبط" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><AlignJustify className="w-3.5 h-3.5" /></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('insertUnorderedList')} title="قائمة نقطية" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><List className="w-3.5 h-3.5" /></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execEditorCmd('insertOrderedList')} title="قائمة مرقمة" className="p-1.5 rounded hover:bg-white text-[#102A43] cursor-pointer"><ListOrdered className="w-3.5 h-3.5" /></button>
                  </div>

                  {/* Table tools */}
                  <div className="flex flex-wrap items-center gap-1 text-[11px]">
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={insertRichTable} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#E6F4F1] text-[#0F766E] font-medium cursor-pointer"><Table2 className="w-3.5 h-3.5" /><span>+ جدول</span></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => addRichRow('below')} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-[#DCE3EC] text-[#102A43] cursor-pointer"><Rows3 className="w-3 h-3 text-[#0F766E]" /><span>+ صف</span></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={removeRichRow} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 border border-rose-200 text-rose-800 cursor-pointer"><Minus className="w-3 h-3" /><span>صف</span></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={addRichColumn} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-[#DCE3EC] text-[#102A43] cursor-pointer"><Columns3 className="w-3 h-3 text-[#0F766E]" /><span>+ عمود</span></button>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={removeRichColumn} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 border border-rose-200 text-rose-800 cursor-pointer"><Minus className="w-3 h-3" /><span>عمود</span></button>
                  </div>
                </div>

                {/* Rich Editable Paper Surface */}
                <div
                  ref={richEditorRef}
                  contentEditable
                  suppressContentEditableWarning
                  dir="rtl"
                  onInput={syncEditorDomToForm}
                  onKeyUp={captureSelection}
                  onMouseUp={captureSelection}
                  onFocus={captureSelection}
                  className="rich-report-surface flex-1 min-h-[520px] max-h-[640px] overflow-y-auto p-6 text-[14.5px] leading-8 font-official text-[#111827] focus:outline-none [&_h2]:font-display [&_h2]:font-bold [&_h2]:text-xl [&_h2]:text-[#102A43] [&_h2]:mt-5 [&_h2]:mb-2 [&_h3]:font-display [&_h3]:font-bold [&_h3]:text-base [&_h3]:text-[#0F766E] [&_h3]:border-b [&_h3]:border-[#DCE3EC] [&_h3]:pb-1 [&_h3]:mt-4 [&_h3]:mb-2 [&_ul]:list-disc [&_ul]:pr-6 [&_ol]:list-decimal [&_ol]:pr-6 [&_blockquote]:bg-[#E6F4F1]/60 [&_blockquote]:border [&_blockquote]:border-[#0F766E]/30 [&_blockquote]:rounded-lg [&_blockquote]:px-4 [&_blockquote]:py-2.5 [&_blockquote]:my-3 [&_blockquote]:italic [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_th]:border [&_th]:border-slate-700 [&_td]:border [&_td]:border-slate-700"
                />
              </div>
            </div>
          )}

          {/* Multi-Photo Upload Section */}
          <div className="bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#102A43] flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-[#0F766E]" />
                  <span>صور التقرير الأدبي ({(form.photos || []).length} صور مرفقة)</span>
                </h3>
                <p className="text-xs text-[#52606D]">يمكنك إدراج أي عدد مطلوب من الصور مع وصف مختصر لكل صورة لتظهر في النسخة المطبوعة وملف PDF.</p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-medium cursor-pointer">
                <Plus className="w-4 h-4" />
                <span>إدراج صور (متعدد)</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    if (files.length === 0) return;
                    files.forEach((file) => {
                      const reader = new FileReader();
                      reader.onload = () => {
                        const dataUrl = String(reader.result || '');
                        if (!dataUrl) return;
                        setForm((prev) => ({
                          ...prev,
                          photos: [
                            ...(prev.photos || []),
                            { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, dataUrl, caption: file.name.replace(/\.[^.]+$/, '') },
                          ],
                        }));
                      };
                      reader.readAsDataURL(file);
                    });
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {(form.photos || []).length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(form.photos || []).map((ph, idx) => (
                  <div key={ph.id} className="bg-white border border-[#DCE3EC] rounded-lg p-2.5 space-y-2">
                    <div className="relative">
                      <img src={ph.dataUrl} alt={ph.caption || `صورة ${idx + 1}`} className="w-full h-36 object-cover rounded border border-slate-200" />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            photos: (prev.photos || []).filter((x) => x.id !== ph.id),
                          }))
                        }
                        className="absolute top-1.5 left-1.5 p-1 rounded-full bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                        title="حذف الصورة"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder={`تعليق الصورة ${idx + 1}...`}
                      value={ph.caption}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          photos: (prev.photos || []).map((x) => (x.id === ph.id ? { ...x, caption: e.target.value } : x)),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-[#DCE3EC] rounded-md"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#DCE3EC]">
            <p className="text-xs text-[#52606D]">
              {form.creationMode === 'boxes'
                ? 'يمكنك حفظ الخانات مباشرة أو تحويلها للمحرر المتقدم لإضافة الجداول وعبارات المكتبة الذكية.'
                : 'يتم حفظ الصياغة المحررة مع التقرير وتصديرها كما هي للطباعة وملفات Word.'}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-4 py-2 text-sm border border-[#DCE3EC] text-[#52606D] rounded-lg cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'جاري الحفظ...' : editingId ? 'حفظ التعديلات' : 'اعتماد وحفظ التقرير'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Printable A4 Sheet Preview */}
      {activeReport && !editing && (
        <div className="overflow-x-auto pb-4 print-only-container">
          <EditableSheet
            exportFilename={`تقرير_أدبي_${activeReport.reportNumber}`}
            exportTitle={activeReport.title}
            label="التقرير الأدبي الدوري — قابل للتعديل المباشر (بما في ذلك الجداول) قبل الطباعة أو التصدير"
          >
            <OfficialHeader settings={settings} />

            <div className="flex items-center justify-between text-xs text-[#475569] mt-2 font-mono-num">
              <span>المرجع: {activeReport.reportNumber}</span>
              <span className="font-display font-semibold text-[#0F766E]">
                تقرير أدبي {activeReport.cycle}
              </span>
            </div>

            <div className="text-center my-6">
              <h2 className="font-display font-bold text-2xl text-[#102A43] leading-snug">
                {activeReport.title}
              </h2>
              <p className="text-sm font-display font-semibold text-[#0F766E] mt-2">
                {activeReport.periodLabel} · الموسم الدراسي {activeReport.schoolYear}
              </p>
            </div>

            {/* Official Numeric Summary */}
            <table className="text-[13px] text-center my-5">
              <thead>
                <tr className="bg-[#102A43] text-white font-display">
                  <th className="p-2.5">إجمالي المستفيدين</th>
                  <th className="p-2.5 bg-[#0F766E]">الإناث (النسبة)</th>
                  <th className="p-2.5">الأطر والعاملات والإدارة</th>
                  <th className="p-2.5 bg-[#0F766E]">معدل المواظبة</th>
                </tr>
              </thead>
              <tbody>
                <tr className="font-mono-num font-bold text-base">
                  <td className="p-2.5 text-[#102A43]">{activeReport.statsBeneficiaries}</td>
                  <td className="p-2.5 text-[#0F766E]">
                    {activeReport.statsFemales} ({computePercentage(activeReport.statsFemales, activeReport.statsBeneficiaries)}%)
                  </td>
                  <td className="p-2.5 text-[#102A43]">{activeReport.statsStaff}</td>
                  <td className="p-2.5 text-[#0F766E]">
                    {activeReport.statsAttendanceRate === '—' ? '—' : `${activeReport.statsAttendanceRate}%`}
                  </td>
                </tr>
              </tbody>
            </table>

            {activeReport.creationMode === 'smart_editor' && activeReport.richBodyHtml.trim() ? (
              <div
                ref={previewRichRef}
                className="space-y-3 text-[14.5px] leading-8 text-[#111827] mt-6 [&_h2]:font-display [&_h2]:font-bold [&_h2]:text-lg [&_h2]:text-[#102A43] [&_h2]:mt-5 [&_h3]:font-display [&_h3]:font-bold [&_h3]:text-[15px] [&_h3]:text-[#0F766E] [&_h3]:border-b [&_h3]:border-[#DCE3EC] [&_h3]:pb-1 [&_h3]:mt-4 [&_h3]:mb-2 [&_ul]:list-disc [&_ul]:pr-6 [&_ol]:list-decimal [&_ol]:pr-6 [&_blockquote]:bg-[#E6F4F1]/60 [&_blockquote]:border [&_blockquote]:border-[#0F766E]/30 [&_blockquote]:rounded [&_blockquote]:px-4 [&_blockquote]:py-2.5 [&_blockquote]:my-3 [&_blockquote]:italic [&_table]:text-[12.5px] [&_table]:my-4"
              />
            ) : (
              <div className="space-y-5 text-[14.5px] text-[#111827] mt-6">
                {([
                  { title: 'أولاً: السياق العام ومقدمة التقرير', text: activeReport.introContext },
                  { title: 'ثانياً: الأهداف المسطرة خلال الفترة', text: activeReport.objectives },
                  { title: 'ثالثاً: الأنشطة التربوية والتأهيلية المنجزة', text: activeReport.educationalActivities },
                  { title: 'رابعاً: الخدمات الطبية وشبه الطبية والدعم النفسي', text: activeReport.medicalRehabActivities },
                  { title: 'خامساً: الأنشطة الموازية والاجتماعية والمواكبة الأسرية', text: activeReport.parallelSocialActivities },
                  { title: 'سادساً: الحكامة والتدبير الإداري والشراكات', text: activeReport.partnershipsGovernance },
                  { title: 'سابعاً: الإكراهات والتحديات المرصودة', text: activeReport.constraintsChallenges },
                  { title: 'ثامناً: التوصيات والآفاق المستقبلية', text: activeReport.recommendationsProspects },
                ] as const)
                  .filter((sec) => sec.text.trim().length > 0)
                  .map((sec) => (
                    <section key={sec.title} className="avoid-break">
                      <h3 className="font-display font-bold text-[15px] text-[#0F766E] border-b border-[#DCE3EC] pb-1 mb-2">
                        {sec.title}
                      </h3>
                      {renderMultiline(sec.text)}
                    </section>
                  ))}

                {activeReport.directorNotes.trim() && (
                  <section className="avoid-break p-3.5 bg-[#F8FAFC] border border-slate-300 rounded">
                    <h3 className="font-display font-bold text-[14.5px] text-[#102A43] mb-1">
                      إفادة مدير المركز ({settings.directorName})
                    </h3>
                    {renderMultiline(activeReport.directorNotes)}
                  </section>
                )}

                {activeEducatorBoxes.some((b) => b.content.trim().length > 0) && (
                  <section className="avoid-break space-y-2.5">
                    <h3 className="font-display font-bold text-[15px] text-[#0F766E] border-b border-[#DCE3EC] pb-1">
                      فضاء المربيات — حصيلة العمل التربوي الميداني
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5">
                      {activeEducatorBoxes
                        .filter((b) => b.content.trim().length > 0)
                        .map((box) => (
                          <div key={box.staffId} className="p-3 border border-slate-300 rounded bg-white">
                            <p className="font-display font-bold text-[13.5px] text-[#102A43] mb-1">
                              {box.educatorName} — {box.specialty}
                            </p>
                            {renderMultiline(box.content)}
                          </div>
                        ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {activeReport.photos && activeReport.photos.length > 0 && (
              <section className="mt-6 avoid-break">
                <h3 className="font-display font-bold text-[15px] text-[#0F766E] border-b border-[#DCE3EC] pb-1 mb-3">
                  ملحق الصور التوثيقية للأنشطة ({activeReport.photos.length})
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {activeReport.photos.map((ph, idx) => (
                    <div key={ph.id} className="border border-slate-300 rounded p-2 bg-white avoid-break text-center">
                      <img
                        src={ph.dataUrl}
                        alt={ph.caption || `صورة ${idx + 1}`}
                        className="w-full h-44 object-cover rounded"
                      />
                      {ph.caption && (
                        <p className="text-[11.5px] text-[#334155] font-medium mt-1.5">{ph.caption}</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="mt-8 text-left text-[14.5px] font-display font-semibold text-[#102A43]">
              حرر بـ {activeReport.preparedPlace || settings.city} في:{' '}
              <span className="font-mono-num">{formatDateAr(activeReport.reportDate)}</span>
            </div>

            <OfficialSignatures
              items={[
                { title: activeReport.secretaryName || 'الكاتب(ة) العام(ة)' },
                { title: 'مدير المركز', subtitle: settings.directorName },
                { title: 'رئيسة الجمعية وخاتمها', subtitle: settings.presidentName },
              ]}
            />
          </EditableSheet>
        </div>
      )}

      {/* Empty State */}
      {!activeReport && !editing && (
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-10 text-center space-y-3">
          <p className="font-display font-bold text-[#102A43]">لا يوجد أي تقرير أدبي دوري محفوظ بعد</p>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F766E] text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء أول تقرير أدبي دوري</span>
          </button>
        </div>
      )}

      {/* Delete Confirmation */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="تأكيد حذف التقرير الأدبي"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-[#334155]">
          هل أنت متأكد من حذف التقرير الأدبي{' '}
          <strong className="text-[#102A43]">{deleteTarget?.reportNumber}</strong>؟
        </p>
        <div className="flex justify-end gap-2 mt-6">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!deleteTarget) return;
              await onDeleteReport(deleteTarget.id);
              setSelectedId(0);
              setDeleteTarget(null);
            }}
            className="px-4 py-2 text-sm bg-rose-700 text-white rounded-lg cursor-pointer"
          >
            حذف نهائياً
          </button>
        </div>
      </Modal>
    </div>
  );
};
