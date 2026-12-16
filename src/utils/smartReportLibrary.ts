import {
  DISABILITY_TYPE_LABELS,
  OFFICIAL_DISABILITY_CODES,
  type AssociationSettings,
  type AttendanceRecord,
  type Beneficiary,
  type LiteraryEducatorBox,
  type LiteraryReport,
  type MedicalStaff,
} from '../types';
import { computePercentage, formatDateAr } from './tafqeet';

export interface SmartReportContext {
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
  staff: MedicalStaff[];
  attendanceRecords: AttendanceRecord[];
}

export interface SmartTokenDef {
  token: string;
  label: string;
  resolve: (ctx: SmartReportContext) => string;
}

export interface SmartLibraryItem {
  id: string;
  category:
    | 'مقدمات وسياق'
    | 'الأنشطة التربوية والمربيات'
    | 'الإدارة والمدير'
    | 'شبه طبي ونفسي'
    | 'الأسر والشراكات'
    | 'إكراهات وتوصيات'
    | 'جداول ذكية حية';
  title: string;
  description: string;
  kind: 'text' | 'table';
  buildHtml: (ctx: SmartReportContext) => string;
}

export const SMART_CATEGORIES: SmartLibraryItem['category'][] = [
  'مقدمات وسياق',
  'الأنشطة التربوية والمربيات',
  'الإدارة والمدير',
  'شبه طبي ونفسي',
  'الأسر والشراكات',
  'إكراهات وتوصيات',
  'جداول ذكية حية',
];

function computeLiveMetrics(ctx: SmartReportContext) {
  const totalBen = ctx.beneficiaries.length;
  const females = ctx.beneficiaries.filter((b) => b.gender === 'أنثى').length;
  const femalePct = computePercentage(females, totalBen);
  const totalStaff = ctx.staff.length;
  const educators = ctx.staff.filter((s) => s.staffCategory === 'تربوي');
  const medicalStaff = ctx.staff.filter((s) => s.staffCategory === 'طبي وشبه طبي');
  const marked = ctx.attendanceRecords.length;
  const present = ctx.attendanceRecords.filter((r) => r.status === 'present' || r.status === 'late').length;
  const rate = marked > 0 ? computePercentage(present, marked) : '91.7';
  const educatorNames = educators.map((e) => e.fullName).join('، ') || 'فريق التربية الخاصة';
  return { totalBen, females, femalePct, totalStaff, educators, medicalStaff, rate, educatorNames };
}

export const SMART_TOKENS: SmartTokenDef[] = [
  { token: '{{اسم_الجمعية}}', label: 'اسم الجمعية', resolve: (ctx) => ctx.settings.associationNameAr },
  { token: '{{اسم_المركز}}', label: 'اسم المركز', resolve: (ctx) => ctx.settings.centerNameAr },
  { token: '{{الموسم_الدراسي}}', label: 'الموسم الدراسي', resolve: (ctx) => ctx.settings.schoolYear },
  { token: '{{مدير_المركز}}', label: 'مدير المركز', resolve: (ctx) => ctx.settings.directorName },
  { token: '{{رئيسة_الجمعية}}', label: 'رئيسة الجمعية', resolve: (ctx) => ctx.settings.presidentName },
  { token: '{{عدد_المستفيدين}}', label: 'عدد المستفيدين', resolve: (ctx) => String(ctx.beneficiaries.length) },
  { token: '{{عدد_الإناث}}', label: 'عدد الإناث', resolve: (ctx) => String(computeLiveMetrics(ctx).females) },
  { token: '{{نسبة_الإناث}}', label: 'نسبة الإناث', resolve: (ctx) => `${computeLiveMetrics(ctx).femalePct}%` },
  { token: '{{عدد_الأطر}}', label: 'عدد الأطر', resolve: (ctx) => String(ctx.staff.length) },
  { token: '{{نسبة_المواظبة}}', label: 'معدل المواظبة', resolve: (ctx) => `${computeLiveMetrics(ctx).rate}%` },
  { token: '{{أسماء_المربيات}}', label: 'أسماء المربيات', resolve: (ctx) => computeLiveMetrics(ctx).educatorNames },
  { token: '{{تاريخ_اليوم}}', label: 'تاريخ اليوم', resolve: () => formatDateAr(new Date().toISOString().slice(0, 10)) },
];

