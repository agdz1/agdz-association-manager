import { toCanvas } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { sanitizeFilename } from './officeExport';

export interface PdfExportOptions {
  landscape?: boolean;
  singlePage?: boolean;
  title?: string;
}

const A4_PORTRAIT_MM = { width: 210, height: 297, marginX: 8, marginY: 8 };
const A4_LANDSCAPE_MM = { width: 297, height: 210, marginX: 7, marginY: 7 };

async function urlToDataUrl(url: string): Promise<string | null> {
  if (!url || url.startsWith('data:') || url.startsWith('blob:')) {
    if (url.startsWith('data:')) return url;
  }
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function inlineImagesInClone(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src') || img.src;
      if (!src) return;
      if (!src.startsWith('data:')) {
        const dataUrl = await urlToDataUrl(src);
        if (dataUrl) {
          img.setAttribute('src', dataUrl);
        } else {
          // Hide unreachable external image instead of tainting the export canvas
          img.style.display = 'none';
          return;
        }
      }
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {});
      }
    })
  );
}

function freezeFormFieldsInClone(originalRoot: HTMLElement, clonedRoot: HTMLElement): void {
  const origInputs = Array.from(originalRoot.querySelectorAll('input, textarea, select'));
  const cloneInputs = Array.from(clonedRoot.querySelectorAll('input, textarea, select'));

  cloneInputs.forEach((cloneField, idx) => {
    const origField = origInputs[idx];
    let displayText = '';
    if (origField instanceof HTMLInputElement) {
      if (origField.type === 'checkbox' || origField.type === 'radio') {
        displayText = origField.checked ? '☑' : '☐';
      } else {
        displayText = origField.value || origField.placeholder || '';
      }
    } else if (origField instanceof HTMLTextAreaElement) {
      displayText = origField.value || origField.placeholder || '';
    } else if (origField instanceof HTMLSelectElement) {
      displayText = origField.options[origField.selectedIndex]?.text || origField.value || '';
    }

    const span = document.createElement('span');
    span.textContent = displayText;
    span.style.whiteSpace = origField instanceof HTMLTextAreaElement ? 'pre-wrap' : 'normal';
    span.style.fontWeight = 'inherit';
    span.style.color = 'inherit';
    cloneField.replaceWith(span);
  });
}

function normalizeArabicTypographyForPdf(root: HTMLElement): void {
  root.setAttribute('dir', 'rtl');
  root.style.letterSpacing = '0px';
  root.style.wordSpacing = 'normal';
  root.style.fontKerning = 'normal';
  root.style.fontVariantLigatures = 'normal';
  root.style.textRendering = 'optimizeLegibility';

  const all = Array.from(root.querySelectorAll<HTMLElement>('*'));
  for (const el of all) {
    if (el.classList.contains('no-print')) {
      el.remove();
      continue;
    }

    el.removeAttribute('contenteditable');
    el.classList.remove('editable-sheet-active');

    const cs = window.getComputedStyle(el);
    // Non-zero letter-spacing on Arabic breaks ligatures and causes overlapping glyphs
    if (cs.letterSpacing && cs.letterSpacing !== '0px' && cs.letterSpacing !== 'normal') {
      el.style.letterSpacing = '0px';
    }
    el.style.fontVariantLigatures = 'normal';
    el.style.fontKerning = 'normal';

    // Prevent Amiri/Cairo tall ascenders & diacritics from colliding vertically
    const fontSizePx = parseFloat(cs.fontSize);
    const lineHeightPx = parseFloat(cs.lineHeight);
    if (Number.isFinite(fontSizePx) && fontSizePx > 0) {
      if (Number.isFinite(lineHeightPx) && lineHeightPx < fontSizePx * 1.42) {
        el.style.lineHeight = `${Math.ceil(fontSizePx * 1.5)}px`;
      }
    }
  }
}

