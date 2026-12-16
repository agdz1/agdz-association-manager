import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Camera,
  Columns3,
  FileDown,
  FileSpreadsheet,
  FileText,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Minus,
  Plus,
  Printer,
  Redo2,
  Rows3,
  Save,
  Table2,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react';
import type { AssociationSettings, WriterDocument } from '../types';
import { OfficialHeader, OfficialSignatures } from '../components/OfficialHeader';
import { EditableSheet } from '../components/EditableSheet';
import { formatDateAr } from '../utils/tafqeet';
import { exportDomElementDocx } from '../utils/docxExport';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';
import { exportWorkbookXlsx, extractStructuredBlocksFromDom } from '../utils/officeExport';
import { hydrateElementWithSafeHtml, sanitizeRichHtml } from '../utils/smartReportLibrary';

interface WriterStudioPageProps {
  settings: AssociationSettings;
  documents: WriterDocument[];
  onSaveDocument: (data: Omit<WriterDocument, 'id' | 'updatedAt'>, id?: number) => Promise<number>;
  onDeleteDocument: (id: number) => Promise<void>;
}

const DEFAULT_HTML = `<h2>موضوع الوثيقة: مراسلة / وثيقة إدارية</h2>
<p>سلام تام بوجود مولانا الإمام، وبعد؛</p>
<p>يشرفنا أن نرفع إلى علمكم...</p>`;

