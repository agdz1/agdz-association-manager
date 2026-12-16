import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageBreak,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import {
  DISABILITY_TYPE_LABELS,
  OFFICIAL_DISABILITY_CODES,
  SERVICE_DEFINITIONS,
  SKILL_ASSESSMENT_DOMAINS,
  WORK_DAYS,
  type AssociationSettings,
  type AttendanceRecord,
  type Beneficiary,
  type FinancialReceipt,
  type FollowUpLog,
  type IndividualProject,
  type LiteraryReport,
  type MedicalStaff,
  type PeriodicReport,
  type SkillAssessment,
  type VisitMinute,
  type WeeklyPlan,
} from '../types';
import { computePercentage, formatDateAr, formatMoney } from './tafqeet';
import { extractStructuredBlocksFromDom, sanitizeFilename, type StructuredDocBlock } from './officeExport';

const BORDER_THIN = { style: BorderStyle.SINGLE, size: 6, color: '1E293B' };
const BORDER_NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const CELL_BORDERS = { top: BORDER_THIN, bottom: BORDER_THIN, left: BORDER_THIN, right: BORDER_THIN };
const NO_BORDERS = { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE };

function p(
  text: string,
  options: {
    bold?: boolean;
    size?: number;
    color?: string;
    alignment?: (typeof AlignmentType)[keyof typeof AlignmentType];
    spaceBefore?: number;
    spaceAfter?: number;
    rtl?: boolean;
  } = {}
): Paragraph {
  const rtl = options.rtl !== false;
  return new Paragraph({
    alignment: options.alignment ?? AlignmentType.RIGHT,
    bidirectional: rtl,
    spacing: { before: options.spaceBefore ?? 40, after: options.spaceAfter ?? 40 },
    children: [
      new TextRun({
        text,
        bold: options.bold ?? false,
        size: options.size ?? 22,
        color: options.color ?? '111827',
        font: 'Cairo',
        rightToLeft: rtl,
      }),
    ],
  });
}

function cell(
  text: string,
  options: {
    bold?: boolean;
    size?: number;
    fill?: string;
    color?: string;
    alignment?: (typeof AlignmentType)[keyof typeof AlignmentType];
    columnSpan?: number;
    rowSpan?: number;
    widthPercent?: number;
    rtl?: boolean;
    borders?: typeof CELL_BORDERS;
  } = {}
): TableCell {
  return new TableCell({
    columnSpan: options.columnSpan,
    rowSpan: options.rowSpan,
    borders: options.borders ?? CELL_BORDERS,
    width: options.widthPercent ? { size: options.widthPercent, type: WidthType.PERCENTAGE } : undefined,
    shading: options.fill ? { fill: options.fill, type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: { top: 75, bottom: 75, left: 75, right: 75 },
    children: [
      p(text, {
        bold: options.bold,
        size: options.size ?? 18,
        color: options.color,
        alignment: options.alignment ?? AlignmentType.CENTER,
        spaceBefore: 10,
        spaceAfter: 10,
        rtl: options.rtl,
      }),
    ],
  });
}

function buildLetterhead(settings: AssociationSettings): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    visuallyRightToLeft: true,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: { top: BORDER_NONE, right: BORDER_NONE, left: BORDER_NONE, bottom: { style: BorderStyle.SINGLE, size: 12, color: '102A43' } },
            margins: { bottom: 90 },
            children: [
              p(settings.associationNameAr, { bold: true, size: 22, color: '102A43', alignment: AlignmentType.RIGHT }),
              p(settings.centerNameAr, { bold: true, size: 19, color: '0F766E', alignment: AlignmentType.RIGHT }),
              p(`${settings.city} - ${settings.province} | الموسم الدراسي: ${settings.schoolYear}`, { size: 17, color: '475569', alignment: AlignmentType.RIGHT }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: { top: BORDER_NONE, right: BORDER_NONE, left: BORDER_NONE, bottom: { style: BorderStyle.SINGLE, size: 12, color: '102A43' } },
            margins: { bottom: 90 },
            children: [
              p(settings.associationNameFr, { bold: true, size: 17, color: '102A43', alignment: AlignmentType.LEFT, rtl: false }),
              p(settings.centerNameFr, { size: 16, color: '0F766E', alignment: AlignmentType.LEFT, rtl: false }),
              p(`Année scolaire: ${settings.schoolYear}`, { size: 15, color: '475569', alignment: AlignmentType.LEFT, rtl: false }),
            ],
          }),
        ],
      }),
    ],
  });
}

function buildSignatureRow(labels: string[]): Table {
  const widthPct = Math.floor(100 / labels.length);
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    visuallyRightToLeft: true,
    rows: [
      new TableRow({
        children: labels.map(
          (label) =>
            new TableCell({
              width: { size: widthPct, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              margins: { top: 180, bottom: 100, left: 60, right: 60 },
              children: [
                p(label, { bold: true, size: 18, alignment: AlignmentType.CENTER, color: '102A43' }),
                p(' ', { size: 18, spaceBefore: 320, spaceAfter: 60 }),
                p('.....................', { size: 16, alignment: AlignmentType.CENTER, color: '94A3B8', rtl: false }),
              ],
            })
        ),
      }),
    ],
  });
}

async function saveDocx(doc: Document, filename: string): Promise<void> {
  const blob = await Packer.toBlob(doc);
  const rawBase = filename.toLowerCase().endsWith('.docx') ? filename.slice(0, -5) : filename;
  saveAs(blob, `${sanitizeFilename(rawBase)}.docx`);
}