function computeSafePageSlices(
  sheetClone: HTMLElement,
  pageHeightCssPx: number
): Array<{ startY: number; endY: number }> {
  const totalHeight = Math.max(1, Math.ceil(sheetClone.scrollHeight));
  if (totalHeight <= pageHeightCssPx + 12) {
    return [{ startY: 0, endY: totalHeight }];
  }

  const rootRect = sheetClone.getBoundingClientRect();
  const candidates = new Set<number>([0, totalHeight]);

  // Prefer breaking cleanly right before rows, sections, headings, or paragraphs
  const blockEls = Array.from(
    sheetClone.querySelectorAll<HTMLElement>(
      'tr, section, .avoid-break, .official-signatures, h1, h2, h3, h4, p, li'
    )
  );
  for (const el of blockEls) {
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) continue;
    const top = Math.floor(rect.top - rootRect.top);
    if (top > 8 && top < totalHeight - 8) {
      candidates.add(top);
    }
  }

  const sortedPoints = Array.from(candidates).sort((a, b) => a - b);
  const slices: Array<{ startY: number; endY: number }> = [];
  let startY = 0;

  while (startY < totalHeight - 2) {
    const maxEndY = startY + pageHeightCssPx;
    if (maxEndY >= totalHeight - 6) {
      slices.push({ startY, endY: totalHeight });
      break;
    }

    const minAcceptable = startY + Math.floor(pageHeightCssPx * 0.45);
    let chosenEnd = maxEndY;
    for (let i = sortedPoints.length - 1; i >= 0; i--) {
      const pt = sortedPoints[i];
      if (pt <= maxEndY && pt >= minAcceptable) {
        chosenEnd = pt;
        break;
      }
    }

    if (chosenEnd <= startY + 20) {
      chosenEnd = Math.min(totalHeight, maxEndY);
    }
    slices.push({ startY, endY: chosenEnd });
    startY = chosenEnd;
  }

  return slices.length > 0 ? slices : [{ startY: 0, endY: totalHeight }];
}

async function renderSheetToCanvas(sheetClone: HTMLElement, widthPx: number, heightPx: number): Promise<HTMLCanvasElement> {
  const baseOptions = {
    width: widthPx,
    height: heightPx,
    pixelRatio: 2,
    backgroundColor: '#FFFFFF',
    cacheBust: false,
    style: {
      margin: '0',
      boxShadow: 'none',
      border: 'none',
    },
  };

  try {
    return await toCanvas(sheetClone, baseOptions);
  } catch {
    // Fallback if offline or external webfont CORS fails: preserve native Arabic system rendering without errors
    return await toCanvas(sheetClone, {
      ...baseOptions,
      skipFonts: true,
    });
  }
}

