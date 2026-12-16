import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignRight,
  Bold,
  Check,
  Columns3,
  FileDown,
  FileSpreadsheet,
  FileText,
  Italic,
  List,
  Minus,
  PencilLine,
  Plus,
  Printer,
  RotateCcw,
  Rows3,
  Table2,
  Underline,
} from 'lucide-react';
import { exportDomElementDocx } from '../utils/docxExport';
import { exportDomElementOdt } from '../utils/officeExport';
import { exportDomElementPdf } from '../utils/pdfExport';

interface EditableSheetProps {
  landscape?: boolean;
  singlePage?: boolean;
  label?: string;
  exportFilename?: string;
  exportTitle?: string;
  onBeforeExport?: () => void | Promise<void>;
  children: React.ReactNode;
  className?: string;
}

/**
 * Wraps any official A4 sheet so users can toggle inline direct editing
 * (contentEditable) on every heading, paragraph, table cell, and signature,
 * including live table row/column insertion & deletion before printing / PDF.
 */
export const EditableSheet: React.FC<EditableSheetProps> = ({
  landscape = false,
  singlePage = false,
  label = 'هذه الوثيقة قابلة للتعديل المباشر قبل الطباعة',
  exportFilename = 'وثيقة_معدلة',
  exportTitle,
  onBeforeExport,
  children,
  className = '',
}) => {
  const [editing, setEditing] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [hasActiveTable, setHasActiveTable] = useState(false);
  const [exportingKind, setExportingKind] = useState<'docx' | 'odt' | 'pdf' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const activeCellRef = useRef<HTMLTableCellElement | null>(null);

  const handleLiveExport = async (kind: 'docx' | 'odt' | 'pdf') => {
    const el = sheetRef.current;
    if (!el) return;
    setExportError(null);
    setExportingKind(kind);
    try {
      if (onBeforeExport) await onBeforeExport();
      const dateStamp = new Date().toISOString().slice(0, 10);
      const base = `${exportFilename}_${dateStamp}`;
      if (kind === 'docx') {
        await exportDomElementDocx(base, el, { landscape });
      } else if (kind === 'odt') {
        await exportDomElementOdt(base, exportTitle || label, el, landscape);
      } else {
        await exportDomElementPdf(exportFilename, el, {
          landscape,
          singlePage,
          title: exportTitle || label,
        });
      }
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير الوثيقة المعدلة.');
    } finally {
      setExportingKind(null);
    }
  };

  const syncActiveCellFromSelection = () => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const sel = window.getSelection();
    const anchor = sel?.anchorNode;
    if (!anchor || !sheet.contains(anchor)) return;
    const el = anchor.nodeType === Node.ELEMENT_NODE ? (anchor as Element) : anchor.parentElement;
    const cell = el?.closest('td, th') as HTMLTableCellElement | null;
    if (cell && sheet.contains(cell)) {
      activeCellRef.current = cell;
      setHasActiveTable(true);
    } else {
      activeCellRef.current = null;
      setHasActiveTable(false);
    }
  };

  const getTargetCell = (): HTMLTableCellElement | null => {
    syncActiveCellFromSelection();
    if (activeCellRef.current && sheetRef.current?.contains(activeCellRef.current)) {
      return activeCellRef.current;
    }
    const firstCell = sheetRef.current?.querySelector('table td, table th') as HTMLTableCellElement | null;
    return firstCell;
  };

  const runFormatCommand = (cmd: string) => {
    if (!editing) return;
    sheetRef.current?.focus();
    document.execCommand(cmd, false);
  };

  const getRowEffectiveColumnCount = (row: HTMLTableRowElement): number => {
    return Array.from(row.cells).reduce((acc, c) => acc + Math.max(1, c.colSpan || 1), 0);
  };

  const insertRowRelative = (position: 'above' | 'below') => {
    const cell = getTargetCell();
    if (!cell) return;
    const row = cell.closest('tr') as HTMLTableRowElement | null;
    if (!row || !row.parentElement) return;
    const colCount = Math.max(1, getRowEffectiveColumnCount(row));
    const newRow = document.createElement('tr');
    const isHeaderRow = row.parentElement.tagName === 'THEAD';
    for (let i = 0; i < colCount; i++) {
      const td = document.createElement(isHeaderRow ? 'th' : 'td');
      td.className = cell.className || 'p-2';
      td.textContent = isHeaderRow ? 'عمود جديد' : '—';
      newRow.appendChild(td);
    }
    if (position === 'above') {
      row.parentElement.insertBefore(newRow, row);
    } else {
      row.parentElement.insertBefore(newRow, row.nextSibling);
    }
    const firstNewCell = newRow.cells[0];
    if (firstNewCell) {
      activeCellRef.current = firstNewCell;
      setHasActiveTable(true);
    }
  };

  const deleteCurrentRow = () => {
    const cell = getTargetCell();
    if (!cell) return;
    const row = cell.closest('tr') as HTMLTableRowElement | null;
    const table = row?.closest('table');
    if (!row || !table) return;
    const totalRows = table.querySelectorAll('tr').length;
    if (totalRows <= 1) return;
    row.remove();
    activeCellRef.current = null;
    setHasActiveTable(false);
  };

  const addColumnToTable = () => {
    const cell = getTargetCell();
    if (!cell) return;
    const table = cell.closest('table');
    if (!table) return;
    const rows = Array.from(table.querySelectorAll('tr'));
    for (const r of rows) {
      const isHead = r.parentElement?.tagName === 'THEAD' || Boolean(r.querySelector('th'));
      const newCell = document.createElement(isHead ? 'th' : 'td');
      newCell.className = isHead ? 'p-2 font-display' : 'p-2';
      newCell.textContent = isHead ? 'عمود جديد' : '—';
      r.appendChild(newCell);
    }
  };

  const deleteCurrentColumn = () => {
    const cell = getTargetCell();
    if (!cell) return;
    const row = cell.closest('tr') as HTMLTableRowElement | null;
    const table = row?.closest('table');
    if (!row || !table) return;
    const colIdx = cell.cellIndex;
    const rows = Array.from(table.querySelectorAll('tr'));
    if (row.cells.length <= 1) return;
    for (const r of rows) {
      if (r.cells[colIdx]) {
        r.deleteCell(colIdx);
      }
    }
  };

  const insertEditableTable = () => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const tbl = document.createElement('table');
    tbl.className = 'text-[13px] my-4';
    tbl.setAttribute('dir', 'rtl');
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    headRow.className = 'bg-[#102A43] text-white font-display';
    ['البيان', 'التفاصيل', 'الملاحظات'].forEach((h) => {
      const th = document.createElement('th');
      th.className = 'p-2 text-right';
      th.textContent = h;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    tbl.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (let r = 0; r < 2; r++) {
      const tr = document.createElement('tr');
      for (let c = 0; c < 3; c++) {
        const td = document.createElement('td');
        td.className = 'p-2';
        td.textContent = c === 0 ? `بند ${r + 1}` : '—';
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && sheet.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.collapse(false);
      range.insertNode(tbl);
    } else {
      sheet.appendChild(tbl);
    }
    const firstTd = tbl.querySelector('td') as HTMLTableCellElement | null;
    if (firstTd) {
      activeCellRef.current = firstTd;
      setHasActiveTable(true);
    }
  };

  return (
    <div className="space-y-2">
      <div className="no-print bg-white border border-[#DCE3EC] rounded-lg px-3.5 py-2 text-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#52606D]">
            <PencilLine className={`w-3.5 h-3.5 ${editing ? 'text-[#0F766E]' : 'text-[#64748B]'}`} />
            <span>
              {editing
                ? 'وضع التعديل المباشر مفعّل — انقر داخل أي نص أو جدول للتعديل أو إضافة/حذف صفوف وأعمدة قبل الطباعة.'
                : label}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={exportingKind !== null}
              onClick={() => handleLiveExport('docx')}
              title="تصدير هذه الورقة بالتعديلات الحالية بصيغة Word (.docx)"
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>{exportingKind === 'docx' ? 'جاري...' : 'Word (تعديل حي)'}</span>
            </button>
            <button
              type="button"
              disabled={exportingKind !== null}
              onClick={() => handleLiveExport('odt')}
              title="تصدير هذه الورقة بصيغة ODF Writer (.odt)"
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#102A43]" />
              <span>{exportingKind === 'odt' ? 'جاري...' : 'ODT'}</span>
            </button>
            <button
              type="button"
              disabled={exportingKind !== null}
              onClick={() => handleLiveExport('pdf')}
              title="تصدير هذه الورقة مباشرة بصيغة PDF دون تداخل الحروف"
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#102A43] hover:bg-[#1A3A5C] text-white rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{exportingKind === 'pdf' ? 'جاري...' : 'PDF'}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                if (onBeforeExport) await onBeforeExport();
                window.print();
              }}
              title="طباعة مباشرة"
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#102A43] hover:bg-[#1A3A5C] text-white rounded-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة</span>
            </button>
            {resetKey > 0 || editing ? (
              <button
                type="button"
                onClick={() => {
                  setResetKey((k) => k + 1);
                  setEditing(false);
                  activeCellRef.current = null;
                  setHasActiveTable(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#DCE3EC] hover:bg-slate-50 text-[#52606D] rounded-md cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>استعادة الأصل</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setEditing((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 font-medium rounded-md transition-colors cursor-pointer ${
                editing
                  ? 'bg-[#0F766E] text-white hover:bg-[#0B5D56]'
                  : 'bg-[#E6F4F1] text-[#0F766E] hover:bg-[#d3ece7]'
              }`}
            >
              {editing ? <Check className="w-3.5 h-3.5" /> : <PencilLine className="w-3.5 h-3.5" />}
              <span>{editing ? 'إنهاء التعديل (جاهز للطباعة)' : 'تعديل مباشر للوثيقة'}</span>
            </button>
          </div>
        </div>
        {exportError && (
          <div className="p-2 rounded bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
            <span>{exportError}</span>
            <button type="button" onClick={() => setExportError(null)} className="underline cursor-pointer">
              إغلاق
            </button>
          </div>
        )}

        {editing && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#EEF2F6]">
            <div className="flex items-center gap-1 pl-2 border-l border-[#DCE3EC]">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runFormatCommand('bold')}
                title="خط عريض"
                className="p-1.5 rounded hover:bg-[#F1F5F9] text-[#102A43] cursor-pointer"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runFormatCommand('italic')}
                title="خط مائل"
                className="p-1.5 rounded hover:bg-[#F1F5F9] text-[#102A43] cursor-pointer"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runFormatCommand('underline')}
                title="تسطير"
                className="p-1.5 rounded hover:bg-[#F1F5F9] text-[#102A43] cursor-pointer"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runFormatCommand('justifyRight')}
                title="محاذاة يمين"
                className="p-1.5 rounded hover:bg-[#F1F5F9] text-[#102A43] cursor-pointer"
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runFormatCommand('justifyCenter')}
                title="توسيط"
                className="p-1.5 rounded hover:bg-[#F1F5F9] text-[#102A43] cursor-pointer"
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runFormatCommand('insertUnorderedList')}
                title="قائمة نقطية"
                className="p-1.5 rounded hover:bg-[#F1F5F9] text-[#102A43] cursor-pointer"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={insertEditableTable}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#E6F4F1] text-[#0F766E] hover:bg-[#d3ece7] font-medium cursor-pointer"
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>+ جدول</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertRowRelative('below')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F8FAFC] border border-[#DCE3EC] hover:bg-slate-100 text-[#102A43] cursor-pointer"
              >
                <Plus className="w-3 h-3 text-[#0F766E]" />
                <Rows3 className="w-3 h-3" />
                <span>صف أسفل</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertRowRelative('above')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F8FAFC] border border-[#DCE3EC] hover:bg-slate-100 text-[#102A43] cursor-pointer"
              >
                <Plus className="w-3 h-3 text-[#0F766E]" />
                <span>صف أعلى</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={deleteCurrentRow}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-800 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
                <span>حذف صف</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={addColumnToTable}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F8FAFC] border border-[#DCE3EC] hover:bg-slate-100 text-[#102A43] cursor-pointer"
              >
                <Plus className="w-3 h-3 text-[#0F766E]" />
                <Columns3 className="w-3 h-3" />
                <span>عمود</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={deleteCurrentColumn}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-800 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
                <span>حذف عمود</span>
              </button>
              {!hasActiveTable && (
                <span className="text-[11px] text-[#64748B] mr-1">
                  (انقر داخل أي خلية جدول لتعديل صفوفه وأعمدته)
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div
        ref={sheetRef}
        key={resetKey}
        contentEditable={editing}
        suppressContentEditableWarning
        onClick={syncActiveCellFromSelection}
        onKeyUp={syncActiveCellFromSelection}
        onFocus={syncActiveCellFromSelection}
        className={`${landscape ? 'a4-sheet-landscape' : 'a4-sheet'} ${singlePage && !landscape ? 'a4-sheet-single' : ''} ${editing ? 'editable-sheet-active' : ''} ${className}`}
      >
        {children}
      </div>
    </div>
  );
};