/* ==================== 1. لائحة المستفيدين والخدمات (برنامج A / B / C) ==================== */
export async function exportModel7Docx(
  settings: AssociationSettings,
  beneficiaries: Beneficiary[],
  monthLabel: string,
  year: string,
  variant: '7' | '7a' | '7b' = '7',
  staff: MedicalStaff[] = [],
  hasResourceRoom: 'نعم' | 'لا' = 'نعم'
): Promise<void> {
  const total = beneficiaries.length;
  const females = beneficiaries.filter((b) => b.gender === 'أنثى').length;
  const femalePct = computePercentage(females, total);

  const variantTitle =
    variant === '7'
      ? 'اللائحة الاسمية — دعم برنامج الخدمات التربوية والتأهيلية والتكوينية والعلاجية الوظيفية داخل المؤسسة المتخصصة'
      : variant === '7a'
      ? 'اللائحة الاسمية — برنامج خدمات دعم الإدماج المدرسي داخل المؤسسات التعليمية العمومية'
      : 'اللائحة الاسمية — برنامج الخدمات العلاجية الوظيفية التكميلية داخل المؤسسة المتخصصة';

  const header1 = new TableRow({
    tableHeader: true,
    children: [
      cell('رت', { bold: true, fill: '102A43', color: 'FFFFFF', size: 15, rowSpan: 2 }),
      cell('اسم المرشح المستفيد(ة)', { bold: true, fill: '102A43', color: 'FFFFFF', size: 15, rowSpan: 2 }),
      cell('السن', { bold: true, fill: '102A43', color: 'FFFFFF', size: 14, rowSpan: 2 }),
      cell('نوع الإعاقة', { bold: true, fill: '102A43', color: 'FFFFFF', size: 14, rowSpan: 2 }),
      cell('درجة الإعاقة (*)', { bold: true, fill: '1A3A5C', color: 'FFFFFF', size: 14, columnSpan: 3 }),
      cell('التربية الخاصة', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 14, rowSpan: 2 }),
      cell('العلاجات الشبه الطبية (X)', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 14, columnSpan: 4 }),
      cell('الدعم والمواكبة النفسية', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 13, rowSpan: 2 }),
      cell('التأهيل المهني', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 13, rowSpan: 2 }),
    ],
  });

  const header2 = new TableRow({
    children: [
      cell('عميقة', { bold: true, fill: 'E2E8F0', size: 13 }),
      cell('متوسطة', { bold: true, fill: 'E2E8F0', size: 13 }),
      cell('خفيفة', { bold: true, fill: 'E2E8F0', size: 13 }),
      cell('Ergo', { bold: true, fill: 'E6F4F1', size: 13, rtl: false }),
      cell('Ortho', { bold: true, fill: 'E6F4F1', size: 13, rtl: false }),
      cell('Kiné', { bold: true, fill: 'E6F4F1', size: 13, rtl: false }),
      cell('Psychmot', { bold: true, fill: 'E6F4F1', size: 13, rtl: false }),
    ],
  });

  const dataRows = beneficiaries.map(
    (b, idx) =>
      new TableRow({
        children: [
          cell(String(idx + 1), { size: 14, rtl: false }),
          cell(b.fullName, { size: 14, alignment: AlignmentType.RIGHT }),
          cell(String(b.age), { size: 14, rtl: false }),
          cell(b.disabilityType, { bold: true, size: 14, rtl: false }),
          cell(b.disabilitySeverity === 'عميقة' ? '*' : '', { bold: true, size: 15, rtl: false }),
          cell(b.disabilitySeverity === 'متوسطة' ? '*' : '', { bold: true, size: 15, rtl: false }),
          cell(b.disabilitySeverity === 'خفيفة' ? '*' : '', { bold: true, size: 15, rtl: false }),
          cell(b.services.specialEducation ? 'X' : '', { bold: true, size: 14, rtl: false }),
          cell(b.services.ergo ? 'X' : '', { bold: true, size: 14, rtl: false }),
          cell(b.services.ortho ? 'X' : '', { bold: true, size: 14, rtl: false }),
          cell(b.services.kine ? 'X' : '', { bold: true, size: 14, rtl: false }),
          cell(b.services.psychomot ? 'X' : '', { bold: true, size: 14, rtl: false }),
          cell(b.services.psychologicalSupport ? 'X' : '', { bold: true, size: 14, rtl: false }),
          cell(b.services.vocationalTraining ? 'X' : '', { bold: true, size: 14, rtl: false }),
        ],
      })
  );

  const totalsRow = new TableRow({
    children: [
      cell('المجموع', { bold: true, fill: 'E6F4F1', columnSpan: 4, size: 14 }),
      cell(String(beneficiaries.filter((b) => b.disabilitySeverity === 'عميقة').length), { bold: true, fill: 'E6F4F1', size: 14, rtl: false }),
      cell(String(beneficiaries.filter((b) => b.disabilitySeverity === 'متوسطة').length), { bold: true, fill: 'E6F4F1', size: 14, rtl: false }),
      cell(String(beneficiaries.filter((b) => b.disabilitySeverity === 'خفيفة').length), { bold: true, fill: 'E6F4F1', size: 14, rtl: false }),
      cell(String(beneficiaries.filter((b) => b.services.specialEducation).length), { bold: true, fill: 'E6F4F1', size: 14, rtl: false }),
      cell(String(beneficiaries.filter((b) => b.services.ergo).length), { bold: true, fill: 'E6F4F1', size: 14, rtl: false }),
      cell(String(beneficiaries.filter((b) => b.services.ortho).length), { bold: true, fill: 'E6F4F1', size: 14, rtl: false }),
      cell(String(beneficiaries.filter((b) => b.services.kine).length), { bold: true, fill: 'E6F4F1', size: 14, rtl: false }),
      cell(String(beneficiaries.filter((b) => b.services.psychomot).length), { bold: true, fill: 'E6F4F1', size: 14, rtl: false }),
      cell(String(beneficiaries.filter((b) => b.services.psychologicalSupport).length), { bold: true, fill: 'E6F4F1', size: 14, rtl: false }),
      cell(String(beneficiaries.filter((b) => b.services.vocationalTraining).length), { bold: true, fill: 'E6F4F1', size: 14, rtl: false }),
    ],
  });

  const findSpecialistCin = (keyword: string): string => {
    const found = staff.find((s) => s.specialty.includes(keyword) && s.cin?.trim());
    return found?.cin || '.........';
  };

  const signRow = new TableRow({
    children: [
      cell('توقيعات المختصين مع كتابة رقم البطاقة الوطنية للتعريف وعبارة "اطلعت على لائحة المستفيدين والخدمات المقترحة ووافقت".', {
        columnSpan: 7,
        size: 13,
        alignment: AlignmentType.RIGHT,
      }),
      cell(`توقيع\n${findSpecialistCin('التربية الخاصة')}`, { size: 13 }),
      cell(`توقيع\n${findSpecialistCin('العلاج الوظيفي')}`, { size: 13 }),
      cell(`توقيع\n${findSpecialistCin('تصحيح النطق')}`, { size: 13 }),
      cell(`توقيع\n${findSpecialistCin('الترويض الطبي')}`, { size: 13 }),
      cell(`توقيع\n${findSpecialistCin('نفسي حركي') !== '.........' ? findSpecialistCin('نفسي حركي') : findSpecialistCin('النفس')}`, { size: 13 }),
      cell(`توقيع\n${findSpecialistCin('الدعم')}`, { size: 13 }),
      cell(`رئيس(ة) الجمعية\n${settings.presidentName}`, { size: 13, bold: true }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { orientation: PageOrientation.LANDSCAPE },
            margin: { top: 400, bottom: 400, left: 400, right: 400 },
          },
        },
        children: [
          buildLetterhead(settings),
          p(variantTitle, { bold: true, size: 22, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 160, spaceAfter: 60 }),
          p(`شهر: ${monthLabel} ${year} · العدد الإجمالي للمستفيدين: ${total} · عدد المستفيدين الإناث: ${females} · النسبة المئوية (%) للإناث: ${femalePct}%`, {
            size: 18,
            color: '0F766E',
            alignment: AlignmentType.CENTER,
            spaceAfter: 120,
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: true,
            rows: [header1, header2, ...dataRows, totalsRow, signRow],
          }),
          ...(variant === '7a'
            ? [
                p(`مؤسسة تعليمية تتوفر على قاعات للموارد للتأهيل والدعم: ${hasResourceRoom}`, {
                  bold: true,
                  size: 16,
                  color: '102A43',
                  spaceBefore: 90,
                }),
              ]
            : []),
          p(OFFICIAL_DISABILITY_CODES.map((c) => DISABILITY_TYPE_LABELS[c].footnote).join(' · ') + ' · ضع علامة (X) أمام الخدمة وعلامة (*) في درجة الإعاقة.', {
            size: 14,
            color: '475569',
            spaceBefore: 100,
          }),
        ],
      },
    ],
  });

  await saveDocx(doc, `لائحة_المستفيدين_${variant}_${monthLabel}_${year}.docx`);
}

/* ==================== 2. إشهاد ولي الأمر والخدمات ==================== */
export async function exportModel19Docx(
  settings: AssociationSettings,
  beneficiaries: Beneficiary[],
  attestationDate: string
): Promise<void> {
  const children: Array<Paragraph | Table> = [];

  beneficiaries.forEach((b, index) => {
    if (index > 0) children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(buildLetterhead(settings));
    children.push(p('إشهاد إداري للاستفادة من الخدمات', { bold: true, size: 20, color: '475569', alignment: AlignmentType.RIGHT, spaceBefore: 120 }));
    children.push(p('إشهاد', { bold: true, size: 32, color: '102A43', alignment: AlignmentType.CENTER, spaceAfter: 180 }));
    children.push(p('أشهد أنا الموقع(ة) أسفله:', { bold: true, size: 22, spaceAfter: 60 }));
    children.push(p(`الاسم الكامل: ${b.guardianName}`, { size: 22, spaceAfter: 40 }));
    children.push(p(`ولي أمر الطفل(ة): ${b.fullName}`, { size: 22, spaceAfter: 40 }));
    children.push(p(`الحامل(ة) لبطاقة التعريف الوطنية: ${b.guardianCin}`, { size: 22, spaceAfter: 80 }));
    children.push(
      p(
        `أن ابني(تي) ي(ت)ستفيد من خدمات التمدرس برسم الموسم الدراسي ${settings.schoolYear} المقدمة في إطار صندوق دعم الحماية الاجتماعية والتماسك الاجتماعي من طرف:`,
        { size: 22, spaceAfter: 80 }
      )
    );
    children.push(p(`اسم الجمعية: ${settings.associationNameAr}`, { bold: true, size: 21, spaceAfter: 40 }));
    children.push(p(`اسم المركز / المؤسسة التعليمية: ${settings.centerNameAr}`, { bold: true, size: 21, spaceAfter: 140 }));
    children.push(p('الخدمات:', { bold: true, size: 22, spaceAfter: 80 }));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        visuallyRightToLeft: true,
        rows: [
          new TableRow({
            children: [
              cell('الخدمات', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 60 }),
              cell('نعم', { bold: true, fill: '0F766E', color: 'FFFFFF', widthPercent: 20 }),
              cell('لا', { bold: true, fill: '475569', color: 'FFFFFF', widthPercent: 20 }),
            ],
          }),
          ...SERVICE_DEFINITIONS.map(
            (s) =>
              new TableRow({
                children: [
                  cell(`${s.labelAr} (${s.officialFr})`, { alignment: AlignmentType.RIGHT, size: 20 }),
                  cell(b.services[s.key] ? 'X' : '', { bold: true, size: 22, rtl: false }),
                  cell(!b.services[s.key] ? 'X' : '', { bold: true, size: 22, rtl: false }),
                ],
              })
          ),
        ],
      })
    );
    children.push(p('(*) وضع علامة X بالخانة الصحيحة', { size: 18, color: '475569', spaceBefore: 80 }));
    children.push(p(`حرر بـ ${settings.city} في: ${formatDateAr(attestationDate)}`, { size: 20, alignment: AlignmentType.LEFT, spaceBefore: 160 }));
    children.push(
      buildSignatureRow([
        `توقيع ولي الأمر\n(مصادق عليه)\n${b.guardianName}`,
        `تأشير رئيسة الجمعية\n${settings.presidentName}`,
      ])
    );
  });

  const doc = new Document({
    sections: [{ properties: { page: { margin: { top: 550, bottom: 550, left: 650, right: 650 } } }, children }],
  });

  const fileName =
    beneficiaries.length === 1
      ? `إشهاد_${beneficiaries[0].fullName.replace(/\s+/g, '_')}.docx`
      : `إشهادات_جماعية_${beneficiaries.length}_أطفال.docx`;

  await saveDocx(doc, fileName);
}