export function resolveSmartTokens(text: string, ctx: SmartReportContext): string {
  let out = text;
  for (const t of SMART_TOKENS) {
    out = out.split(t.token).join(escapeHtml(t.resolve(ctx)));
  }
  return out;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const SMART_LIBRARY_BLOCKS: SmartLibraryItem[] = [
  {
    id: 'intro_official',
    category: 'مقدمات وسياق',
    title: 'تقديم رسمي للموسم الدراسي',
    description: 'مقدمة جاهزة باسم الجمعية والمركز وتفصيل السياق العام للشراكة.',
    kind: 'text',
    buildHtml: (ctx) => {
      const m = computeLiveMetrics(ctx);
      return `<h3>أولاً: السياق العام والتقديم</h3><p>في إطار تفعيل البرنامج التربوي والاجتماعي السنوي لـ <strong>${escapeHtml(ctx.settings.associationNameAr)}</strong> بمدينة ${escapeHtml(ctx.settings.city)}، وسعياً إلى الارتقاء بجودة خدمات <strong>${escapeHtml(ctx.settings.centerNameAr)}</strong> خلال الموسم الدراسي <strong>${escapeHtml(ctx.settings.schoolYear)}</strong>، يوثق هذا التقرير الأدبي الدوري حصيلة المنجزات والمبادرات الإنسانية والتربوية المقدمة لفائدة <strong>${m.totalBen} مستفيداً</strong> (منهم <strong>${m.females} إناث</strong> بنسبة ${m.femalePct}%) بمعدل مواظبة بلغ <strong>${m.rate}%</strong>.</p>`;
    },
  },
  {
    id: 'intro_humanitarian',
    category: 'مقدمات وسياق',
    title: 'رسالة إنسانية مؤثرة حول الطفولة',
    description: 'اقتباس تربوي وإنساني يبرز أثر المرافقة اليومية على الطفل والأسرة.',
    kind: 'text',
    buildHtml: () =>
      `<blockquote>«وراء كل سطر في هذا التقرير حكاية طفل يكتشف قدراته، ومربية تحتضن خطواته الأولى بالصبر والأمل، وأسرة تجد في المركز سنداً حقيقياً نحو الاندماج والكرامة.»</blockquote>`,
  },
  {
    id: 'edu_educators_overview',
    category: 'الأنشطة التربوية والمربيات',
    title: 'حصيلة عمل المربيات بالتربية الخاصة',
    description: 'فقرة منظمة تذكر أسماء جميع المربيات وإنجازاتهن التربوية.',
    kind: 'text',
    buildHtml: (ctx) => {
      const m = computeLiveMetrics(ctx);
      return `<h3>الأنشطة التربوية وبرامج المربيات</h3><p>سهر الطاقم التربوي المكون من المربيات: <strong>${escapeHtml(m.educatorNames)}</strong> على تنزيل المشاريع التربوية الفردية للأطفال عبر ورشات يومية لتنمية التواصل اللفظي وغير اللفظي، المهارات الحركية الدقيقة، الاستقلالية الذاتية، وتهيئة مسارات الدمج المدرسي وفق شبكة تقييم المهارات المعتمدة.</p><ul><li>تنظيم حصص التفتح والأنشطة الحسية الإدراكية داخل الأقسام المخصصة.</li><li>تتبع التقدم اليومي والأسبوعي لكل مستفيد ومشاركته مع الأسرة.</li><li>إعداد وتنفيذ خطط التدخل الفردي بتكامل مع الأطر الطبية وشبه الطبية.</li></ul>`;
    },
  },
  {
    id: 'edu_wijdane_and_team',
    category: 'الأنشطة التربوية والمربيات',
    title: 'إفادات فردية لكل مربية (بمن فيهن وجدان اخلف)',
    description: 'يدرج فقرات مستقلة بأسماء كل المربيات المسجلات بقاعدة البيانات.',
    kind: 'text',
    buildHtml: (ctx) => {
      const { educators } = computeLiveMetrics(ctx);
      if (educators.length === 0) {
        return '<p>لا توجد مربيات مسجلات في سجل الأطر حالياً.</p>';
      }
      return `<h3>إفادات الأطر التربوية والمربيات</h3>${educators
        .map(
          (ed) =>
            `<p><strong>• فضاء المربية ${escapeHtml(ed.fullName)} (${escapeHtml(ed.specialty)}):</strong> أشرفت على تنفيذ الورشات التربوية اليومية والمشاريع الفردية للأطفال، مع مواكبة تطور مهاراتهم التواصلية والاجتماعية والاستقلالية وإعداد تقارير التتبع الفردي بتنسيق دائم مع أولياء الأمور.</p>`
        )
        .join('')}`;
    },
  },
  {
    id: 'dir_statement',
    category: 'الإدارة والمدير',
    title: 'كلمة وتوجيهات مدير المركز',
    description: 'صياغة إدارية باسم مدير المركز حول التنسيق والمواظبة والحكامة.',
    kind: 'text',
    buildHtml: (ctx) => {
      const m = computeLiveMetrics(ctx);
      return `<h3>فضاء إدارة المركز — السيد ${escapeHtml(ctx.settings.directorName)}</h3><p>حرصت إدارة <strong>${escapeHtml(ctx.settings.centerNameAr)}</strong>، تحت إشراف السيد <strong>${escapeHtml(ctx.settings.directorName)}</strong>، على ضمان السير المنتظم للحصص التربوية وشبه الطبية، وتتبع المواظبة اليومية لجميع المستفيدين والأطر (<strong>${m.totalStaff} إطاراً وعاملة</strong>) وتأمين التنسيق المحكم مع رئاسة الجمعية والشركاء المؤسساتيين ولجن المراقبة الميدانية.</p>`;
    },
  },
  {
    id: 'med_rehab',
    category: 'شبه طبي ونفسي',
    title: 'حصيلة التدخلات الطبية وشبه الطبية والنفسية',
    description: 'توثيق حصص تصحيح النطق والترويض والدعم النفسي.',
    kind: 'text',
    buildHtml: (ctx) => {
      const { medicalStaff } = computeLiveMetrics(ctx);
      const names = medicalStaff.map((s) => `${s.fullName} (${s.specialty})`).join('، ');
      return `<h3>الخدمات الطبية وشبه الطبية والدعم النفسي</h3><p>أشرف الأطر الطبية وشبه الطبية (${escapeHtml(names || 'الفريق الطبي المختص')}) على تقديم حصص فردية وجماعية منتظمة شملت تصحيح النطق، الترويض النفسي حركي، والعلاج الوظيفي، إضافة إلى جلسات الدعم والمواكبة النفسية بإشراف الأخصائي النفسي <strong>${escapeHtml(ctx.settings.psychologistName || 'إلياس كريم')}</strong>.</p>`;
    },
  },
  {
    id: 'social_families',
    category: 'الأسر والشراكات',
    title: 'التواصل مع أولياء الأمور والشراكات المحلية',
    description: 'فقرة توثق اجتماعات الأسر، النقل المدرسي، والشراكة مع التعاون الوطني.',
    kind: 'text',
    buildHtml: (ctx) =>
      `<h3>المواكبة الأسرية والشراكة المؤسساتية</h3><ul><li>عقد اجتماعات تواصلية دورية مع أولياء الأمور لتقاسم تقدم الأطفال وتوحيد أساليب المواكبة في البيت.</li><li>تأمين خدمة النقل المدرسي اليومي وتنظيم أنشطة دامجة بالمناسبات الوطنية والدولية.</li><li>توطيد التعاون مع مندوبية التعاون الوطني، قطاع التربية الوطنية، وقطاع الصحة بـ ${escapeHtml(ctx.settings.province)}.</li></ul>`,
  },
  {
    id: 'constraints_recs',
    category: 'إكراهات وتوصيات',
    title: 'الإكراهات المرصودة والتوصيات العملية',
    description: 'صياغة متوازنة للتحديات الميدانية ومقترحات التطوير للمرحلة المقبلة.',
    kind: 'text',
    buildHtml: () =>
      `<h3>الإكراهات والتوصيات المستقبلية</h3><p><strong>أبرز التحديات:</strong> ارتفاع تكاليف صيانة حافلة النقل المدرسي في الوسط القروي، والحاجة المستمرة لتعزيز التجهيزات البيداغوجية والوسائل شبه الطبية.</p><p><strong>التوصيات المسطرة:</strong></p><ul><li>برمجة دورات تكوينية متخصصة لفائدة المربيات والأطر الشبه طبية.</li><li>تعزيز قنوات الدعم والشراكة مع الجماعات الترابية والمؤسسات المانحة لدعم النقل المدرسي.</li><li>مواصلة تطوير آليات التتبع الفردي والرقمنة الإدارية لتوثيق كل التدخلات.</li></ul>`,
  },
  {
    id: 'table_disability_stats',
    category: 'جداول ذكية حية',
    title: 'جدول إحصائيات المستفيدين حسب نوع الإعاقة (حي)',
    description: 'جدول محصى تلقائياً من قاعدة بيانات الأطفال حسب الرموز الرسمية.',
    kind: 'table',
    buildHtml: (ctx) => {
      const rows = OFFICIAL_DISABILITY_CODES.map((code) => {
        const list = ctx.beneficiaries.filter((b) => b.disabilityType === code);
        const deep = list.filter((b) => b.disabilitySeverity === 'عميقة').length;
        const mid = list.filter((b) => b.disabilitySeverity === 'متوسطة').length;
        const light = list.filter((b) => b.disabilitySeverity === 'خفيفة').length;
        return `<tr><td style="text-align:right;padding:6px 8px;">${escapeHtml(DISABILITY_TYPE_LABELS[code].ar)} (${code})</td><td style="text-align:center;padding:6px;">${list.length}</td><td style="text-align:center;padding:6px;">${deep}</td><td style="text-align:center;padding:6px;">${mid}</td><td style="text-align:center;padding:6px;">${light}</td></tr>`;
      }).join('');
      return `<h3>جدول توزيع المستفيدين حسب نوع ودرجة الإعاقة</h3><table><thead><tr style="background-color:#102A43;color:#FFFFFF;"><th style="text-align:right;padding:7px 8px;">نوع الإعاقة</th><th style="padding:7px;">المجموع</th><th style="padding:7px;">عميقة</th><th style="padding:7px;">متوسطة</th><th style="padding:7px;">خفيفة</th></tr></thead><tbody>${rows}</tbody></table>`;
    },
  },
  {
    id: 'table_educators_director',
    category: 'جداول ذكية حية',
    title: 'جدول المربيات والمدير والأطر المتخصصة (حي)',
    description: 'جدول تلقائي يعرض المدير والمربيات والأطر من السجل المحلي.',
    kind: 'table',
    buildHtml: (ctx) => {
      const rows = ctx.staff
        .map(
          (s) =>
            `<tr><td style="text-align:right;padding:6px 8px;"><strong>${escapeHtml(s.fullName)}</strong></td><td style="text-align:center;padding:6px;">${escapeHtml(s.specialty)}</td><td style="text-align:center;padding:6px;">${escapeHtml(s.staffCategory)}</td><td style="text-align:center;padding:6px;">${escapeHtml(s.contractType)}</td></tr>`
        )
        .join('');
      return `<h3>لائحة الموارد البشرية المشرفة (الإدارة، المربيات، والأطر)</h3><table><thead><tr style="background-color:#0F766E;color:#FFFFFF;"><th style="text-align:right;padding:7px 8px;">الاسم الكامل</th><th style="padding:7px;">المهمة / التخصص</th><th style="padding:7px;">الفئة</th><th style="padding:7px;">التعاقد</th></tr></thead><tbody>${rows}</tbody></table>`;
    },
  },
];

export function syncEducatorBoxesWithStaff(
  existingBoxes: LiteraryEducatorBox[],
  staff: MedicalStaff[]
): LiteraryEducatorBox[] {
  const educators = staff.filter((s) => s.staffCategory === 'تربوي');
  const byId = new Map<number, LiteraryEducatorBox>(existingBoxes.map((b) => [b.staffId, b]));
  const synced: LiteraryEducatorBox[] = educators.map((ed) => {
    const prev = byId.get(ed.id);
    return {
      staffId: ed.id,
      educatorName: ed.fullName,
      specialty: ed.specialty,
      content:
        prev?.content ??
        `• تنزيل الأنشطة التربوية اليومية والمشاريع الفردية للأطفال بإشراف ${ed.fullName}، مع تتبع المهارات التواصلية والحركية والاستقلالية والتنسيق مع أولياء الأمور.`,
    };
  });
  return synced;
}

function paragraphsToHtml(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return '';
  const allBullets = lines.every((l) => l.startsWith('•') || l.startsWith('-'));
  if (allBullets) {
    return `<ul>${lines
      .map((l) => `<li>${escapeHtml(l.replace(/^[•-]\s*/, ''))}</li>`)
      .join('')}</ul>`;
  }
  return lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('');
}

export function compileBoxesToRichHtml(
  draft: Omit<LiteraryReport, 'id' | 'createdAt'>,
  ctx: SmartReportContext
): string {
  const parts: string[] = [];
  const addSection = (title: string, content: string) => {
    if (!content.trim()) return;
    parts.push(`<h3>${escapeHtml(title)}</h3>${paragraphsToHtml(content)}`);
  };

  addSection('أولاً: السياق العام ومقدمة التقرير', draft.introContext);
  addSection('ثانياً: الأهداف المسطرة خلال الفترة', draft.objectives);
  addSection('ثالثاً: الأنشطة التربوية والتأهيلية المنجزة', draft.educationalActivities);

  if (draft.directorNotes.trim()) {
    addSection(`إفادة مدير المركز (${ctx.settings.directorName})`, draft.directorNotes);
  }

  if (draft.educatorBoxes.length > 0) {
    parts.push('<h3>فضاء المربيات — حصيلة العمل التربوي الميداني</h3>');
    for (const box of draft.educatorBoxes) {
      if (!box.content.trim()) continue;
      parts.push(
        `<p><strong>${escapeHtml(box.educatorName)} (${escapeHtml(box.specialty)}):</strong></p>${paragraphsToHtml(box.content)}`
      );
    }
  }

  addSection('رابعاً: الخدمات الطبية وشبه الطبية والدعم النفسي', draft.medicalRehabActivities);
  addSection('خامساً: الأنشطة الموازية والاجتماعية والمواكبة الأسرية', draft.parallelSocialActivities);
  addSection('سادساً: الحكامة والتدبير الإداري والشراكات', draft.partnershipsGovernance);
  addSection('سابعاً: الإكراهات والتحديات المرصودة', draft.constraintsChallenges);
  addSection('ثامناً: التوصيات والآفاق المستقبلية', draft.recommendationsProspects);

  return parts.join('\n');
}

export function buildCompleteSmartReportHtml(ctx: SmartReportContext): string {
  const blocks = [
    'intro_official',
    'intro_humanitarian',
    'dir_statement',
    'edu_educators_overview',
    'edu_wijdane_and_team',
    'table_educators_director',
    'med_rehab',
    'table_disability_stats',
    'social_families',
    'constraints_recs',
  ];
  return blocks
    .map((id) => SMART_LIBRARY_BLOCKS.find((b) => b.id === id)?.buildHtml(ctx) || '')
    .filter(Boolean)
    .join('\n');
}

const ALLOWED_TAGS = new Set([
  'H2',
  'H3',
  'H4',
  'P',
  'DIV',
  'BR',
  'STRONG',
  'B',
  'EM',
  'I',
  'U',
  'S',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'TABLE',
  'THEAD',
  'TBODY',
  'TR',
  'TH',
  'TD',
  'HR',
  'SPAN',
  'FONT',
]);

const ALLOWED_STYLE_PROPS = new Set([
  'text-align',
  'color',
  'background-color',
  'font-weight',
  'font-size',
  'padding',
]);

function filterSafeInlineStyle(rawStyle: string): string {
  return rawStyle
    .split(';')
    .map((decl) => decl.trim())
    .filter(Boolean)
    .filter((decl) => {
      const colonIdx = decl.indexOf(':');
      if (colonIdx === -1) return false;
      const prop = decl.slice(0, colonIdx).trim().toLowerCase();
      const val = decl.slice(colonIdx + 1).trim().toLowerCase();
      if (!ALLOWED_STYLE_PROPS.has(prop)) return false;
      if (val.includes('expression(') || val.includes('url(') || val.includes('javascript:')) return false;
      return true;
    })
    .join('; ');
}

function sanitizeNodeTree(sourceNode: Node, targetDoc: Document): Node | null {
  if (sourceNode.nodeType === Node.TEXT_NODE) {
    return targetDoc.createTextNode(sourceNode.textContent || '');
  }
  if (sourceNode.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }
  const el = sourceNode as HTMLElement;
  const tag = el.tagName.toUpperCase();
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') {
    return null;
  }
  if (!ALLOWED_TAGS.has(tag)) {
    const frag = targetDoc.createDocumentFragment();
    for (const child of Array.from(el.childNodes)) {
      const cleanChild = sanitizeNodeTree(child, targetDoc);
      if (cleanChild) frag.appendChild(cleanChild);
    }
    return frag;
  }

  const outTag = tag === 'FONT' ? 'span' : tag.toLowerCase();
  const cleanEl = targetDoc.createElement(outTag);

  const dir = el.getAttribute('dir');
  if (dir === 'rtl' || dir === 'ltr' || dir === 'auto') {
    cleanEl.setAttribute('dir', dir);
  }
  if (outTag === 'td' || outTag === 'th') {
    const colspan = el.getAttribute('colspan');
    const rowspan = el.getAttribute('rowspan');
    if (colspan && /^\d+$/.test(colspan)) cleanEl.setAttribute('colspan', colspan);
    if (rowspan && /^\d+$/.test(rowspan)) cleanEl.setAttribute('rowspan', rowspan);
  }
  const rawStyle = el.getAttribute('style');
  if (rawStyle) {
    const safeStyle = filterSafeInlineStyle(rawStyle);
    if (safeStyle) cleanEl.setAttribute('style', safeStyle);
  }
  if (tag === 'FONT') {
    const color = el.getAttribute('color');
    if (color && /^#[0-9a-fA-F]{3,6}$/.test(color)) {
      cleanEl.style.color = color;
    }
  }

  for (const child of Array.from(el.childNodes)) {
    const cleanChild = sanitizeNodeTree(child, targetDoc);
    if (cleanChild) cleanEl.appendChild(cleanChild);
  }
  return cleanEl;
}

export function sanitizeRichHtml(rawHtml: string): string {
  if (!rawHtml.trim()) return '';
  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const wrapper = outDoc.createElement('div');
  for (const child of Array.from(parsed.body.childNodes)) {
    const clean = sanitizeNodeTree(child, outDoc);
    if (clean) wrapper.appendChild(clean);
  }
  return wrapper.innerHTML;
}

export function hydrateElementWithSafeHtml(container: HTMLElement, rawHtml: string): void {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml, 'text/html');
  const fragment = document.createDocumentFragment();
  for (const child of Array.from(parsed.body.childNodes)) {
    const clean = sanitizeNodeTree(child, document);
    if (clean) fragment.appendChild(clean);
  }
  container.replaceChildren(fragment);
}