export const WriterStudioPage: React.FC<WriterStudioPageProps> = ({
  settings,
  documents,
  onSaveDocument,
  onDeleteDocument,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedId, setSelectedId] = useState<number>(documents[0]?.id ?? 0);
  const [title, setTitle] = useState<string>(documents[0]?.title || 'وثيقة إدارية جديدة');
  const [docNumber, setDocNumber] = useState<string>(documents[0]?.docNumber || `DOC-${todayIso.slice(0, 4)}/01`);
  const [docDate, setDocDate] = useState<string>(documents[0]?.docDate || todayIso);
  const [withHeader, setWithHeader] = useState<boolean>(documents[0]?.withHeader ?? true);
  const [bodyHtml, setBodyHtml] = useState<string>(documents[0]?.bodyHtml || DEFAULT_HTML);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const activeCellRef = useRef<HTMLTableCellElement | null>(null);

  useEffect(() => {
    if (editorRef.current) {
      hydrateElementWithSafeHtml(editorRef.current, bodyHtml || DEFAULT_HTML);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const loadDoc = (doc: WriterDocument) => {
    setSelectedId(doc.id);
    setTitle(doc.title);
    setDocNumber(doc.docNumber);
    setDocDate(doc.docDate);
    setWithHeader(doc.withHeader);
    setBodyHtml(doc.bodyHtml);
    if (editorRef.current) {
      hydrateElementWithSafeHtml(editorRef.current, doc.bodyHtml || DEFAULT_HTML);
    }
  };

  const createNewDoc = () => {
    setSelectedId(0);
    setTitle('وثيقة إدارية جديدة');
    setDocNumber(`DOC-${todayIso.slice(0, 4)}/${String(documents.length + 1).padStart(2, '0')}`);
    setDocDate(todayIso);
    setWithHeader(true);
    setBodyHtml(DEFAULT_HTML);
    if (editorRef.current) {
      hydrateElementWithSafeHtml(editorRef.current, DEFAULT_HTML);
    }
  };

  const syncDom = () => {
    if (!editorRef.current) return bodyHtml;
    const cleaned = sanitizeRichHtml(editorRef.current.innerHTML);
    setBodyHtml(cleaned);
    return cleaned;
  };

  const captureSelection = () => {
    const ed = editorRef.current;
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

  const execCmd = (cmd: string, value?: string) => {
    const ed = editorRef.current;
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
    syncDom();
  };

  const insertHtml = (html: string) => {
    const ed = editorRef.current;
    if (!ed) return;
    ed.focus();
    const sel = window.getSelection();
    if (savedRangeRef.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
    document.execCommand('insertHTML', false, html);
    captureSelection();
    syncDom();
  };

  const insertTable = () => {
    insertHtml(
      `<table><thead><tr><th>البيان</th><th>التفاصيل</th><th>الملاحظات</th></tr></thead><tbody><tr><td>—</td><td>—</td><td>—</td></tr><tr><td>—</td><td>—</td><td>—</td></tr></tbody></table><p><br/></p>`
    );
  };

  const addRow = () => {
    const cell = activeCellRef.current;
    const tr = cell?.closest('tr');
    const tbl = cell?.closest('table');
    if (!tr || !tbl) return;
    const newTr = document.createElement('tr');
    for (let i = 0; i < tr.cells.length; i++) {
      const td = document.createElement('td');
      td.textContent = '—';
      newTr.appendChild(td);
    }
    tr.parentNode?.insertBefore(newTr, tr.nextSibling);
    syncDom();
  };

  const removeRow = () => {
    const cell = activeCellRef.current;
    const tr = cell?.closest('tr');
    const tbl = cell?.closest('table');
    if (!tr || !tbl || tbl.rows.length <= 1) return;
    tr.remove();
    activeCellRef.current = null;
    syncDom();
  };

  const addCol = () => {
    const tbl = activeCellRef.current?.closest('table');
    if (!tbl) return;
    Array.from(tbl.rows).forEach((row, rIdx) => {
      const c = document.createElement(rIdx === 0 && row.parentElement?.tagName === 'THEAD' ? 'th' : 'td');
      c.textContent = rIdx === 0 ? 'عمود' : '—';
      row.appendChild(c);
    });
    syncDom();
  };

  const removeCol = () => {
    const cell = activeCellRef.current;
    const tbl = cell?.closest('table');
    if (!cell || !tbl) return;
    const colIdx = cell.cellIndex;
    if (tbl.rows[0]?.cells.length <= 1) return;
    Array.from(tbl.rows).forEach((row) => {
      if (row.cells[colIdx]) row.deleteCell(colIdx);
    });
    activeCellRef.current = null;
    syncDom();
  };

  const handleInsertImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      if (url) {
        insertHtml(`<div style="text-align:center;margin:10px 0;"><img src="${url}" style="max-width:85%;max-height:320px;border-radius:6px;" /></div>`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      const latest = syncDom();
      const id = await onSaveDocument(
        {
          title: title.trim(),
          docNumber: docNumber.trim(),
          docDate,
          withHeader,
          bodyHtml: latest,
        },
        selectedId || undefined
      );
      setSelectedId(id);
      setStatusMsg('تم حفظ الوثيقة في قاعدة البيانات.');
      setTimeout(() => setStatusMsg(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    await exportActivePrintContainerPdf(title || 'وثيقة', { landscape: false });
  };

  const handleExportWord = async () => {
    const container = document.querySelector('.print-container') as HTMLElement | null;
    if (!container) return;
    await exportDomElementDocx(title || 'وثيقة', container);
  };

  const handleExportExcel = async () => {
    if (!editorRef.current) return;
    const blocks = extractStructuredBlocksFromDom(editorRef.current);
    const tables = blocks.filter((b) => b.type === 'table');
    if (tables.length > 0) {
      const sheets = tables.map((t, idx) => {
        const rows = t.rows.map((r) => r.cells.map((c) => c.text));
        return {
          name: `جدول_${idx + 1}`,
          headers: rows[0] || ['العمود 1'],
          rows: rows.slice(1),
        };
      });
      await exportWorkbookXlsx(title || 'وثيقة', sheets);
    } else {
      const textRows = blocks
        .map((b) => {
          if (b.type === 'heading' || b.type === 'list_item') return [b.text];
          if (b.type === 'paragraph') return [b.runs.map((r) => r.text).join('')];
          return [''];
        })
        .filter((r) => r[0].trim().length > 0);
      await exportWorkbookXlsx(title || 'وثيقة', [
        { name: 'محتوى الوثيقة', headers: [title || 'النص'], rows: textRows },
      ]);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="no-print bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">الكاتب — محرر الوثائق المتقدم</h2>
          <p className="text-xs text-[#52606D]">تحرير احترافي شبيه بـ Word مع خيار الترويسة الرسمية والتصدير إلى PDF و Word و Excel</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={createNewDoc}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3EC] text-[#102A43] text-xs font-medium hover:bg-[#F8FAFC] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>وثيقة جديدة</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-medium cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#DCE3EC] text-[#102A43] text-xs font-medium hover:bg-[#F8FAFC] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#102A43] hover:bg-[#1A3A5C] text-white text-xs font-medium cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportWord}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Word</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="no-print bg-[#E6F4F1] border border-[#0F766E]/30 text-[#0F766E] px-4 py-2 rounded-lg text-xs font-semibold">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Saved Documents & Meta Sidebar */}
        <div className="no-print xl:col-span-3 space-y-4">
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3 text-xs">
            <h3 className="font-bold text-[#102A43] border-b border-[#DCE3EC] pb-2">بيانات الوثيقة والترويسة</h3>
            <div>
              <label className="block font-medium text-[#52606D] mb-1">عنوان الوثيقة</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-medium text-[#52606D] mb-1">المرجع</label>
                <input
                  type="text"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#DCE3EC] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-medium text-[#52606D] mb-1">التاريخ</label>
                <input
                  type="date"
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#DCE3EC] rounded-lg font-mono-num"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-2.5 rounded-lg bg-[#F8FAFC] border border-[#DCE3EC] cursor-pointer">
              <span className="font-bold text-[#102A43]">تضمين الترويسة الرسمية والتوقيع</span>
              <input
                type="checkbox"
                checked={withHeader}
                onChange={(e) => setWithHeader(e.target.checked)}
                className="accent-[#0F766E] w-4 h-4"
              />
            </label>
          </div>

          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-2">
            <h3 className="text-xs font-bold text-[#102A43] border-b border-[#DCE3EC] pb-2">
              الوثائق المحفوظة ({documents.length})
            </h3>
            {documents.length === 0 ? (
              <p className="text-xs text-[#52606D] py-3 text-center">لا توجد وثائق محفوظة بعد</p>
            ) : (
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {documents.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => loadDoc(d)}
                    className={`p-2 rounded-lg border text-xs cursor-pointer flex items-center justify-between ${
                      selectedId === d.id ? 'border-[#0F766E] bg-[#E6F4F1]/50' : 'border-[#DCE3EC] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#102A43] truncate">{d.title}</p>
                      <p className="text-[11px] text-[#52606D] font-mono-num">{d.docDate}</p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteDocument(d.id);
                        if (selectedId === d.id) createNewDoc();
                      }}
                      className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Word-like Editor + Live A4 Paper */}
        <div className="xl:col-span-9 space-y-3">
          {/* Formatting Ribbon */}
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl p-2 flex flex-wrap items-center gap-1.5 shadow-sm">
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('undo')} title="تراجع" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><Undo2 className="w-4 h-4" /></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('redo')} title="إعادة" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><Redo2 className="w-4 h-4" /></button>
            <span className="h-5 w-px bg-[#DCE3EC]" />
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('formatBlock', '<h2>')} title="عنوان رئيسي" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><Heading2 className="w-4 h-4" /></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('formatBlock', '<h3>')} title="عنوان فرعي" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><Heading3 className="w-4 h-4" /></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('bold')} title="عريض" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><Bold className="w-4 h-4" /></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('italic')} title="مائل" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><Italic className="w-4 h-4" /></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('underline')} title="تسطير" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><Underline className="w-4 h-4" /></button>
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) execCmd('foreColor', e.target.value);
              }}
              className="px-2 py-1 text-xs border border-[#DCE3EC] rounded bg-white"
            >
              <option value="" disabled>اللون</option>
              <option value="#111827">أسود</option>
              <option value="#102A43">أزرق داكن</option>
              <option value="#0F766E">أخضر زمردي</option>
              <option value="#991B1B">أحمر داكن</option>
            </select>
            <span className="h-5 w-px bg-[#DCE3EC]" />
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('justifyRight')} title="يمين" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><AlignRight className="w-4 h-4" /></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('justifyCenter')} title="توسيط" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><AlignCenter className="w-4 h-4" /></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('justifyLeft')} title="يسار" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><AlignLeft className="w-4 h-4" /></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('justifyFull')} title="ضبط" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><AlignJustify className="w-4 h-4" /></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('insertUnorderedList')} title="قائمة نقطية" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><List className="w-4 h-4" /></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('insertOrderedList')} title="قائمة مرقمة" className="p-1.5 rounded hover:bg-[#F1F5F9] cursor-pointer"><ListOrdered className="w-4 h-4" /></button>
            <span className="h-5 w-px bg-[#DCE3EC]" />
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={insertTable} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#E6F4F1] text-[#0F766E] text-xs font-medium cursor-pointer"><Table2 className="w-3.5 h-3.5" /><span>+ جدول</span></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={addRow} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DCE3EC] text-xs cursor-pointer"><Rows3 className="w-3.5 h-3.5 text-[#0F766E]" /><span>+ صف</span></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={removeRow} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 text-rose-700 text-xs cursor-pointer"><Minus className="w-3 h-3" /><span>صف</span></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={addCol} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DCE3EC] text-xs cursor-pointer"><Columns3 className="w-3.5 h-3.5 text-[#0F766E]" /><span>+ عمود</span></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={removeCol} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 text-rose-700 text-xs cursor-pointer"><Minus className="w-3 h-3" /><span>عمود</span></button>
            <label className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#102A43] text-white text-xs font-medium cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              <span>+ صورة</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleInsertImage} />
            </label>
          </div>

          {/* A4 Printable Document */}
          <EditableSheet
            exportFilename={title || 'وثيقة'}
            exportTitle={title || 'وثيقة'}
            label={withHeader ? 'معاينة وتحرير مباشر — بترويسة رسمية' : 'معاينة وتحرير مباشر — بدون ترويسة'}
          >
            {withHeader && (
              <>
                <OfficialHeader settings={settings} />
                <div className="flex items-center justify-between text-xs text-[#475569] mt-2 font-mono-num">
                  <span>المرجع: {docNumber}</span>
                  <span>أكدز في: {formatDateAr(docDate)}</span>
                </div>
              </>
            )}

            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              dir="rtl"
              onInput={syncDom}
              onKeyUp={captureSelection}
              onMouseUp={captureSelection}
              onFocus={captureSelection}
              className="min-h-[540px] mt-4 text-[14.5px] leading-8 font-official text-[#111827] focus:outline-none [&_h2]:font-display [&_h2]:font-bold [&_h2]:text-xl [&_h2]:text-[#102A43] [&_h2]:my-3 [&_h3]:font-display [&_h3]:font-bold [&_h3]:text-base [&_h3]:text-[#0F766E] [&_h3]:my-2 [&_ul]:list-disc [&_ul]:pr-6 [&_ol]:list-decimal [&_ol]:pr-6 [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_th]:border [&_th]:border-slate-700 [&_th]:bg-slate-100 [&_th]:p-2 [&_td]:border [&_td]:border-slate-700 [&_td]:p-2"
            />

            {withHeader && (
              <OfficialSignatures
                items={[
                  { title: 'مدير المركز', subtitle: settings.directorName },
                  { title: 'رئيسة الجمعية', subtitle: settings.presidentName },
                ]}
              />
            )}
          </EditableSheet>
        </div>
      </div>
    </div>
  );
};