/* ==================== 3. إشهاد مالي / تعويض إطار (ص 27) ==================== */
export async function exportFinancialReceiptDocx(
  settings: AssociationSettings,
  receipt: FinancialReceipt
): Promise<void> {
  const isStaff = receipt.receiptType === 'staff_indemnity';

  const bodyChildren: Array<Paragraph | Table> = isStaff
    ? [
        buildLetterhead(settings),
        p('إشهاد', { bold: true, size: 34, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 260, spaceAfter: 240 }),
        p('أنا الموقع(ة) أسفله:', { size: 24, spaceAfter: 80 }),
        p(`السيد(ة): ${receipt.beneficiaryName}`, { bold: true, size: 24, spaceAfter: 60 }),
        p(`الحامل(ة) لبطاقة التعريف الوطنية رقم: ${receipt.identifier}`, { bold: true, size: 24, spaceAfter: 120 }),
        p(
          `أشهد أنني تسلمت من: ${settings.associationNameAr} مبلغ ${formatMoney(receipt.amount)} درهم (${receipt.amountInWords}) كتعويض لي عن أشهر: ${receipt.monthsCovered || receipt.purpose} لسنة ${receipt.receiptDate.slice(0, 4)} من دعم برنامج تحسين ظروف تمدرس الأطفال في وضعية إعاقة بصفتي: ${receipt.staffRole || receipt.purpose} (المهام في الجمعية).`,
          { size: 24, spaceAfter: 180 }
        ),
        p(`طريقة الأداء: شيك رقم ${receipt.checkNumber}${receipt.bankName ? ` — ${receipt.bankName}` : ''}`, { size: 21, color: '334155', spaceAfter: 160 }),
        p(`حرر بـ ${receipt.city} في: ${formatDateAr(receipt.receiptDate)}`, { bold: true, size: 22, alignment: AlignmentType.LEFT, spaceAfter: 240 }),
        buildSignatureRow(['التوقيع مصادق عليه', `رئيسة الجمعية\n${settings.presidentName}`]),
      ]
    : [
        buildLetterhead(settings),
        p(`إشهاد بالتوصل (إشهاد التنمية) رقم: ${receipt.receiptNumber}`, { bold: true, size: 30, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 240, spaceAfter: 200 }),
        p(
          `أنا الموقع(ة) أسفله: ${receipt.beneficiaryName}، الحامل(ة) لرقم البطاقة الوطنية / السجل التجاري أو التعريف الموحد: ${receipt.identifier}، أشهد وأقر بأنني توصلت من «${settings.associationNameAr}» بمبلغ مالي قدره:`,
          { size: 23, spaceAfter: 160 }
        ),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          visuallyRightToLeft: true,
          rows: [
            new TableRow({ children: [cell('المبلغ بالأرقام', { bold: true, fill: 'E6F4F1', widthPercent: 30, size: 22 }), cell(`${formatMoney(receipt.amount)} درهم`, { bold: true, size: 24, widthPercent: 70 })] }),
            new TableRow({ children: [cell('المبلغ بالحروف', { bold: true, fill: 'E6F4F1', size: 22 }), cell(receipt.amountInWords, { bold: true, size: 22, alignment: AlignmentType.RIGHT })] }),
            new TableRow({ children: [cell('طريقة الأداء / الشيك', { bold: true, fill: 'F1F5F9', size: 21 }), cell(`شيك رقم: ${receipt.checkNumber}${receipt.bankName ? ` — ${receipt.bankName}` : ''}`, { alignment: AlignmentType.RIGHT, size: 21 })] }),
            new TableRow({ children: [cell('مقابل الخدمة / الاقتناء', { bold: true, fill: 'F1F5F9', size: 21 }), cell(receipt.purpose, { alignment: AlignmentType.RIGHT, size: 21 })] }),
          ],
        }),
        p(`حرر بـ ${receipt.city} في: ${formatDateAr(receipt.receiptDate)}`, { bold: true, size: 22, alignment: AlignmentType.LEFT, spaceBefore: 220, spaceAfter: 200 }),
        buildSignatureRow(['إمضاء المستفيد\n(التوقيع مصادق عليه)', `تأشير رئيسة الجمعية\n(${settings.presidentName})`]),
      ];

  const doc = new Document({
    sections: [{ properties: { page: { margin: { top: 650, bottom: 650, left: 700, right: 700 } } }, children: bodyChildren }],
  });

  await saveDocx(doc, `إشهاد_${isStaff ? 'تعويض_إطار' : 'مالي'}_${receipt.receiptNumber.replace(/\//g, '-')}.docx`);
}

/* ==================== 4. محضر زيارة الوفد الطبي ==================== */
export async function exportVisitMinuteDocx(
  settings: AssociationSettings,
  minute: VisitMinute,
  staff: MedicalStaff[]
): Promise<void> {
  const presentStaff = staff.filter((s) => minute.staffIds.includes(s.id));
  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 620, bottom: 620, left: 680, right: 680 } } },
        children: [
          buildLetterhead(settings),
          p(`محضر زيارة الوفد الطبي وشبه الطبي — رقم: ${minute.minuteNumber}`, { bold: true, size: 26, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 200, spaceAfter: 120 }),
          p(`في يوم ${formatDateAr(minute.visitDate)} على الساعة ${minute.startTime} إلى الساعة ${minute.endTime}، قام الوفد الطبي وشبه الطبي بزيارة تفقدية وميدانية إلى «${settings.centerNameAr}».`, { size: 22, spaceAfter: 140 }),
          p('الأطر الطبية وشبه الطبية الحاضرة:', { bold: true, size: 21, color: '0F766E' }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: true,
            rows: [
              new TableRow({ children: [cell('ر.ت', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 12 }), cell('الاسم الكامل', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 48 }), cell('التخصص', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 40 })] }),
              ...(presentStaff.length > 0
                ? presentStaff.map((s, i) => new TableRow({ children: [cell(String(i + 1), { rtl: false }), cell(s.fullName, { alignment: AlignmentType.RIGHT }), cell(s.specialty)] }))
                : [new TableRow({ children: [cell('لم يتم تحديد أطر', { columnSpan: 3 })] })]),
            ],
          }),
          p('الملاحظات والمعاينات:', { bold: true, size: 21, color: '102A43', spaceBefore: 200 }),
          p(minute.observations, { size: 21, spaceAfter: 140 }),
          minute.recommendations ? p('التوصيات والاقتراحات:', { bold: true, size: 21, color: '0F766E' }) : p('', { size: 6 }),
          minute.recommendations ? p(minute.recommendations, { size: 21, spaceAfter: 140 }) : p('', { size: 6 }),
          buildSignatureRow([`مدير المركز (${settings.directorName})`, 'توقيعات الأطر الحاضرة', `رئيسة الجمعية (${settings.presidentName})`]),
        ],
      },
    ],
  });
  await saveDocx(doc, `محضر_زيارة_${minute.minuteNumber.replace(/\//g, '-')}.docx`);
}

/* ==================== 5. التقرير الدوري المطوّر (بأبعاده الإنسانية) ==================== */
export async function exportPeriodicReportDocx(settings: AssociationSettings, report: PeriodicReport): Promise<void> {
  const sectionBoxes = [
    ['خانة الموظفين والأطر الإدارية والتقنية', report.staffNotes, 'F8FAFC'],
    ['خانة الأطر الطبية وشبه الطبية', report.medicalTeamNotes, 'E6F4F1'],
    ['خانة المستفيدين وتطورهم التربوي والنفسي', report.beneficiariesNotes, 'F8FAFC'],
    ['خانة أولياء الأمور والشراكة الأسرية', report.guardiansNotes, 'E6F4F1'],
  ].filter(([, val]) => val && val.trim().length > 0);

  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 560, bottom: 560, left: 620, right: 620 } } },
        children: [
          buildLetterhead(settings),
          p(`التقرير الدوري لأنشطة المركز — ${report.cycle}`, { bold: true, size: 26, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 160 }),
          p(`الأشهر المشمولة: ${report.monthsCovered} | تاريخ الإعداد: ${formatDateAr(report.reportDate)}`, { size: 19, color: '0F766E', alignment: AlignmentType.CENTER, spaceAfter: 120 }),
          report.humanitarianQuote ? p(`«${report.humanitarianQuote}»`, { bold: true, size: 20, color: '0F766E', alignment: AlignmentType.CENTER, spaceAfter: 120 }) : p('', { size: 4 }),
          report.summary ? p(report.summary, { size: 21, spaceAfter: 140 }) : p('', { size: 4 }),
          p('سجل الأنشطة والزيارات الرسمية:', { bold: true, size: 21, color: '102A43' }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: true,
            rows: [
              new TableRow({ children: [cell('التاريخ', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 18 }), cell('النشاط / الزيارة الرسمية', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 38 }), cell('المكان', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 22 }), cell('المشاركون', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 22 })] }),
              ...report.activities.map((a) => new TableRow({ children: [cell(formatDateAr(a.date), { rtl: false }), cell(a.title, { alignment: AlignmentType.RIGHT }), cell(a.location), cell(a.participants)] })),
            ],
          }),
          ...(sectionBoxes.length > 0
            ? [
                p('التتبع الإنساني والوظيفي لمكونات المركز:', { bold: true, size: 21, color: '0F766E', spaceBefore: 180 }),
                new Table({
                  width: { size: 100, type: WidthType.PERCENTAGE },
                  visuallyRightToLeft: true,
                  rows: sectionBoxes.map(
                    ([label, val, fill]) =>
                      new TableRow({
                        children: [
                          cell(label, { bold: true, fill, widthPercent: 30, alignment: AlignmentType.RIGHT, size: 18 }),
                          cell(val, { widthPercent: 70, alignment: AlignmentType.RIGHT, size: 18 }),
                        ],
                      })
                  ),
                }),
              ]
            : []),
          report.conclusions ? p('خلاصة وتوصيات إنسانية وتربوية:', { bold: true, size: 20, color: '102A43', spaceBefore: 160 }) : p('', { size: 4 }),
          report.conclusions ? p(report.conclusions, { size: 20, spaceAfter: 120 }) : p('', { size: 4 }),
          buildSignatureRow([`مدير المركز (${settings.directorName})`, `تأشير رئيسة الجمعية (${settings.presidentName})`]),
        ],
      },
    ],
  });
  await saveDocx(doc, `التقرير_الدوري_${report.cycle.replace(/\s+/g, '_')}.docx`);
}

