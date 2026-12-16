import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import {
  ATTENDANCE_STATUS_META,
  DISABILITY_TYPE_LABELS,
  SERVICE_DEFINITIONS,
  SKILL_ASSESSMENT_DOMAINS,
  WORK_DAYS,
  type AssociationSettings,
  type AttendanceRecord,
  type Beneficiary,
  type FinancialReceipt,
  type IndividualProject,
  type MedicalStaff,
  type SkillAssessment,
  type WeeklyPlan,
} from '../types';

export type CellScalar = string | number | boolean | null | undefined;

export interface SpreadsheetSheetSpec {
  name: string;
  headers: string[];
  rows: CellScalar[][];
}

export interface StructuredTextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export type StructuredDocBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string; align?: 'right' | 'center' | 'left' }
  | { type: 'paragraph'; runs: StructuredTextRun[]; align?: 'right' | 'center' | 'left'; ltr?: boolean }
  | { type: 'list_item'; ordered: boolean; text: string }
  | { type: 'table'; rows: Array<{ isHeader: boolean; cells: Array<{ text: string; colSpan?: number; align?: 'right' | 'center' | 'left' }> }> };

/**
 * Sanitizes filenames across Windows/macOS/Linux so characters like / \ : * ? " < > | never break exports.
 */
export function sanitizeFilename(raw: string, fallback = 'document'): string {
  const cleaned = String(raw || '')
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, 120);
  return cleaned || fallback;
}

function stripInvalidXmlChars(text: string): string {
  // Remove XML 1.0 invalid control characters
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
}

function escapeXml(value: string): string {
  return stripInvalidXmlChars(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function neutralizeSpreadsheetFormula(text: string): string {
  // Prevent formula execution in Excel/LibreOffice on untrusted user strings
  if (/^[\t\r=+\-@]/.test(text)) {
    return `'${text}`;
  }
  return text;
}

function makeUniqueSheetNames(specs: SpreadsheetSheetSpec[]): string[] {
  const used = new Set<string>();
  return specs.map((s, idx) => {
    let base = stripInvalidXmlChars(String(s.name || `ورقة_${idx + 1}`))
      .replace(/[\\/?*[\]:]/g, ' ')
      .trim()
      .slice(0, 31);
    if (!base) base = `ورقة_${idx + 1}`;
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      const tail = `_${suffix++}`;
      candidate = `${base.slice(0, Math.max(1, 31 - tail.length))}${tail}`;
    }
    used.add(candidate);
    return candidate;
  });
}

function colIndexToLetters(colZeroBased: number): string {
  let n = colZeroBased + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function normalizeCellValue(val: CellScalar): { kind: 'number'; num: number } | { kind: 'string'; str: string } {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return { kind: 'number', num: val };
  }
  if (typeof val === 'boolean') {
    return { kind: 'string', str: val ? 'نعم' : 'لا' };
  }
  const str = val === null || val === undefined ? '' : String(val);
  return { kind: 'string', str: neutralizeSpreadsheetFormula(str) };
}

/* ==================== 1. Genuine OOXML Excel (.xlsx) with RTL ==================== */
export async function exportWorkbookXlsx(
  filenameBase: string,
  sheets: SpreadsheetSheetSpec[]
): Promise<void> {
  const safeSheets = sheets.length > 0 ? sheets : [{ name: 'البيانات', headers: ['البيان'], rows: [['—']] }];
  const sheetNames = makeUniqueSheetNames(safeSheets);
  const zip = new JSZip();

  const contentTypesEntries = safeSheets
    .map(
      (_, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/contenttypes">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesEntries}
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  const workbookSheetsXml = sheetNames
    .map(
      (name, idx) =>
        `<sheet name="${escapeXml(name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`
    )
    .join('');

  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheetsXml}</sheets>
</workbook>`
  );

  const workbookRels = safeSheets
    .map(
      (_, idx) =>
        `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
    )
    .join('')
    .concat(
      `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
    );

  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRels}
</Relationships>`
  );

  // Styles: 0=default, 1=navy bold header, 2=even body row, 3=odd body row (#F8FAFC)
  zip.file(
    'xl/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><color rgb="FF102A43"/><name val="Cairo"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Cairo"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF102A43"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFDCE3EC"/></left>
      <right style="thin"><color rgb="FFDCE3EC"/></right>
      <top style="thin"><color rgb="FFDCE3EC"/></top>
      <bottom style="thin"><color rgb="FFDCE3EC"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" readingOrder="2"/></xf>
  </cellXfs>
</styleSheet>`
  );

  safeSheets.forEach((sheet, idx) => {
    const colCount = Math.max(
      sheet.headers.length,
      sheet.rows.reduce((m, r) => Math.max(m, r.length), 0),
      1
    );
    const widths = new Array<number>(colCount).fill(14);
    sheet.headers.forEach((h, c) => {
      widths[c] = Math.min(46, Math.max(widths[c], String(h || '').length + 5));
    });
    sheet.rows.forEach((r) => {
      r.forEach((cell, c) => {
        const len = String(cell ?? '').length;
        widths[c] = Math.min(46, Math.max(widths[c], Math.min(len, 40) + 3));
      });
    });

    const colsXml = widths
      .map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`)
      .join('');

    const headerCells = Array.from({ length: colCount }, (_, c) => {
      const ref = `${colIndexToLetters(c)}1`;
      const h = neutralizeSpreadsheetFormula(String(sheet.headers[c] ?? ''));
      return `<c r="${ref}" t="inlineStr" s="1"><is><t xml:space="preserve">${escapeXml(h)}</t></is></c>`;
    }).join('');
    const headerRowXml = `<row r="1" ht="26" customHeight="1">${headerCells}</row>`;

    const bodyRowsXml = sheet.rows
      .map((row, rIdx) => {
        const excelRowNum = rIdx + 2;
        const styleId = rIdx % 2 === 0 ? 2 : 3;
        const cells = Array.from({ length: colCount }, (_, c) => {
          const ref = `${colIndexToLetters(c)}${excelRowNum}`;
          const parsed = normalizeCellValue(row[c]);
          if (parsed.kind === 'number') {
            return `<c r="${ref}" t="n" s="${styleId}"><v>${parsed.num}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t xml:space="preserve">${escapeXml(parsed.str)}</t></is></c>`;
        }).join('');
        return `<row r="${excelRowNum}">${cells}</row>`;
      })
      .join('');

    zip.file(
      `xl/worksheets/sheet${idx + 1}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${headerRowXml}${bodyRowsXml}</sheetData>
</worksheet>`
    );
  });

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, `${sanitizeFilename(filenameBase)}.xlsx`);
}