export async function exportDomElementPdf(
  filenameBase: string,
  rootElement: HTMLElement,
  options: PdfExportOptions = {}
): Promise<void> {
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const nestedSheets = Array.from(
    rootElement.querySelectorAll<HTMLElement>('.a4-sheet, .a4-sheet-landscape')
  );
  const sheetNodes =
    rootElement.classList.contains('a4-sheet') || rootElement.classList.contains('a4-sheet-landscape')
      ? [rootElement]
      : nestedSheets.length > 0
      ? nestedSheets
      : [rootElement];

  const firstIsLandscape =
    options.landscape ?? sheetNodes[0]?.classList.contains('a4-sheet-landscape') ?? false;

  const pdf = new jsPDF({
    orientation: firstIsLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  if (options.title) {
    pdf.setProperties({ title: options.title });
  }

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-24000px';
  host.style.top = '0';
  host.style.zIndex = '-1';
  host.style.pointerEvents = 'none';
  host.style.background = '#FFFFFF';
  host.setAttribute('dir', 'rtl');
  document.body.appendChild(host);

  let isFirstPdfPage = true;

  try {
    for (const origSheet of sheetNodes) {
      const isLandscape =
        options.landscape ?? origSheet.classList.contains('a4-sheet-landscape');
      const isSinglePage =
        options.singlePage ?? origSheet.classList.contains('a4-sheet-single');
      const spec = isLandscape ? A4_LANDSCAPE_MM : A4_PORTRAIT_MM;
      const printableW = spec.width - spec.marginX * 2;
      const printableH = spec.height - spec.marginY * 2;

      const sheetCssWidth = isLandscape ? 1123 : 794;
      const pageHeightCssPx = Math.floor(sheetCssWidth * (printableH / printableW));

      const clone = origSheet.cloneNode(true) as HTMLElement;
      clone.style.width = `${sheetCssWidth}px`;
      clone.style.minHeight = '0px';
      clone.style.height = 'auto';
      clone.style.margin = '0';
      clone.style.padding = isLandscape ? '16px 20px' : isSinglePage ? '14px 22px' : '22px 26px';
      clone.style.border = 'none';
      clone.style.boxShadow = 'none';
      clone.style.background = '#FFFFFF';
      clone.style.overflow = 'visible';

      host.innerHTML = '';
      host.style.width = `${sheetCssWidth}px`;
      host.appendChild(clone);

      freezeFormFieldsInClone(origSheet, clone);
      normalizeArabicTypographyForPdf(clone);
      await inlineImagesInClone(clone);

      // Allow layout to settle after typography normalization
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

      const totalCssHeight = Math.max(
        1,
        Math.ceil(Math.max(clone.scrollHeight, clone.getBoundingClientRect().height))
      );
      const slices = isSinglePage
        ? [{ startY: 0, endY: totalCssHeight }]
        : computeSafePageSlices(clone, pageHeightCssPx);
      const fullCanvas = await renderSheetToCanvas(clone, sheetCssWidth, totalCssHeight);

      const scaleY = fullCanvas.height / totalCssHeight;

      for (const slice of slices) {
        const srcY = Math.max(0, Math.floor(slice.startY * scaleY));
        const srcEndY = Math.min(fullCanvas.height, Math.ceil(slice.endY * scaleY));
        const srcH = Math.max(1, srcEndY - srcY);

        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = fullCanvas.width;
        pageCanvas.height = srcH;

        const ctx = pageCanvas.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        ctx.drawImage(fullCanvas, 0, srcY, fullCanvas.width, srcH, 0, 0, fullCanvas.width, srcH);

        const imgData = pageCanvas.toDataURL('image/png');
        const sliceCssH = srcH / scaleY;
        const renderedHmm = (sliceCssH * printableW) / sheetCssWidth;

        let targetWmm = printableW;
        let targetHmm = renderedHmm;
        let offsetX = spec.marginX;

        if (isSinglePage && renderedHmm > printableH) {
          const shrink = printableH / renderedHmm;
          targetWmm = printableW * shrink;
          targetHmm = printableH;
          offsetX = spec.marginX + (printableW - targetWmm) / 2;
        } else {
          targetHmm = Math.min(printableH, renderedHmm);
        }

        if (!isFirstPdfPage) {
          pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
        }
        isFirstPdfPage = false;

        pdf.addImage(imgData, 'PNG', offsetX, spec.marginY, targetWmm, targetHmm, undefined, 'FAST');
      }
    }

    const dateStamp = new Date().toISOString().slice(0, 10);
    pdf.save(`${sanitizeFilename(filenameBase)}_${dateStamp}.pdf`);
  } finally {
    host.remove();
  }
}

export async function exportActivePrintContainerPdf(
  filenameBase: string,
  options: PdfExportOptions = {}
): Promise<void> {
  const containers = Array.from(document.querySelectorAll<HTMLElement>('.print-only-container'));
  const visibleContainer =
    containers.find((c) => c.offsetParent !== null || c.getClientRects().length > 0) ??
    containers[0];

  if (visibleContainer) {
    await exportDomElementPdf(filenameBase, visibleContainer, options);
    return;
  }

  const sheets = Array.from(document.querySelectorAll<HTMLElement>('.a4-sheet, .a4-sheet-landscape'));
  const visibleSheet =
    sheets.find((s) => s.offsetParent !== null || s.getClientRects().length > 0) ?? sheets[0];

  if (!visibleSheet) {
    throw new Error('لا توجد ورقة قابلة للتصدير حالياً.');
  }

  await exportDomElementPdf(filenameBase, visibleSheet, options);
}