/* ==================== 6. استعمال الزمن للأطر الطبية ==================== */
export async function exportTimetableDocx(settings: AssociationSettings, staff: MedicalStaff[]): Promise<void> {
  const header1 = new TableRow({
    children: [
      cell('الإطار الطبي / شبه الطبي', { bold: true, fill: '102A43', color: 'FFFFFF', rowSpan: 2, widthPercent: 20 }),
      cell('التخصص', { bold: true, fill: '102A43', color: 'FFFFFF', rowSpan: 2, widthPercent: 14 }),
      ...WORK_DAYS.map((d) => cell(d.label, { bold: true, fill: '0F766E', color: 'FFFFFF', columnSpan: 2, size: 17 })),
    ],
  });
  const header2 = new TableRow({
    children: WORK_DAYS.flatMap(() => [cell('صباحاً', { bold: true, fill: 'E6F4F1', size: 14 }), cell('زوالاً', { bold: true, fill: 'E6F4F1', size: 14 })]),
  });
  const rows = staff.map(
    (s) =>
      new TableRow({
        children: [
          cell(s.fullName, { alignment: AlignmentType.RIGHT, bold: true, size: 17 }),
          cell(s.specialty, { size: 16 }),
          ...WORK_DAYS.flatMap((d) => [cell(s.schedule[d.key]?.morning ? 'X' : '', { bold: true, rtl: false }), cell(s.schedule[d.key]?.evening ? 'X' : '', { bold: true, rtl: false })]),
        ],
      })
  );
  const doc = new Document({
    sections: [
      {
        properties: { page: { size: { orientation: PageOrientation.LANDSCAPE }, margin: { top: 450, bottom: 450, left: 450, right: 450 } } },
        children: [
          buildLetterhead(settings),
          p(`استعمال الزمن الأسبوعي للأطر والعاملات (${settings.schoolYear})`, { bold: true, size: 24, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 160, spaceAfter: 120 }),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, visuallyRightToLeft: true, rows: [header1, header2, ...rows] }),
          buildSignatureRow([`مدير المركز (${settings.directorName})`, `تأشير رئيسة الجمعية (${settings.presidentName})`]),
        ],
      },
    ],
  });
  await saveDocx(doc, `استعمال_الزمن_${settings.schoolYear.replace(/\//g, '-')}.docx`);
}

/* ==================== 7. الجذاذة الأسبوعية ==================== */
export async function exportWeeklyPlanDocx(settings: AssociationSettings, plan: WeeklyPlan): Promise<void> {
  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 600, bottom: 600, left: 650, right: 650 } } },
        children: [
          buildLetterhead(settings),
          p(`الجذاذة الأسبوعية — ${plan.specialty}`, { bold: true, size: 26, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 180 }),
          p(`الأسبوع رقم: ${plan.weekNumber} | الموسم الدراسي: ${plan.schoolYear}`, { size: 19, color: '0F766E', alignment: AlignmentType.CENTER, spaceAfter: 140 }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: true,
            rows: [
              new TableRow({ children: [cell('اليوم', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 16 }), cell('الحصة', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 34 }), cell('أهداف الحصة', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 50 })] }),
              ...plan.rows.map((r) => new TableRow({ children: [cell(r.dayLabel, { bold: true, fill: 'F8FAFC' }), cell(r.session, { alignment: AlignmentType.RIGHT }), cell(r.objectives, { alignment: AlignmentType.RIGHT })] })),
            ],
          }),
          buildSignatureRow([`الأخصائي(ة) (${plan.specialistName || '................'})`, `مدير المركز (${settings.directorName})`, `رئيسة الجمعية (${settings.presidentName})`]),
        ],
      },
    ],
  });
  await saveDocx(doc, `الجذاذة_الأسبوعية_أسبوع_${plan.weekNumber}.docx`);
}

/* ==================== 8. شبكة تقييم المهارات ==================== */
export async function exportSkillAssessmentDocx(
  settings: AssociationSettings,
  assessment: SkillAssessment
): Promise<void> {
  const children: Array<Paragraph | Table> = [
    buildLetterhead(settings),
    p('تقييم المهارات للأطفال ذوي الاحتياجات الخاصة', { bold: true, size: 28, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 160 }),
    p(`إعداد: الأخصائي النفسي ${assessment.assessorName || settings.psychologistName}`, { size: 19, color: '0F766E', alignment: AlignmentType.CENTER, spaceAfter: 120 }),
    p('المعلومات العامة عن الطفل', { bold: true, size: 21, color: '102A43' }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      visuallyRightToLeft: true,
      rows: [
        new TableRow({ children: [cell('الاسم الكامل', { bold: true, fill: 'F1F5F9', widthPercent: 30 }), cell(assessment.childName, { alignment: AlignmentType.RIGHT, widthPercent: 70 })] }),
        new TableRow({ children: [cell('العمر / الجنس', { bold: true, fill: 'F1F5F9' }), cell(`${assessment.age} سنوات — ${assessment.gender}`, { alignment: AlignmentType.RIGHT })] }),
        new TableRow({ children: [cell('التشخيص', { bold: true, fill: 'F1F5F9' }), cell(assessment.diagnosis || '—', { alignment: AlignmentType.RIGHT })] }),
        new TableRow({ children: [cell('اسم المربية', { bold: true, fill: 'F1F5F9' }), cell(assessment.educatorName || '—', { alignment: AlignmentType.RIGHT })] }),
        new TableRow({ children: [cell('تاريخ التقييم', { bold: true, fill: 'F1F5F9' }), cell(formatDateAr(assessment.assessmentDate), { alignment: AlignmentType.RIGHT })] }),
      ],
    }),
  ];

  for (const domain of SKILL_ASSESSMENT_DOMAINS) {
    children.push(p(domain.title, { bold: true, size: 21, color: '0F766E', spaceBefore: 160 }));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        visuallyRightToLeft: true,
        rows: [
          new TableRow({
            children: [
              cell('العنصر', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 34 }),
              cell('التقييم (✓/X)', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 16 }),
              cell('المحاولات الناجحة/الإجمالية', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 20 }),
              cell('ملاحظات المربية', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 30 }),
            ],
          }),
          ...domain.items.map((it) => {
            const e = assessment.entries[it.id] || { status: '', attempts: '', notes: '' };
            return new TableRow({
              children: [
                cell(it.label, { alignment: AlignmentType.RIGHT, size: 17 }),
                cell(e.status === 'pass' ? '✓' : e.status === 'fail' ? 'X' : '', { bold: true, size: 19, rtl: false }),
                cell(e.attempts || '', { size: 17, rtl: false }),
                cell(e.notes || '', { alignment: AlignmentType.RIGHT, size: 16 }),
              ],
            });
          }),
        ],
      })
    );
  }

  children.push(p('ملاحظات إضافية وتوصيات', { bold: true, size: 21, color: '102A43', spaceBefore: 180 }));
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      visuallyRightToLeft: true,
      rows: [
        new TableRow({ children: [cell('ملاحظات عامة', { bold: true, fill: 'F1F5F9', widthPercent: 28 }), cell(assessment.generalNotes || '—', { alignment: AlignmentType.RIGHT, widthPercent: 72 })] }),
        new TableRow({ children: [cell('أهداف قصيرة الأمد', { bold: true, fill: 'F1F5F9' }), cell(assessment.shortTermGoals || '—', { alignment: AlignmentType.RIGHT })] }),
        new TableRow({ children: [cell('أهداف طويلة الأمد', { bold: true, fill: 'F1F5F9' }), cell(assessment.longTermGoals || '—', { alignment: AlignmentType.RIGHT })] }),
      ],
    })
  );

  const doc = new Document({ sections: [{ properties: { page: { margin: { top: 500, bottom: 500, left: 550, right: 550 } } }, children }] });
  await saveDocx(doc, `تقييم_المهارات_${assessment.childName.replace(/\s+/g, '_')}.docx`);
}