/* ==================== 2. ODF 1.2 Spreadsheet (.ods) with RTL ==================== */
export async function exportSpreadsheetOds(
  filenameBase: string,
  sheets: SpreadsheetSheetSpec[]
): Promise<void> {
  const safeSheets = sheets.length > 0 ? sheets : [{ name: 'البيانات', headers: ['البيان'], rows: [['—']] }];
  const sheetNames = makeUniqueSheetNames(safeSheets);
  const zip = new JSZip();

  // Per ODF 1.2 spec: mimetype MUST be first entry with STORE compression
  zip.file('mimetype', 'application/vnd.oasis.opendocument.spreadsheet', { compression: 'STORE' });

  zip.file(
    'META-INF/manifest.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`
  );

  zip.file(
    'meta.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2">
  <office:meta>
    <dc:title>${escapeXml(filenameBase)}</dc:title>
    <dc:language>ar-MA</dc:language>
    <dc:date>${new Date().toISOString()}</dc:date>
  </office:meta>
</office:document-meta>`
  );

  zip.file(
    'styles.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:styles>
    <style:default-style style:family="table-cell">
      <style:paragraph-properties fo:text-align="right" style:writing-mode="rl-tb"/>
      <style:text-properties style:font-name="Cairo" fo:font-size="10pt" fo:color="#102A43"/>
    </style:default-style>
  </office:styles>
</office:document-styles>`
  );

  const tablesXml = safeSheets
    .map((sheet, idx) => {
      const colCount = Math.max(
        sheet.headers.length,
        sheet.rows.reduce((m, r) => Math.max(m, r.length), 0),
        1
      );
      const colDefs = `<table:table-column table:number-columns-repeated="${colCount}" table:style-name="co1"/>`;

      const headerCells = Array.from({ length: colCount }, (_, c) => {
        const h = neutralizeSpreadsheetFormula(String(sheet.headers[c] ?? ''));
        return `<table:table-cell table:style-name="ceHeader" office:value-type="string"><text:p>${escapeXml(h)}</text:p></table:table-cell>`;
      }).join('');

      const bodyRows = sheet.rows
        .map((row, rIdx) => {
          const ceStyle = rIdx % 2 === 0 ? 'ceEven' : 'ceOdd';
          const cells = Array.from({ length: colCount }, (_, c) => {
            const parsed = normalizeCellValue(row[c]);
            if (parsed.kind === 'number') {
              return `<table:table-cell table:style-name="${ceStyle}" office:value-type="float" office:value="${parsed.num}"><text:p>${parsed.num}</text:p></table:table-cell>`;
            }
            return `<table:table-cell table:style-name="${ceStyle}" office:value-type="string"><text:p>${escapeXml(parsed.str)}</text:p></table:table-cell>`;
          }).join('');
          return `<table:table-row>${cells}</table:table-row>`;
        })
        .join('');

      return `<table:table table:name="${escapeXml(sheetNames[idx])}" table:style-name="taRTL">${colDefs}<table:table-row>${headerCells}</table:table-row>${bodyRows}</table:table>`;
    })
    .join('');

  zip.file(
    'content.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="taRTL" style:family="table">
      <style:table-properties table:display="true" style:writing-mode="rl-tb"/>
    </style:style>
    <style:style style:name="co1" style:family="table-column">
      <style:table-column-properties style:column-width="4.2cm"/>
    </style:style>
    <style:style style:name="ceHeader" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#102A43" fo:border="0.5pt solid #DCE3EC" fo:padding="0.16cm" style:vertical-align="middle"/>
      <style:paragraph-properties fo:text-align="center" style:writing-mode="rl-tb"/>
      <style:text-properties fo:color="#FFFFFF" fo:font-weight="bold" fo:font-size="10pt"/>
    </style:style>
    <style:style style:name="ceEven" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#FFFFFF" fo:border="0.5pt solid #DCE3EC" fo:padding="0.14cm" style:vertical-align="middle"/>
      <style:paragraph-properties fo:text-align="right" style:writing-mode="rl-tb"/>
      <style:text-properties fo:color="#102A43" fo:font-size="10pt"/>
    </style:style>
    <style:style style:name="ceOdd" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#F8FAFC" fo:border="0.5pt solid #DCE3EC" fo:padding="0.14cm" style:vertical-align="middle"/>
      <style:paragraph-properties fo:text-align="right" style:writing-mode="rl-tb"/>
      <style:text-properties fo:color="#102A43" fo:font-size="10pt"/>
    </style:style>
  </office:automatic-styles>
  <office:body>
    <office:spreadsheet>${tablesXml}</office:spreadsheet>
  </office:body>
</office:document-content>`
  );

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.oasis.opendocument.spreadsheet',
  });
  saveAs(blob, `${sanitizeFilename(filenameBase)}.ods`);
}

/* ==================== 3. Live DOM Structural Extractor (Shared for .odt & .docx) ==================== */
function normalizeInlineRuns(el: Element): StructuredTextRun[] {
  const runs: StructuredTextRun[] = [];
  const walk = (node: Node, style: { bold?: boolean; italic?: boolean; underline?: boolean }) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent || '').replace(/\s+/g, ' ');
      if (txt) runs.push({ text: txt, ...style });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const childEl = node as HTMLElement;
    const tag = childEl.tagName.toUpperCase();
    if (childEl.classList.contains('no-print')) return;
    if (tag === 'BR') {
      runs.push({ text: '\n' });
      return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      let val = '';
      if (tag === 'SELECT') {
        const sel = childEl as HTMLSelectElement;
        val = sel.selectedOptions[0]?.textContent || sel.value || '';
      } else if (tag === 'INPUT' && (childEl as HTMLInputElement).type === 'checkbox') {
        val = (childEl as HTMLInputElement).checked ? '☑' : '☐';
      } else {
        val = (childEl as HTMLInputElement | HTMLTextAreaElement).value || '';
      }
      if (val.trim()) runs.push({ text: ` ${val.trim()} `, ...style });
      return;
    }
    const nextStyle = {
      bold: style.bold || tag === 'STRONG' || tag === 'B' || tag === 'TH' || childEl.classList.contains('font-bold'),
      italic: style.italic || tag === 'EM' || tag === 'I',
      underline: style.underline || tag === 'U',
    };
    Array.from(childEl.childNodes).forEach((c) => walk(c, nextStyle));
  };
  walk(el, {});
  return runs;
}

function getElementAlign(el: HTMLElement): 'right' | 'center' | 'left' | undefined {
  if (el.classList.contains('text-center') || el.style.textAlign === 'center') return 'center';
  if (el.classList.contains('text-left') || el.getAttribute('dir') === 'ltr' || el.style.textAlign === 'left') {
    return 'left';
  }
  if (el.classList.contains('text-right') || el.style.textAlign === 'right') return 'right';
  return undefined;
}

function isHiddenUnlessPrint(el: HTMLElement): boolean {
  const cls = el.className;
  if (typeof cls !== 'string') return false;
  if (cls.includes('print:inline') || cls.includes('print:block') || cls.includes('print-only-container')) {
    return false;
  }
  return el.classList.contains('hidden');
}

function getVisibleTextFromLiveCell(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print, script, style, button').forEach((n) => n.remove());
  // Replace non-stripped form controls with live values
  const origInputs = Array.from(el.querySelectorAll('input, textarea, select'));
  const cloneInputs = Array.from(clone.querySelectorAll('input, textarea, select'));
  cloneInputs.forEach((ci, i) => {
    const orig = origInputs[i];
    if (!orig) return;
    const span = document.createElement('span');
    if (orig.tagName === 'SELECT') {
      const sel = orig as HTMLSelectElement;
      span.textContent = sel.selectedOptions[0]?.textContent || sel.value || '';
    } else if (orig.tagName === 'INPUT' && (orig as HTMLInputElement).type === 'checkbox') {
      span.textContent = (orig as HTMLInputElement).checked ? '✓' : '—';
    } else {
      span.textContent = (orig as HTMLInputElement | HTMLTextAreaElement).value || '';
    }
    ci.replaceWith(span);
  });
  clone.querySelectorAll('*').forEach((node) => {
    if (node instanceof HTMLElement && isHiddenUnlessPrint(node)) {
      node.remove();
    }
  });
  return (clone.textContent || '').replace(/\s+/g, ' ').trim();
}

export function extractStructuredBlocksFromDom(root: HTMLElement): StructuredDocBlock[] {
  const clone = root.cloneNode(true) as HTMLElement;

  // Sync live input/select/textarea values into clone before stripping .no-print
  const origInputs = Array.from(root.querySelectorAll('input, textarea, select'));
  const cloneInputs = Array.from(clone.querySelectorAll('input, textarea, select'));
  cloneInputs.forEach((ci, idx) => {
    const orig = origInputs[idx];
    if (!orig) return;
    if (orig.tagName === 'SELECT') {
      const selOrig = orig as HTMLSelectElement;
      const selClone = ci as HTMLSelectElement;
      selClone.selectedIndex = selOrig.selectedIndex;
    } else if (orig.tagName === 'INPUT') {
      const inpOrig = orig as HTMLInputElement;
      const inpClone = ci as HTMLInputElement;
      inpClone.value = inpOrig.value;
      inpClone.checked = inpOrig.checked;
    } else if (orig.tagName === 'TEXTAREA') {
      (ci as HTMLTextAreaElement).value = (orig as HTMLTextAreaElement).value;
    }
  });

  clone.querySelectorAll('.no-print, script, style, button, svg').forEach((n) => n.remove());

  const blocks: StructuredDocBlock[] = [];
  const CONTAINER_TAGS = new Set(['DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'NAV']);
  const BLOCK_CONTENT_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'P', 'BLOCKQUOTE', 'UL', 'OL', 'TABLE']);

  const visit = (node: HTMLElement) => {
    if (isHiddenUnlessPrint(node)) return;
    const tag = node.tagName.toUpperCase();

    if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4') {
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) {
        const level: 1 | 2 | 3 = tag === 'H1' ? 1 : tag === 'H2' ? 2 : 3;
        blocks.push({ type: 'heading', level, text, align: getElementAlign(node) });
      }
      return;
    }

    if (tag === 'P' || tag === 'BLOCKQUOTE') {
      const runs = normalizeInlineRuns(node);
      const joined = runs.map((r) => r.text).join('').trim();
      if (joined) {
        blocks.push({
          type: 'paragraph',
          runs,
          align: getElementAlign(node),
          ltr: node.getAttribute('dir') === 'ltr',
        });
      }
      return;
    }

    if (tag === 'UL' || tag === 'OL') {
      const ordered = tag === 'OL';
      Array.from(node.children).forEach((li) => {
        if (li.tagName.toUpperCase() === 'LI') {
          const text = (li.textContent || '').replace(/\s+/g, ' ').trim();
          if (text) blocks.push({ type: 'list_item', ordered, text });
        }
      });
      return;
    }

    if (tag === 'TABLE') {
      const trs = Array.from(node.querySelectorAll('tr'));
      const rows = trs
        .map((tr) => {
          const isHeader =
            tr.parentElement?.tagName.toUpperCase() === 'THEAD' ||
            Array.from(tr.cells).every((c) => c.tagName.toUpperCase() === 'TH');
          const cells = Array.from(tr.cells).map((cell) => ({
            text: getVisibleTextFromLiveCell(cell as HTMLElement) || '—',
            colSpan: cell.colSpan > 1 ? cell.colSpan : undefined,
            align: getElementAlign(cell as HTMLElement),
          }));
          return { isHeader, cells };
        })
        .filter((r) => r.cells.length > 0);

      if (rows.length > 0) {
        blocks.push({ type: 'table', rows });
      }
      return;
    }

    if (CONTAINER_TAGS.has(tag)) {
      const hasChildBlocks = Array.from(node.children).some(
        (c) =>
          c instanceof HTMLElement &&
          (BLOCK_CONTENT_TAGS.has(c.tagName.toUpperCase()) ||
            CONTAINER_TAGS.has(c.tagName.toUpperCase()) ||
            c.querySelector('table, h1, h2, h3, h4, p, ul, ol') !== null)
      );
      if (hasChildBlocks) {
        Array.from(node.children).forEach((child) => {
          if (child instanceof HTMLElement) visit(child);
        });
      } else {
        const runs = normalizeInlineRuns(node);
        const joined = runs.map((r) => r.text).join('').trim();
        if (joined) {
          blocks.push({
            type: 'paragraph',
            runs,
            align: getElementAlign(node),
            ltr: node.getAttribute('dir') === 'ltr',
          });
        }
      }
      return;
    }

    // Fallback for SPAN or standalone elements
    const fallbackText = (node.textContent || '').replace(/\s+/g, ' ').trim();
    if (fallbackText) {
      blocks.push({
        type: 'paragraph',
        runs: normalizeInlineRuns(node),
        align: getElementAlign(node),
      });
    }
  };

  visit(clone);
  return blocks;
}

/* ==================== 4. ODF 1.2 Text Document (.odt) with RTL ==================== */
export async function exportStructuredBlocksOdt(
  filenameBase: string,
  title: string,
  blocks: StructuredDocBlock[],
  landscape = false
): Promise<void> {
  const zip = new JSZip();

  zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });

  zip.file(
    'META-INF/manifest.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`
  );

  zip.file(
    'meta.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2">
  <office:meta>
    <dc:title>${escapeXml(title || filenameBase)}</dc:title>
    <dc:language>ar-MA</dc:language>
    <dc:date>${new Date().toISOString()}</dc:date>
  </office:meta>
</office:document-meta>`
  );

  const pageWidth = landscape ? '29.7cm' : '21cm';
  const pageHeight = landscape ? '21cm' : '29.7cm';
  const pageOrient = landscape ? 'landscape' : 'portrait';

  zip.file(
    'styles.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:styles>
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:text-align="right" style:writing-mode="rl-tb" fo:margin-bottom="0.16cm"/>
      <style:text-properties style:font-name="Cairo" fo:font-size="11pt" fo:color="#102A43"/>
    </style:default-style>
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="pm1">
      <style:page-layout-properties fo:page-width="${pageWidth}" fo:page-height="${pageHeight}" style:print-orientation="${pageOrient}" fo:margin-top="1.2cm" fo:margin-bottom="1.2cm" fo:margin-left="1.2cm" fo:margin-right="1.2cm"/>
    </style:page-layout>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="pm1"/>
  </office:master-styles>
</office:document-styles>`
  );

  const bodyNodesXml = blocks
    .map((block, bIdx) => {
      if (block.type === 'heading') {
        const styleName = block.align === 'center' ? 'hCenter' : block.level === 1 ? 'h1Style' : 'h2Style';
        return `<text:h text:style-name="${styleName}" text:outline-level="${block.level}">${escapeXml(block.text)}</text:h>`;
      }
      if (block.type === 'paragraph') {
        const pStyle = block.align === 'center' ? 'pCenter' : block.ltr ? 'pLtr' : 'pRtl';
        const inner = block.runs
          .map((run) => {
            if (run.text === '\n') return '<text:line-break/>';
            if (run.bold) return `<text:span text:style-name="tBold">${escapeXml(run.text)}</text:span>`;
            if (run.italic) return `<text:span text:style-name="tItalic">${escapeXml(run.text)}</text:span>`;
            return escapeXml(run.text);
          })
          .join('');
        return `<text:p text:style-name="${pStyle}">${inner}</text:p>`;
      }
      if (block.type === 'list_item') {
        const prefix = block.ordered ? '• ' : '• ';
        return `<text:p text:style-name="pList">${prefix}${escapeXml(block.text)}</text:p>`;
      }
      if (block.type === 'table') {
        const maxCols = Math.max(
          1,
          ...block.rows.map((r) => r.cells.reduce((acc, c) => acc + Math.max(1, c.colSpan || 1), 0))
        );
        const colDefs = `<table:table-column table:number-columns-repeated="${maxCols}"/>`;
        const rowsXml = block.rows
          .map((r) => {
            const cStyle = r.isHeader ? 'tcHead' : 'tcBody';
            const pStyle = r.isHeader ? 'pCenterWhite' : 'pCell';
            const cellsXml = r.cells
              .map((c) => {
                const spanAttr = c.colSpan && c.colSpan > 1 ? ` table:number-columns-spanned="${c.colSpan}"` : '';
                return `<table:table-cell table:style-name="${cStyle}" office:value-type="string"${spanAttr}><text:p text:style-name="${pStyle}">${escapeXml(c.text)}</text:p></table:table-cell>`;
              })
              .join('');
            return `<table:table-row>${cellsXml}</table:table-row>`;
          })
          .join('');
        return `<table:table table:name="Tbl_${bIdx + 1}" table:style-name="tRtl">${colDefs}${rowsXml}</table:table><text:p text:style-name="pRtl"/>`;
      }
      return '';
    })
    .join('');

  zip.file(
    'content.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="h1Style" style:family="paragraph">
      <style:paragraph-properties fo:text-align="right" style:writing-mode="rl-tb" fo:margin-top="0.25cm" fo:margin-bottom="0.15cm"/>
      <style:text-properties fo:font-size="14pt" fo:font-weight="bold" fo:color="#102A43"/>
    </style:style>
    <style:style style:name="h2Style" style:family="paragraph">
      <style:paragraph-properties fo:text-align="right" style:writing-mode="rl-tb" fo:margin-top="0.2cm" fo:margin-bottom="0.12cm"/>
      <style:text-properties fo:font-size="12pt" fo:font-weight="bold" fo:color="#0F766E"/>
    </style:style>
    <style:style style:name="hCenter" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" style:writing-mode="rl-tb" fo:margin-top="0.2cm" fo:margin-bottom="0.15cm"/>
      <style:text-properties fo:font-size="13pt" fo:font-weight="bold" fo:color="#102A43"/>
    </style:style>
    <style:style style:name="pRtl" style:family="paragraph">
      <style:paragraph-properties fo:text-align="right" style:writing-mode="rl-tb" fo:margin-bottom="0.12cm"/>
      <style:text-properties fo:font-size="11pt" fo:color="#102A43"/>
    </style:style>
    <style:style style:name="pCenter" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" style:writing-mode="rl-tb" fo:margin-bottom="0.12cm"/>
      <style:text-properties fo:font-size="11pt" fo:color="#102A43"/>
    </style:style>
    <style:style style:name="pCenterWhite" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" style:writing-mode="rl-tb"/>
      <style:text-properties fo:font-size="10pt" fo:font-weight="bold" fo:color="#FFFFFF"/>
    </style:style>
    <style:style style:name="pCell" style:family="paragraph">
      <style:paragraph-properties fo:text-align="right" style:writing-mode="rl-tb"/>
      <style:text-properties fo:font-size="10pt" fo:color="#102A43"/>
    </style:style>
    <style:style style:name="pLtr" style:family="paragraph">
      <style:paragraph-properties fo:text-align="left" style:writing-mode="lr-tb" fo:margin-bottom="0.12cm"/>
      <style:text-properties fo:font-size="11pt" fo:color="#102A43"/>
    </style:style>
    <style:style style:name="pList" style:family="paragraph">
      <style:paragraph-properties fo:text-align="right" style:writing-mode="rl-tb" fo:margin-right="0.4cm" fo:margin-bottom="0.08cm"/>
      <style:text-properties fo:font-size="11pt" fo:color="#102A43"/>
    </style:style>
    <style:style style:name="tBold" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
    <style:style style:name="tItalic" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>
    <style:style style:name="tRtl" style:family="table">
      <style:table-properties style:width="100%" table:align="margins" style:writing-mode="rl-tb"/>
    </style:style>
    <style:style style:name="tcHead" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#102A43" fo:border="0.5pt solid #1E293B" fo:padding="0.14cm" style:vertical-align="middle"/>
    </style:style>
    <style:style style:name="tcBody" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#FFFFFF" fo:border="0.5pt solid #1E293B" fo:padding="0.12cm" style:vertical-align="middle"/>
    </style:style>
  </office:automatic-styles>
  <office:body>
    <office:text>${bodyNodesXml}</office:text>
  </office:body>
</office:document-content>`
  );

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.oasis.opendocument.text',
  });
  saveAs(blob, `${sanitizeFilename(filenameBase)}.odt`);
}

export async function exportDomElementOdt(
  filenameBase: string,
  title: string,
  rootElement: HTMLElement,
  landscape = false
): Promise<void> {
  const blocks = extractStructuredBlocksFromDom(rootElement);
  await exportStructuredBlocksOdt(filenameBase, title, blocks, landscape);
}

/* ==================== 5. Domain Workbook Helpers (.xlsx / .ods) ==================== */
export type ExcelOrOdsFormat = 'xlsx' | 'ods';

export async function exportBeneficiariesWorkbook(
  beneficiaries: Beneficiary[],
  format: ExcelOrOdsFormat
): Promise<void> {
  const headers = [
    'ر.ت',
    'الاسم الكامل',
    'الجنس',
    'السن',
    'تاريخ الازدياد',
    'رمز الإعاقة',
    'نوع الإعاقة',
    'درجة الإعاقة',
    'التشخيص الدقيق',
    'اسم ولي الأمر',
    'البطاقة الوطنية (CIN)',
    'الهاتف',
    'العنوان',
    ...SERVICE_DEFINITIONS.map((s) => s.labelAr),
    'تاريخ التسجيل',
  ];

  const rows = beneficiaries.map((b, idx) => [
    idx + 1,
    b.fullName,
    b.gender,
    b.age,
    b.birthDate || '—',
    b.disabilityType,
    DISABILITY_TYPE_LABELS[b.disabilityType]?.ar || b.disabilityType,
    b.disabilitySeverity,
    b.diagnosis || '—',
    b.guardianName,
    b.guardianCin,
    b.guardianPhone || '—',
    b.address || '—',
    ...SERVICE_DEFINITIONS.map((s) => (b.services[s.key] ? 'نعم' : 'لا')),
    b.enrollmentDate || '—',
  ]);

  const sheets: SpreadsheetSheetSpec[] = [
    { name: 'لائحة المستفيدين', headers, rows },
    {
      name: 'ملخص حسب الإعاقة',
      headers: ['الرمز', 'نوع الإعاقة', 'المجموع', 'الإناث', 'الذكور'],
      rows: (['A', 'I', 'SP', 'T', 'Dys', 'H'] as const).map((code) => {
        const list = beneficiaries.filter((b) => b.disabilityType === code);
        return [
          code,
          DISABILITY_TYPE_LABELS[code].ar,
          list.length,
          list.filter((b) => b.gender === 'أنثى').length,
          list.filter((b) => b.gender === 'ذكر').length,
        ];
      }),
    },
  ];

  const dateStamp = new Date().toISOString().slice(0, 10);
  const name = `لائحة_المستفيدين_${dateStamp}`;
  if (format === 'xlsx') {
    await exportWorkbookXlsx(name, sheets);
  } else {
    await exportSpreadsheetOds(name, sheets);
  }
}

export async function exportStaffWorkbook(
  staff: MedicalStaff[],
  format: ExcelOrOdsFormat
): Promise<void> {
  const headers = [
    'ر.ت',
    'الاسم الكامل',
    'الفئة',
    'مجال التخصص',
    'رقم البطاقة الوطنية (CIN)',
    'الشهادة / الدبلوم',
    'سنوات التجربة',
    'الهاتف',
    'نوع العقد',
    'مصرح CNSS',
    'سبب عدم التصريح',
    ...WORK_DAYS.map((d) => `${d.label} (ص/ز)`),
  ];

  const rows = staff.map((s, idx) => [
    idx + 1,
    s.fullName,
    s.staffCategory,
    s.specialty,
    s.cin,
    s.diploma || '—',
    s.experienceYears,
    s.phone || '—',
    s.contractType,
    s.cnssDeclared ? 'نعم' : 'لا',
    s.cnssDeclared ? '—' : s.cnssReason || '—',
    ...WORK_DAYS.map((d) => {
      const slot = s.schedule[d.key];
      if (slot?.morning && slot?.evening) return 'صباح + زوال';
      if (slot?.morning) return 'صباحاً';
      if (slot?.evening) return 'زوالاً';
      return '—';
    }),
  ]);

  const dateStamp = new Date().toISOString().slice(0, 10);
  const name = `لائحة_الأطر_والموظفين_${dateStamp}`;
  const sheets: SpreadsheetSheetSpec[] = [{ name: 'الأطر والموارد البشرية', headers, rows }];
  if (format === 'xlsx') {
    await exportWorkbookXlsx(name, sheets);
  } else {
    await exportSpreadsheetOds(name, sheets);
  }
}

export async function exportAttendanceWorkbook(
  records: AttendanceRecord[],
  summaryRows: Array<{
    name: string;
    group: string;
    category: string;
    present: number;
    absent: number;
    excused: number;
    late: number;
    leave: number;
    ratePct: string;
  }>,
  beneficiaries: Beneficiary[],
  staff: MedicalStaff[],
  format: ExcelOrOdsFormat,
  filenamePrefix = 'سجل_الغياب_والإحصائيات'
): Promise<void> {
  const benMap = new Map(beneficiaries.map((b) => [b.id, b]));
  const staffMap = new Map(staff.map((s) => [s.id, s]));

  const summarySheet: SpreadsheetSheetSpec = {
    name: 'ملخص المواظبة',
    headers: ['الاسم الكامل', 'المجموعة', 'الفئة', 'حاضر', 'غائب', 'مبرر', 'متأخر', 'رخصة', 'نسبة الحضور'],
    rows: summaryRows.map((r) => [
      r.name,
      r.group,
      r.category,
      r.present,
      r.absent,
      r.excused,
      r.late,
      r.leave,
      r.ratePct,
    ]),
  };

  const detailSheet: SpreadsheetSheetSpec = {
    name: 'السجل التفصيلي',
    headers: [
      'التاريخ',
      'الفترة',
      'الفضاء',
      'الفئة الفرعية',
      'الاسم الكامل',
      'الحالة',
      'وقت الوصول',
      'وقت المغادرة',
      'المبرر',
      'ملاحظات',
      'المسجِّل',
    ],
    rows: records.map((r) => {
      const isBen = r.personType === 'beneficiary';
      const ben = isBen ? benMap.get(r.personId) : undefined;
      const st = !isBen ? staffMap.get(r.personId) : undefined;
      return [
        r.date,
        r.period === 'morning' ? 'صباحاً' : 'زوالاً',
        isBen ? 'المستفيدون' : 'الأطر والعاملات والإدارة',
        isBen ? 'مستفيد' : st?.staffCategory ?? 'أطر وموظفون',
        isBen ? ben?.fullName ?? `#${r.personId}` : st?.fullName ?? `#${r.personId}`,
        ATTENDANCE_STATUS_META[r.status]?.label ?? r.status,
        r.arrivalTime || '—',
        r.departureTime || '—',
        r.reason || '—',
        r.notes || '—',
        r.recordedBy || '—',
      ];
    }),
  };

  const dateStamp = new Date().toISOString().slice(0, 10);
  const fullName = `${filenamePrefix}_${dateStamp}`;
  const sheets = [summarySheet, detailSheet];
  if (format === 'xlsx') {
    await exportWorkbookXlsx(fullName, sheets);
  } else {
    await exportSpreadsheetOds(fullName, sheets);
  }
}