/* ==================== 9. المشروع الفردي ==================== */
export async function exportIndividualProjectDocx(
  settings: AssociationSettings,
  project: IndividualProject,
  child: Beneficiary
): Promise<void> {
  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 500, bottom: 500, left: 550, right: 550 } } },
        children: [
          buildLetterhead(settings),
          p('محاور المشروع الفردي (Projet Individuel)', { bold: true, size: 25, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 140, spaceAfter: 120 }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: true,
            rows: [
              new TableRow({ children: [cell(`الاسم الكامل: ${child.fullName}`, { alignment: AlignmentType.RIGHT, widthPercent: 50 }), cell(`Nom/Prénom: ${child.fullName}`, { alignment: AlignmentType.LEFT, widthPercent: 50, rtl: false })] }),
              new TableRow({ children: [cell(`تاريخ الازدياد: ${formatDateAr(child.birthDate)}`, { alignment: AlignmentType.RIGHT }), cell(`Date de naissance: ${formatDateAr(child.birthDate)}`, { alignment: AlignmentType.LEFT, rtl: false })] }),
              new TableRow({ children: [cell(`اسم الأب: ${child.fatherName || child.guardianName}`, { alignment: AlignmentType.RIGHT }), cell(`اسم الأم: ${child.motherName || '—'}`, { alignment: AlignmentType.RIGHT })] }),
              new TableRow({ children: [cell(`العنوان السكني: ${child.address || settings.city}`, { alignment: AlignmentType.RIGHT }), cell(`الهاتف: ${child.guardianPhone || '—'}`, { alignment: AlignmentType.RIGHT })] }),
              new TableRow({ children: [cell(`توصيف موجز لوضعية الإعاقة: ${project.disabilityDescription}`, { columnSpan: 2, alignment: AlignmentType.RIGHT })] }),
              new TableRow({
                children: [
                  cell(project.spaceOfSchooling === 'specialized' ? '☑ داخل مؤسسة متخصصة (Établissement spécialisé)' : '☐ داخل مؤسسة متخصصة', { size: 17 }),
                  cell(project.spaceOfSchooling === 'inclusive' ? '☑ داخل مؤسسة تعليمية دامجة (Établissement scolaire)' : '☐ داخل مؤسسة تعليمية دامجة', { size: 17 }),
                ],
              }),
            ],
          }),
          p('الأهداف الإجرائية المنتظرة (Objectifs opérationnels escomptés):', { bold: true, size: 20, color: '0F766E', spaceBefore: 140 }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: true,
            rows: [
              new TableRow({ children: [cell('مجال التربية والتعلمات الدراسية\nÉducation et apprentissages scolaires', { bold: true, fill: 'F1F5F9', widthPercent: 35, size: 15 }), cell(project.objEducation || '—', { alignment: AlignmentType.RIGHT, widthPercent: 65 })] }),
              new TableRow({ children: [cell('التعلمات الاجتماعية\nApprentissages sociaux', { bold: true, fill: 'F1F5F9', size: 15 }), cell(project.objSocial || '—', { alignment: AlignmentType.RIGHT })] }),
              new TableRow({ children: [cell('التواصل والتفاعل الاجتماعي\nCommunication et interaction sociale', { bold: true, fill: 'F1F5F9', size: 15 }), cell(project.objCommunication || '—', { alignment: AlignmentType.RIGHT })] }),
              new TableRow({ children: [cell('المهارات الحركية\nHabiletés motrices', { bold: true, fill: 'F1F5F9', size: 15 }), cell(project.objMotor || '—', { alignment: AlignmentType.RIGHT })] }),
              new TableRow({ children: [cell('التعلمات المهنية\nApprentissages professionnels', { bold: true, fill: 'F1F5F9', size: 15 }), cell(project.objVocational || '—', { alignment: AlignmentType.RIGHT })] }),
            ],
          }),
          p(`بالنسبة للإدماج المدرسي — الساعات الأسبوعية المتوقعة: ${project.inclusionHoursPerWeek || '—'} · الترشيح للامتحان الإشهادي: ${project.certExamCandidate}`, { size: 18, spaceBefore: 120 }),
          p('توقيعات أعضاء الفريق:', { bold: true, size: 19, color: '102A43', spaceBefore: 120 }),
          buildSignatureRow(['التربية الخاصة', 'تصحيح النطق', 'الترويض الطبي', 'النفس حركي', 'العلاج الوظيفي', 'الدعم النفسي', 'المدير(ة)']),
        ],
      },
    ],
  });
  await saveDocx(doc, `المشروع_الفردي_${child.fullName.replace(/\s+/g, '_')}.docx`);
}

/* ==================== 10. لائحة الموارد البشرية المتخصصة ==================== */
export async function exportModel9Docx(settings: AssociationSettings, staff: MedicalStaff[]): Promise<void> {
  const doc = new Document({
    sections: [
      {
        properties: { page: { size: { orientation: PageOrientation.LANDSCAPE }, margin: { top: 450, bottom: 450, left: 450, right: 450 } } },
        children: [
          buildLetterhead(settings),
          p('لائحة الموارد البشرية والأطر والعاملات', { bold: true, size: 24, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 140, spaceAfter: 120 }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: true,
            rows: [
              new TableRow({
                children: [
                  cell('الاسم الكامل', { bold: true, fill: '102A43', color: 'FFFFFF', size: 15 }),
                  cell('مجال التخصص', { bold: true, fill: '102A43', color: 'FFFFFF', size: 15 }),
                  cell('الشهادة / الدبلوم', { bold: true, fill: '102A43', color: 'FFFFFF', size: 15 }),
                  cell('سنوات التجربة', { bold: true, fill: '102A43', color: 'FFFFFF', size: 14 }),
                  cell('التصريح CNSS', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 14 }),
                  cell('رقم الهاتف', { bold: true, fill: '102A43', color: 'FFFFFF', size: 14 }),
                  cell('نوع التعاقد', { bold: true, fill: '102A43', color: 'FFFFFF', size: 14 }),
                ],
              }),
              ...staff.map(
                (s) =>
                  new TableRow({
                    children: [
                      cell(s.fullName, { alignment: AlignmentType.RIGHT, size: 15 }),
                      cell(s.specialty, { size: 15 }),
                      cell(s.diploma || '—', { size: 14 }),
                      cell(String(s.experienceYears), { size: 15, rtl: false }),
                      cell(s.cnssDeclared ? 'نعم' : `لا${s.cnssReason ? ` (${s.cnssReason})` : ''}`, { size: 14 }),
                      cell(s.phone || '—', { size: 14, rtl: false }),
                      cell(s.contractType, { size: 14 }),
                    ],
                  })
              ),
            ],
          }),
          buildSignatureRow([`مدير المؤسسة (${settings.directorName})`, `توقيع وخاتم رئيسة الجمعية (${settings.presidentName})`]),
        ],
      },
    ],
  });
  await saveDocx(doc, `لائحة_الموارد_البشرية_${settings.schoolYear.replace(/\//g, '-')}.docx`);
}

/* ==================== 11. تقرير الحضور والغياب والتتبع الإنساني ==================== */
export async function exportAttendanceReportDocx(
  settings: AssociationSettings,
  options: {
    periodLabel: string;
    beneficiaries: Beneficiary[];
    staff: MedicalStaff[];
    records: AttendanceRecord[];
    logs: FollowUpLog[];
    humanMessage: string;
    recommendations: string;
    scope?: 'all' | 'beneficiaries' | 'staff';
  }
): Promise<void> {
  const { periodLabel, beneficiaries, staff, records, logs, humanMessage, recommendations, scope = 'all' } = options;

  const statsFor = (personType: 'beneficiary' | 'staff', personId: number) => {
    const list = records.filter((r) => r.personType === personType && r.personId === personId);
    const present = list.filter((r) => r.status === 'present').length;
    const late = list.filter((r) => r.status === 'late').length;
    const excused = list.filter((r) => r.status === 'excused').length;
    const absent = list.filter((r) => r.status === 'absent').length;
    const leave = list.filter((r) => r.status === 'leave').length;
    const total = list.length;
    const rate = total > 0 ? computePercentage(present + late, total) : '—';
    return { present, late, excused, absent, leave, total, rate };
  };

  const medicalTeam = staff.filter((s) => s.staffCategory === 'طبي وشبه طبي');
  const otherStaff = staff.filter((s) => s.staffCategory !== 'طبي وشبه طبي');

  const buildStaffTable = (rowsList: MedicalStaff[]) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      visuallyRightToLeft: true,
      rows: [
        new TableRow({
          children: [
            cell('الاسم الكامل', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 26, size: 15 }),
            cell('التخصص / الصفة', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 22, size: 15 }),
            cell('حاضر', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 14 }),
            cell('متأخر', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 14 }),
            cell('مبرر', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 14 }),
            cell('غائب', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 14 }),
            cell('المواظبة %', { bold: true, fill: '102A43', color: 'FFFFFF', size: 14 }),
          ],
        }),
        ...rowsList.map((s) => {
          const st = statsFor('staff', s.id);
          return new TableRow({
            children: [
              cell(s.fullName, { alignment: AlignmentType.RIGHT, size: 15 }),
              cell(s.specialty, { size: 14 }),
              cell(String(st.present), { rtl: false, size: 14 }),
              cell(String(st.late), { rtl: false, size: 14 }),
              cell(String(st.excused), { rtl: false, size: 14 }),
              cell(String(st.absent), { rtl: false, size: 14 }),
              cell(st.rate === '—' ? '—' : `${st.rate}%`, { bold: true, rtl: false, size: 14 }),
            ],
          });
        }),
      ],
    });

  const benTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    visuallyRightToLeft: true,
    rows: [
      new TableRow({
        children: [
          cell('الطفل المستفيد', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 24, size: 15 }),
          cell('ولي الأمر / الهاتف', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 24, size: 15 }),
          cell('حاضر', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 14 }),
          cell('متأخر', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 14 }),
          cell('مبرر', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 14 }),
          cell('غائب', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 14 }),
          cell('المواظبة %', { bold: true, fill: '102A43', color: 'FFFFFF', size: 14 }),
        ],
      }),
      ...beneficiaries.map((b) => {
        const st = statsFor('beneficiary', b.id);
        return new TableRow({
          children: [
            cell(b.fullName, { alignment: AlignmentType.RIGHT, size: 15 }),
            cell(`${b.guardianName}${b.guardianPhone ? ` (${b.guardianPhone})` : ''}`, { alignment: AlignmentType.RIGHT, size: 13 }),
            cell(String(st.present), { rtl: false, size: 14 }),
            cell(String(st.late), { rtl: false, size: 14 }),
            cell(String(st.excused), { rtl: false, size: 14 }),
            cell(String(st.absent), { rtl: false, size: 14 }),
            cell(st.rate === '—' ? '—' : `${st.rate}%`, { bold: true, rtl: false, size: 14 }),
          ],
        });
      }),
    ],
  });

  const sectionHeading =
    scope === 'beneficiaries'
      ? 'تقرير المواظبة والحضور — المستفيدون وأولياؤهم'
      : scope === 'staff'
      ? 'تقرير المواظبة والحضور — الأطر الطبية وشبه الطبية والموظفون'
      : 'تقرير المواظبة والحضور والتتبع الإنساني';

  const children: Array<Paragraph | Table> = [
    buildLetterhead(settings),
    p(sectionHeading, { bold: true, size: 26, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 160 }),
    p(`الفترة: ${periodLabel} | الموسم الدراسي: ${settings.schoolYear}`, { size: 19, color: '0F766E', alignment: AlignmentType.CENTER, spaceAfter: 120 }),
    humanMessage ? p(`«${humanMessage}»`, { bold: true, size: 19, color: '0F766E', alignment: AlignmentType.CENTER, spaceAfter: 140 }) : p('', { size: 4 }),
  ];

  if (scope === 'all' || scope === 'staff') {
    children.push(p('الأطر الطبية وشبه الطبية', { bold: true, size: 20, color: '102A43', spaceBefore: 100 }));
    children.push(buildStaffTable(medicalTeam.length > 0 ? medicalTeam : staff));
    children.push(p('الموظفون والإدارة والتربية والدعم', { bold: true, size: 20, color: '102A43', spaceBefore: 160 }));
    children.push(buildStaffTable(otherStaff.length > 0 ? otherStaff : staff));
  }

  if (scope === 'all' || scope === 'beneficiaries') {
    children.push(p('المستفيدون وأولياء أمورهم', { bold: true, size: 20, color: '102A43', spaceBefore: 160 }));
    children.push(benTable);
  }

  if (logs.length > 0) {
    children.push(p(scope === 'staff' ? 'ملخص ملاحظات التتبع المهني والإداري' : 'ملخص ملاحظات التتبع التربوي والأسري', { bold: true, size: 20, color: '0F766E', spaceBefore: 160 }));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        visuallyRightToLeft: true,
        rows: [
          new TableRow({
            children: [
              cell('التاريخ', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 14, size: 14 }),
              cell('المعني بالأمر', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 20, size: 14 }),
              cell('الحالة / التفاعل', { bold: true, fill: '0F766E', color: 'FFFFFF', widthPercent: 20, size: 14 }),
              cell(scope === 'staff' ? 'ملاحظة التتبع المهني' : 'ملاحظة التتبع وتفاعل الأسرة', { bold: true, fill: '102A43', color: 'FFFFFF', widthPercent: 46, size: 14 }),
            ],
          }),
          ...logs.slice(0, 12).map((l) => {
            const person =
              l.personType === 'beneficiary'
                ? beneficiaries.find((b) => b.id === l.personId)?.fullName || 'مستفيد'
                : staff.find((s) => s.id === l.personId)?.fullName || 'إطار';
            const note = [l.progressNote, l.guardianFeedback ? `ولي الأمر: ${l.guardianFeedback}` : ''].filter(Boolean).join(' — ');
            return new TableRow({
              children: [
                cell(formatDateAr(l.logDate), { rtl: false, size: 13 }),
                cell(person, { alignment: AlignmentType.RIGHT, size: 14 }),
                cell(l.behaviorMood || '—', { alignment: AlignmentType.RIGHT, size: 13 }),
                cell(note || '—', { alignment: AlignmentType.RIGHT, size: 13 }),
              ],
            });
          }),
        ],
      })
    );
  }

  if (recommendations) {
    children.push(p('توصيات إنسانية وإدارية', { bold: true, size: 20, color: '102A43', spaceBefore: 160 }));
    children.push(p(recommendations, { size: 19, spaceAfter: 120 }));
  }

  children.push(buildSignatureRow([`مدير المركز (${settings.directorName})`, 'منسق(ة) الفريق التربوي والطبي', `تأشير رئيسة الجمعية (${settings.presidentName})`]));

  const scopeSuffix = scope === 'beneficiaries' ? 'المستفيدين' : scope === 'staff' ? 'الأطر' : 'شامل';
  const doc = new Document({ sections: [{ properties: { page: { margin: { top: 480, bottom: 480, left: 520, right: 520 } } }, children }] });
  await saveDocx(doc, `تقرير_الحضور_${scopeSuffix}_${new Date().toISOString().slice(0, 10)}.docx`);
}

/* ==================== 12. شهادة تسجيل ==================== */
export async function exportEnrollmentCertificateDocx(
  settings: AssociationSettings,
  child: Beneficiary,
  issueDate: string,
  refNumber: string,
  customNote: string
): Promise<void> {
  const enrolledServices = SERVICE_DEFINITIONS.filter((s) => child.services[s.key]).map((s) => s.labelAr).join('، ');
  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 640, bottom: 640, left: 720, right: 720 } } },
        children: [
          buildLetterhead(settings),
          p(`مرجع: ${refNumber}`, { size: 18, color: '475569', alignment: AlignmentType.RIGHT, spaceBefore: 180 }),
          p('شهادة تسجيل', { bold: true, size: 36, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 160, spaceAfter: 240 }),
          p(`تشهد ${settings.associationNameAr}، الكائن مقرها بـ ${settings.city} (${settings.province})، بأن الطفل(ة):`, { size: 22, spaceAfter: 120 }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: true,
            rows: [
              new TableRow({ children: [cell('الاسم الكامل', { bold: true, fill: 'E6F4F1', widthPercent: 32, alignment: AlignmentType.RIGHT }), cell(child.fullName, { bold: true, alignment: AlignmentType.RIGHT })] }),
              new TableRow({ children: [cell('تاريخ الازدياد / السن', { bold: true, fill: 'F8FAFC', alignment: AlignmentType.RIGHT }), cell(`${formatDateAr(child.birthDate) || '—'} (${child.age} سنوات)`, { alignment: AlignmentType.RIGHT })] }),
              new TableRow({ children: [cell('ولي الأمر ورقم البطاقة الوطنية', { bold: true, fill: 'F8FAFC', alignment: AlignmentType.RIGHT }), cell(`${child.guardianName} — ${child.guardianCin || '—'}`, { alignment: AlignmentType.RIGHT })] }),
              new TableRow({ children: [cell('تاريخ التسجيل', { bold: true, fill: 'F8FAFC', alignment: AlignmentType.RIGHT }), cell(formatDateAr(child.enrollmentDate), { alignment: AlignmentType.RIGHT })] }),
              new TableRow({ children: [cell('الخدمات المستفاد منها', { bold: true, fill: 'E6F4F1', alignment: AlignmentType.RIGHT }), cell(enrolledServices || 'الخدمات التربوية والتأهيلية', { alignment: AlignmentType.RIGHT })] }),
            ],
          }),
          p(
            `مسجل(ة) بصفة رسمية لدى ${settings.centerNameAr} برسم الموسم الدراسي ${settings.schoolYear}.`,
            { size: 22, spaceBefore: 180, spaceAfter: 120 }
          ),
          customNote ? p(customNote, { size: 20, color: '334155', spaceAfter: 120 }) : p('', { size: 4 }),
          p('وقد سُلِّمت هذه الشهادة للمعني(ة) بالأمر قصد الإدلاء بها عند الحاجة.', { size: 21, spaceBefore: 120, spaceAfter: 160 }),
          p(`حرر بـ ${settings.city} في: ${formatDateAr(issueDate)}`, { bold: true, size: 21, alignment: AlignmentType.LEFT, spaceAfter: 240 }),
          buildSignatureRow([`مدير المركز (${settings.directorName})`, `رئيسة الجمعية (${settings.presidentName})`]),
        ],
      },
    ],
  });
  await saveDocx(doc, `شهادة_تسجيل_${child.fullName.replace(/\s+/g, '_')}.docx`);
}

/* ==================== 13. شهادة حضور ومواظبة ==================== */
export async function exportAttendanceCertificateDocx(
  settings: AssociationSettings,
  options: {
    personName: string;
    roleLabel: string;
    identifier: string;
    periodLabel: string;
    presentDays: number;
    lateDays: number;
    excusedDays: number;
    absentDays: number;
    ratePct: string;
    issueDate: string;
    refNumber: string;
    customNote: string;
  }
): Promise<void> {
  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 640, bottom: 640, left: 720, right: 720 } } },
        children: [
          buildLetterhead(settings),
          p(`مرجع: ${options.refNumber}`, { size: 18, color: '475569', alignment: AlignmentType.RIGHT, spaceBefore: 180 }),
          p('شهادة حضور ومواظبة', { bold: true, size: 36, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 160, spaceAfter: 240 }),
          p(
            `تشهد إدارة ${settings.centerNameAr} التابع لـ ${settings.associationNameAr} بأن السيد(ة) / الطفل(ة) «${options.personName}» (${options.roleLabel})${
              options.identifier ? `، الحامل(ة) لرقم التعريف / CIN: ${options.identifier}` : ''
            }، يواظب على الحضور بالمركز خلال الفترة: ${options.periodLabel} وفق المعطيات الموثقة أدناه:`,
            { size: 22, spaceAfter: 160 }
          ),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: true,
            rows: [
              new TableRow({
                children: [
                  cell('حاضر', { bold: true, fill: '0F766E', color: 'FFFFFF' }),
                  cell('متأخر', { bold: true, fill: '102A43', color: 'FFFFFF' }),
                  cell('غياب مبرر', { bold: true, fill: '102A43', color: 'FFFFFF' }),
                  cell('غياب غير مبرر', { bold: true, fill: '102A43', color: 'FFFFFF' }),
                  cell('نسبة المواظبة', { bold: true, fill: '0F766E', color: 'FFFFFF' }),
                ],
              }),
              new TableRow({
                children: [
                  cell(String(options.presentDays), { bold: true, rtl: false }),
                  cell(String(options.lateDays), { rtl: false }),
                  cell(String(options.excusedDays), { rtl: false }),
                  cell(String(options.absentDays), { rtl: false }),
                  cell(`${options.ratePct}%`, { bold: true, rtl: false }),
                ],
              }),
            ],
          }),
          options.customNote ? p(options.customNote, { size: 20, color: '334155', spaceBefore: 160, spaceAfter: 120 }) : p('', { size: 4 }),
          p('وقد سُلِّمت هذه الشهادة بطلب من المعني(ة) بالأمر للإدلاء بها لدى من يهمه الأمر.', { size: 21, spaceBefore: 160, spaceAfter: 180 }),
          p(`حرر بـ ${settings.city} في: ${formatDateAr(options.issueDate)}`, { bold: true, size: 21, alignment: AlignmentType.LEFT, spaceAfter: 240 }),
          buildSignatureRow([`مدير المركز (${settings.directorName})`, `رئيسة الجمعية (${settings.presidentName})`]),
        ],
      },
    ],
  });
  await saveDocx(doc, `شهادة_حضور_${options.personName.replace(/\s+/g, '_')}.docx`);
}