export async function exportFinancialWorkbook(
  receipts: FinancialReceipt[],
  settings: AssociationSettings,
  format: ExcelOrOdsFormat
): Promise<void> {
  const suppliers = receipts.filter((r) => r.receiptType === 'supplier');
  const indemnities = receipts.filter((r) => r.receiptType === 'staff_indemnity');

  const sheets: SpreadsheetSheetSpec[] = [
    {
      name: 'توصيلات المزودين',
      headers: ['رقم التوصيل', 'المزود / المستفيد', 'CIN / IF', 'المبلغ (د.م)', 'الغرض', 'الشيك / البنك', 'التاريخ', 'المدينة'],
      rows: suppliers.map((r) => [
        r.receiptNumber,
        r.beneficiaryName,
        r.identifier,
        r.amount,
        r.purpose,
        r.checkNumber ? `${r.checkNumber} (${r.bankName})` : r.bankName || 'نقداً',
        r.receiptDate,
        r.city || settings.city,
      ]),
    },
    {
      name: 'إشهادات تعويضات الأطر',
      headers: ['رقم الإشهاد', 'الإطار', 'CIN', 'المهمة', 'الأشهر', 'المبلغ (د.م)', 'التاريخ'],
      rows: indemnities.map((r) => [
        r.receiptNumber,
        r.beneficiaryName,
        r.identifier,
        r.staffRole || r.purpose,
        r.monthsCovered || '—',
        r.amount,
        r.receiptDate,
      ]),
    },
  ];

  const dateStamp = new Date().toISOString().slice(0, 10);
  const name = `السجل_المالي_والتوصيلات_${dateStamp}`;
  if (format === 'xlsx') {
    await exportWorkbookXlsx(name, sheets);
  } else {
    await exportSpreadsheetOds(name, sheets);
  }
}