/* ==================== 14. التقرير الأدبي الدوري وتحويل DOM/HTML المباشر ==================== */
function structuredBlocksToDocxChildren(blocks: StructuredDocBlock[]): Array<Paragraph | Table> {
  const out: Array<Paragraph | Table> = [];
  for (const block of blocks) {
    if (block.type === 'heading') {
      const align =
        block.align === 'center'
          ? AlignmentType.CENTER
          : block.align === 'left'
          ? AlignmentType.LEFT
          : AlignmentType.RIGHT;
      out.push(
        p(block.text, {
          bold: true,
          size: block.level === 1 ? 26 : block.level === 2 ? 23 : 20,
          color: block.level === 1 ? '102A43' : '0F766E',
          alignment: align,
          spaceBefore: 150,
          spaceAfter: 60,
        })
      );
    } else if (block.type === 'paragraph') {
      const align =
        block.align === 'center'
          ? AlignmentType.CENTER
          : block.align === 'left'
          ? AlignmentType.LEFT
          : AlignmentType.RIGHT;
      const rtl = !block.ltr;
      out.push(
        new Paragraph({
          alignment: align,
          bidirectional: rtl,
          spacing: { before: 40, after: 55 },
          children: block.runs.map((r) =>
            new TextRun({
              text: r.text,
              bold: r.bold ?? false,
              italics: r.italic ?? false,
              underline: r.underline ? {} : undefined,
              size: 19,
              color: '111827',
              font: 'Cairo',
              rightToLeft: rtl,
            })
          ),
        })
      );
    } else if (block.type === 'list_item') {
      out.push(p(`• ${block.text}`, { size: 19, spaceAfter: 40 }));
    } else if (block.type === 'table') {
      const rows = block.rows.map(
        (r) =>
          new TableRow({
            tableHeader: r.isHeader,
            children: r.cells.map((c) => {
              const align =
                c.align === 'right'
                  ? AlignmentType.RIGHT
                  : c.align === 'left'
                  ? AlignmentType.LEFT
                  : AlignmentType.CENTER;
              return cell(c.text, {
                bold: r.isHeader,
                fill: r.isHeader ? '102A43' : undefined,
                color: r.isHeader ? 'FFFFFF' : '111827',
                size: 16,
                columnSpan: c.colSpan,
                alignment: align,
              });
            }),
          })
      );
      if (rows.length > 0) {
        out.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: true,
            rows,
          })
        );
        out.push(p('', { size: 6 }));
      }
    }
  }
  return out;
}

function htmlBodyToDocxChildren(rawHtml: string): Array<Paragraph | Table> {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml, 'text/html');
  const blocks = extractStructuredBlocksFromDom(parsed.body);
  return structuredBlocksToDocxChildren(blocks);
}

export async function exportDomElementDocx(
  filenameBase: string,
  rootElement: HTMLElement,
  options: { landscape?: boolean } = {}
): Promise<void> {
  const blocks = extractStructuredBlocksFromDom(rootElement);
  const children = structuredBlocksToDocxChildren(blocks);
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: options.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: options.landscape
              ? { top: 420, bottom: 420, left: 420, right: 420 }
              : { top: 540, bottom: 540, left: 600, right: 600 },
          },
        },
        children: children.length > 0 ? children : [p('—')],
      },
    ],
  });
  await saveDocx(doc, `${filenameBase}.docx`);
}

export async function exportLiteraryReportDocx(
  settings: AssociationSettings,
  report: LiteraryReport
): Promise<void> {
  const splitLines = (text: string) =>
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

  const sectionBlock = (heading: string, content: string): Paragraph[] => {
    if (!content.trim()) return [];
    return [
      p(heading, { bold: true, size: 22, color: '0F766E', spaceBefore: 180, spaceAfter: 60 }),
      ...splitLines(content).map((line) => p(line, { size: 19, spaceAfter: 50 })),
    ];
  };

  const femalePct = computePercentage(report.statsFemales, report.statsBeneficiaries);

  const bodyBlocks: Array<Paragraph | Table> =
    report.creationMode === 'smart_editor' && report.richBodyHtml.trim()
      ? htmlBodyToDocxChildren(report.richBodyHtml)
      : [
          ...sectionBlock('أولاً: السياق العام ومقدمة التقرير', report.introContext),
          ...sectionBlock('ثانياً: الأهداف المسطرة خلال الفترة', report.objectives),
          ...sectionBlock('ثالثاً: الأنشطة التربوية والتأهيلية المنجزة', report.educationalActivities),
          ...sectionBlock('رابعاً: الخدمات الطبية وشبه الطبية والدعم النفسي', report.medicalRehabActivities),
          ...sectionBlock('خامساً: الأنشطة الموازية والاجتماعية والمواكبة الأسرية', report.parallelSocialActivities),
          ...sectionBlock('سادساً: الحكامة والتدبير الإداري والشراكات', report.partnershipsGovernance),
          ...sectionBlock('سابعاً: الإكراهات والتحديات المرصودة', report.constraintsChallenges),
          ...sectionBlock('ثامناً: التوصيات والآفاق المستقبلية', report.recommendationsProspects),
          ...(report.directorNotes?.trim()
            ? sectionBlock(`إفادة مدير المركز (${settings.directorName})`, report.directorNotes)
            : []),
          ...(report.educatorBoxes && report.educatorBoxes.some((b) => b.content.trim())
            ? [
                p('فضاء المربيات — حصيلة العمل التربوي الميداني', {
                  bold: true,
                  size: 22,
                  color: '0F766E',
                  spaceBefore: 180,
                  spaceAfter: 60,
                }),
                ...report.educatorBoxes
                  .filter((b) => b.content.trim())
                  .flatMap((b) => [
                    p(`${b.educatorName} (${b.specialty}):`, { bold: true, size: 19, color: '102A43', spaceBefore: 80 }),
                    ...splitLines(b.content).map((line) => p(line, { size: 19, spaceAfter: 40 })),
                  ]),
              ]
            : []),
        ];

  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 560, bottom: 560, left: 640, right: 640 } } },
        children: [
          buildLetterhead(settings),
          p(`المرجع: ${report.reportNumber} | الدورية: ${report.cycle}`, {
            size: 17,
            color: '475569',
            alignment: AlignmentType.RIGHT,
            spaceBefore: 120,
          }),
          p(report.title || 'التقرير الأدبي الدوري', {
            bold: true,
            size: 30,
            color: '102A43',
            alignment: AlignmentType.CENTER,
            spaceBefore: 120,
          }),
          p(`${report.periodLabel} — الموسم الدراسي ${report.schoolYear}`, {
            bold: true,
            size: 20,
            color: '0F766E',
            alignment: AlignmentType.CENTER,
            spaceAfter: 140,
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: true,
            rows: [
              new TableRow({
                children: [
                  cell('إجمالي المستفيدين', { bold: true, fill: '102A43', color: 'FFFFFF', size: 15 }),
                  cell('الإناث (النسبة)', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 15 }),
                  cell('الأطر والعاملات والإدارة', { bold: true, fill: '102A43', color: 'FFFFFF', size: 15 }),
                  cell('معدل المواظبة', { bold: true, fill: '0F766E', color: 'FFFFFF', size: 15 }),
                ],
              }),
              new TableRow({
                children: [
                  cell(String(report.statsBeneficiaries), { bold: true, rtl: false }),
                  cell(`${report.statsFemales} (${femalePct}%)`, { bold: true, rtl: false }),
                  cell(String(report.statsStaff), { bold: true, rtl: false }),
                  cell(
                    report.statsAttendanceRate === '—' ? '—' : `${report.statsAttendanceRate}%`,
                    { bold: true, rtl: false }
                  ),
                ],
              }),
            ],
          }),
          ...bodyBlocks,
          p(`حرر بـ ${report.preparedPlace || settings.city} في: ${formatDateAr(report.reportDate)}`, {
            bold: true,
            size: 19,
            alignment: AlignmentType.LEFT,
            spaceBefore: 180,
            spaceAfter: 160,
          }),
          buildSignatureRow([
            report.secretaryName || 'الكاتب(ة) العام(ة)',
            `مدير المركز (${settings.directorName})`,
            `رئيسة الجمعية وخاتمها (${settings.presidentName})`,
          ]),
        ],
      },
    ],
  });
  await saveDocx(doc, `التقرير_الأدبي_${report.reportNumber.replace(/[/\\]/g, '-')}.docx`);
}

/* ==================== 15. وثائق ورسائل ملف الدعم الإداري ==================== */
export async function exportOfficialDossierDocx(
  settings: AssociationSettings,
  beneficiaries: Beneficiary[],
  staff: MedicalStaff[],
  formId: 'm1' | 'm3' | 'm4' | 'm5' | 'm6',
  programs: { a: boolean; b: boolean; c: boolean } = { a: true, b: false, c: false }
): Promise<void> {
  const total = beneficiaries.length;
  const females = beneficiaries.filter((b) => b.gender === 'أنثى').length;
  const femalePct = computePercentage(females, total);
  const femalePctNum = total > 0 ? (females / total) * 100 : 0;
  const countSpecialty = (keyword: string) =>
    staff.filter((s) => s.specialty.includes(keyword)).length;

  let bodyChildren: Array<Paragraph | Table> = [];
  let fileLabel = 'ملف_الدعم';

  if (formId === 'm1') {
    fileLabel = 'طلب_الدعم_الإداري';
    bodyChildren = [
      p('وثيقة إدارية — طلب الدعم', { bold: true, size: 18, color: '475569', spaceBefore: 120 }),
      p('مــــن', { bold: true, size: 22, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 140 }),
      p(`السيد(ة) رئيس(ة) ${settings.associationNameAr} (${settings.presidentName})`, { bold: true, size: 21, color: '102A43', alignment: AlignmentType.CENTER }),
      p('إلــــى', { bold: true, size: 22, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 120 }),
      p('السيد مدير التعاون الوطني', { bold: true, size: 21, color: '102A43', alignment: AlignmentType.CENTER, spaceAfter: 160 }),
      p('الموضوع: طلب دعم تحسين ظروف تمدرس الأطفال في وضعية إعاقة.', { bold: true, size: 22, color: '102A43', spaceAfter: 100 }),
      p(`في إطار "صندوق دعم الحماية الاجتماعية والتماسك الاجتماعي"، تتقدم ${settings.associationNameAr} بطلب دعم تحسين ظروف تمدرس الأشخاص في وضعية إعاقة المعوزين منهم، وذلك في إطار برنامج:`, { size: 21, spaceAfter: 120 }),
      p(`أ- برنامج للخدمات التربوية والتأهيلية والتكوينية والعلاجية الوظيفية داخل المؤسسة المتخصصة. ${programs.a ? '(مختار)' : ''}`, { bold: programs.a, size: 20, spaceAfter: 80 }),
      p(`ب- برنامج للخدمات التربوية والتأهيلية والعلاجية الوظيفية لدعم الإدماج المدرسي داخل المؤسسات التعليمية العمومية. ${programs.b ? '(مختار)' : ''}`, { bold: programs.b, size: 20, spaceAfter: 80 }),
      p(`ت- برنامج للخدمات العلاجية الوظيفية التكميلية داخل المؤسسة المتخصصة. ${programs.c ? '(مختار)' : ''}`, { bold: programs.c, size: 20, spaceAfter: 180 }),
      buildSignatureRow([`توقيع رئيس(ة) الجمعية وخاتم الجمعية (${settings.presidentName})`]),
    ];
  } else if (formId === 'm3') {
    fileLabel = 'تصريح_بالشرف';
    bodyChildren = [
      p('وثيقة إدارية — تصريح بالشرف', { bold: true, size: 18, color: '475569', spaceBefore: 120 }),
      p('تصريح بالشرف', { bold: true, size: 30, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 180, spaceAfter: 180 }),
      p('أنا الموقع(ة) أسفله :', { size: 21, spaceAfter: 60 }),
      p(`السيد(ة) : ${settings.presidentName}`, { bold: true, size: 21, spaceAfter: 60 }),
      p(`بصفتي رئيس(ة) جمعية: ${settings.associationNameAr}`, { bold: true, size: 21, spaceAfter: 140 }),
      p('ألتزم بأن لا يوجه أي دعم مالي من أي جهة عمومية أو خصوصية، لتغطية نفس تعويضات الأطر ولنفس الفترة الزمنية ولنفس الخدمات المندرجة في الدليل المسطري لدعم التمدرس المندرج في إطار صندوق دعم الحماية الاجتماعية والتماسك الاجتماعي.', { bold: true, size: 21, spaceAfter: 200 }),
      buildSignatureRow([`توقيع رئيس(ة) الجمعية وخاتم الجمعية — مصادق عليه (${settings.presidentName})`]),
    ];
  } else if (formId === 'm4') {
    fileLabel = 'التخصص_والمجال_الترابي';
    bodyChildren = [
      p('بطاقة التخصص والمجال الترابي لتدخل الجمعية', { bold: true, size: 26, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 140, spaceAfter: 120 }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        visuallyRightToLeft: true,
        rows: [
          new TableRow({ children: [cell(`اسم الجمعية: ${settings.associationNameAr}`, { bold: true, columnSpan: 4, fill: 'F8FAFC', alignment: AlignmentType.RIGHT })] }),
          new TableRow({
            children: [
              cell('الإعاقة السائدة ضمن الفئة المستفيدة', { bold: true, fill: 'E6F4F1', alignment: AlignmentType.RIGHT }),
              cell(
                OFFICIAL_DISABILITY_CODES.map(
                  (c) => `- ${DISABILITY_TYPE_LABELS[c].footnote} : ${beneficiaries.filter((b) => b.disabilityType === c).length}`
                ).join('\n'),
                { columnSpan: 3, alignment: AlignmentType.RIGHT }
              ),
            ],
          }),
          new TableRow({
            children: [
              cell('المجال الترابي لتدخل الجمعية', { bold: true, fill: 'E6F4F1', alignment: AlignmentType.RIGHT }),
              cell(`الجهة: ${settings.region} · الإقليم: ${settings.province} (${settings.city})`, { columnSpan: 3, alignment: AlignmentType.RIGHT }),
            ],
          }),
          new TableRow({
            children: [
              cell(`المستفيدون: ${total} | الإناث: ${females} (${femalePct}%)`, { bold: true, fill: 'F1F5F9', alignment: AlignmentType.RIGHT }),
              cell(`أقل من 50% ${femalePctNum < 50 ? '☑' : '☐'}`, { bold: true }),
              cell(`يساوي 50% ${femalePctNum === 50 ? '☑' : '☐'}`, { bold: true }),
              cell(`أكبر من 50% ${femalePctNum > 50 ? '☑' : '☐'}`, { bold: true }),
            ],
          }),
        ],
      }),
      buildSignatureRow([`توقيع وخاتم رئيس(ة) الجمعية (${settings.presidentName})`]),
    ];
  } else if (formId === 'm5') {
    fileLabel = 'القدرات_التدبيرية';
    bodyChildren = [
      p('القدرات التدبيرية للجمعية', { bold: true, size: 26, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 140, spaceAfter: 120 }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        visuallyRightToLeft: true,
        rows: [
          new TableRow({ children: [cell(`اسم الجمعية: ${settings.associationNameAr} — الإجمالي: ${total} مستفيد`, { bold: true, columnSpan: 7, fill: 'F8FAFC', alignment: AlignmentType.RIGHT })] }),
          new TableRow({
            children: [
              cell('سلة الخدمات', { bold: true, fill: '102A43', color: 'FFFFFF' }),
              cell('تصحيح النطق', { bold: true, fill: 'E6F4F1' }),
              cell('الترويض الطبي', { bold: true, fill: 'E6F4F1' }),
              cell('العلاج الوظيفي', { bold: true, fill: 'E6F4F1' }),
              cell('النفس حركي', { bold: true, fill: 'E6F4F1' }),
              cell('الدعم النفسي', { bold: true, fill: 'E6F4F1' }),
              cell('التربية الخاصة', { bold: true, fill: 'E6F4F1' }),
            ],
          }),
          new TableRow({
            children: [
              cell('عدد الأطر المنجزة للخدمات', { bold: true }),
              cell(String(countSpecialty('النطق')), { bold: true, rtl: false }),
              cell(String(countSpecialty('الطبي')), { bold: true, rtl: false }),
              cell(String(countSpecialty('الوظيفي')), { bold: true, rtl: false }),
              cell(String(countSpecialty('حركي')), { bold: true, rtl: false }),
              cell(String(countSpecialty('النفس')), { bold: true, rtl: false }),
              cell(String(countSpecialty('التربية')), { bold: true, rtl: false }),
            ],
          }),
        ],
      }),
      buildSignatureRow([`توقيع وخاتم رئيس(ة) الجمعية (${settings.presidentName})`]),
    ];
  } else {
    fileLabel = 'التزام_تيسير_الزيارات';
    bodyChildren = [
      p('وثيقة إدارية — التزام بتيسير الزيارات', { bold: true, size: 18, color: '475569', spaceBefore: 120 }),
      p('التزام', { bold: true, size: 30, color: '102A43', alignment: AlignmentType.CENTER, spaceBefore: 180, spaceAfter: 180 }),
      p('أشهد أنا الموقع(ة) أسفله :', { size: 21, spaceAfter: 60 }),
      p(`الاسم الكامل: ${settings.presidentName}`, { bold: true, size: 21, spaceAfter: 60 }),
      p(`رئيس(ة) جمعية: ${settings.associationNameAr}`, { bold: true, size: 21, spaceAfter: 140 }),
      p('أن ألتزم بمد لجن الزيارة التابعة للقطب الاجتماعي بالوثائق الضرورية، وأن أعمل على تيسير الزيارات الميدانية للاطلاع على الخدمات المنصوص عليها في الاتفاقية المبرمة مع التعاون الوطني في إطار خدمات صندوق دعم الحماية الاجتماعية والتماسك الاجتماعي.', { bold: true, size: 21, spaceAfter: 200 }),
      buildSignatureRow([`توقيع وخاتم الجمعية (${settings.presidentName})`]),
    ];
  }

  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 560, bottom: 560, left: 640, right: 640 } } },
        children: [buildLetterhead(settings), ...bodyChildren],
      },
    ],
  });
  await saveDocx(doc, `${fileLabel}.docx`);
}