export async function exportAssessmentsWorkbook(
  assessments: SkillAssessment[],
  projects: IndividualProject[],
  plans: WeeklyPlan[],
  beneficiaries: Beneficiary[],
  format: ExcelOrOdsFormat
): Promise<void> {
  const benMap = new Map(beneficiaries.map((b) => [b.id, b]));
  const domainHeaders = SKILL_ASSESSMENT_DOMAINS.map((d) => `${d.title} (مكتسب/${d.items.length})`);

  const assessSheet: SpreadsheetSheetSpec = {
    name: 'تقييم المهارات',
    headers: [
      'الطفل(ة)',
      'السن',
      'الجنس',
      'التشخيص',
      'اسم المربية',
      'المعِدّ',
      'تاريخ التقييم',
      ...domainHeaders,
      'ملاحظات عامة',
    ],
    rows: assessments.map((a) => [
      a.childName,
      a.age,
      a.gender,
      a.diagnosis || '—',
      a.educatorName || '—',
      a.assessorName || '—',
      a.assessmentDate,
      ...SKILL_ASSESSMENT_DOMAINS.map((d) => {
        const passed = d.items.filter((it) => a.entries[it.id]?.status === 'pass').length;
        return `${passed}/${d.items.length}`;
      }),
      a.generalNotes || '—',
    ]),
  };

  const projSheet: SpreadsheetSheetSpec = {
    name: 'المشاريع الفردية',
    headers: [
      'الطفل(ة)',
      'الموسم الدراسي',
      'مجال التمدرس',
      'توصيف الإعاقة',
      'التعلمات الدراسية',
      'التعلمات الاجتماعية',
      'التواصل والتفاعل',
      'المهارات الحركية',
      'التعلمات المهنية',
      'ساعات الدمج',
      'الامتحان الإشهادي',
    ],
    rows: projects.map((p) => [
      benMap.get(p.beneficiaryId)?.fullName || `#${p.beneficiaryId}`,
      p.schoolYear,
      p.spaceOfSchooling === 'specialized' ? 'مؤسسة متخصصة' : 'مؤسسة تعليمية دامجة',
      p.disabilityDescription || '—',
      p.objEducation || '—',
      p.objSocial || '—',
      p.objCommunication || '—',
      p.objMotor || '—',
      p.objVocational || '—',
      p.inclusionHoursPerWeek || '—',
      p.certExamCandidate || '—',
    ]),
  };

  const planSheet: SpreadsheetSheetSpec = {
    name: 'التخطيط الأسبوعي',
    headers: ['الأسبوع', 'الفترة', 'التخصص', 'الأخصائي(ة)', 'اليوم', 'الحصة / المحور', 'الأهداف'],
    rows: plans.flatMap((pl) =>
      pl.rows.map((r) => [
        pl.weekNumber,
        `${pl.startDate} -> ${pl.endDate}`,
        pl.specialty,
        pl.specialistName,
        r.dayLabel,
        r.session || '—',
        r.objectives || '—',
      ])
    ),
  };

  const dateStamp = new Date().toISOString().slice(0, 10);
  const name = `الجوانب_التربوية_${dateStamp}`;
  const sheets = [assessSheet, projSheet, planSheet];
  if (format === 'xlsx') {
    await exportWorkbookXlsx(name, sheets);
  } else {
    await exportSpreadsheetOds(name, sheets);
  }
}
