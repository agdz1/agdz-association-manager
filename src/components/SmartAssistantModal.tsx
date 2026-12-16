import React, { useMemo, useState } from 'react';
import { BookOpen, Bot, Check, Copy, Send, Sparkles, X } from 'lucide-react';
import type {
  AssociationSettings,
  AttendanceRecord,
  Beneficiary,
  FinancialReceipt,
  FinancialTransaction,
  IndividualProject,
  MedicalStaff,
} from '../types';
import { computePercentage, formatMoney } from '../utils/tafqeet';
import { SMART_LIBRARY_BLOCKS } from '../utils/smartReportLibrary';

interface SmartAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AssociationSettings;
  beneficiaries: Beneficiary[];
  staff: MedicalStaff[];
  receipts: FinancialReceipt[];
  transactions: FinancialTransaction[];
  attendanceRecords: AttendanceRecord[];
  projects: IndividualProject[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const BUILTIN_GUIDES = [
  {
    id: 'guide_autism',
    title: 'دليل مواكبة اضطراب طيف التوحد (A)',
    category: 'دليل تربوي',
    content:
      'يوصى باعتماد التواصل البصري والبطاقات المصورة (PECS)، وتنظيم الفضاء والزمن بجدول واضح، وتقليص المشتتات الحسية، مع إشراك الأسرة في تعميم المكتسبات المنزلية.',
  },
  {
    id: 'guide_imc',
    title: 'دليل مواكبة الشلل الدماغي (I)',
    category: 'دليل شبه طبي',
    content:
      'يركز التدخل على الترويض الطبي المنتظم للوقاية من التقلصات العضلية، والعلاج الوظيفي لتحسين استقلالية اليدين، وتكييف وضعية الجلوس داخل القسم.',
  },
  {
    id: 'guide_trisomy',
    title: 'دليل مواكبة التثلث الصبغي 21 (T)',
    category: 'دليل تربوي',
    content:
      'يستحسن تجزئة المهام التعليمية إلى خطوات قصيرة وملموسة، والاعتماد على التكرار الإيجابي، وتقوية النطق والعضلات الدقيقة عبر أنشطة اللعب الهادف.',
  },
  {
    id: 'tpl_correspondence',
    title: 'صيغة مراسلة رسمية موجهة للسلطات / الشركاء',
    category: 'نموذج مراسلة',
    content:
      'سلام تام بوجود مولانا الإمام، وبعد؛ في إطار الشراكة والتعاون القائم بين جمعية أكدز لذوي الاحتياجات الخاصة ومؤسستكم الموقرة للنهوض بأوضاع الأطفال في وضعية إعاقة، يشرفنا أن نلتمس من سيادتكم...',
  },
];

export const SmartAssistantModal: React.FC<SmartAssistantModalProps> = ({
  isOpen,
  onClose,
  settings,
  beneficiaries,
  staff,
  receipts,
  transactions,
  attendanceRecords,
  projects,
}) => {
  const [tab, setTab] = useState<'chat' | 'library'>('chat');
  const [input, setInput] = useState('');
  const [libSearch, setLibSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `مرحباً بك في المساعد الذكي المحلي لـ ${settings.associationNameAr}. أعمل دون إنترنت بالاعتماد على قاعدة البيانات الحية والمكتبة الداخلية. اسألني عن الإحصائيات، المالية، الغياب، أو تصفح المكتبة الجاهزة.`,
    },
  ]);

  const smartCtx = useMemo(
    () => ({ settings, beneficiaries, staff, attendanceRecords }),
    [settings, beneficiaries, staff, attendanceRecords]
  );

  if (!isOpen) return null;

  const answerQuestion = (qRaw: string): string => {
    const q = qRaw.toLowerCase();
    const totalBen = beneficiaries.length;
    const females = beneficiaries.filter((b) => b.gender === 'أنثى').length;
    const femalePct = computePercentage(females, totalBen);
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayAtt = attendanceRecords.filter((r) => r.date === todayStr);
    const todayAbsentBen = todayAtt.filter((r) => r.personType === 'beneficiary' && r.status === 'absent').length;

    const totalIncome = transactions.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0);
    const totalExpense =
      transactions.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0) +
      receipts.reduce((s, r) => s + r.amount, 0);
    const net = totalIncome - totalExpense;
    const missingReceipts = transactions.filter((t) => t.kind === 'expense' && !t.hasReceipt);

    if (q.includes('مستفيد') || q.includes('إناث') || q.includes('عدد') || q.includes('طفل')) {
      const deep = beneficiaries.filter((b) => b.disabilitySeverity === 'عميقة').length;
      const mod = beneficiaries.filter((b) => b.disabilitySeverity === 'متوسطة').length;
      const light = beneficiaries.filter((b) => b.disabilitySeverity === 'خفيفة').length;
      return `إجمالي المستفيدين المسجلين حالياً هو ${totalBen} مستفيداً (${females} إناث بنسبة ${femalePct}%، و${totalBen - females} ذكور). توزيع درجات الإعاقة: عميقة (${deep})، متوسطة (${mod})، خفيفة (${light}).`;
    }

    if (q.includes('مال') || q.includes('رصيد') || q.includes('مداخيل') || q.includes('مصاريف') || q.includes('توصل')) {
      return `الوضعية المالية الدقيقة:\n• إجمالي المداخيل: ${formatMoney(totalIncome)} درهم\n• إجمالي المصاريف (بما فيها الإشهادات): ${formatMoney(totalExpense)} درهم\n• الرصيد الصافي المتبقي: ${formatMoney(net)} درهم\n• مصاريف بدون توصل: ${missingReceipts.length} عمليات.`;
    }

    if (q.includes('غياب') || q.includes('حضور') || q.includes('مواظب')) {
      return `إحصائيات المواظبة ليوم ${todayStr}: تم تسجيل ${todayAtt.length} سجل، منها ${todayAbsentBen} حالات غياب غير مبرر لدى المستفيدين.`;
    }

    if (q.includes('أطر') || q.includes('مربي') || q.includes('طاقم') || q.includes('موظف')) {
      return `يضم المركز حالياً ${staff.length} عضواً في الطاقم (أطر طبية وشبه طبية، مربيات، عاملات، وإدارة).`;
    }

    if (q.includes('تربو') || q.includes('مشروع') || q.includes('جذاذ')) {
      const projectIds = new Set(projects.map((p) => p.beneficiaryId));
      const missing = beneficiaries.filter((b) => !projectIds.has(b.id)).length;
      return `تم إعداد ${projects.length} مشروعاً تربوياً فردياً، وهناك ${missing} مستفيدين لم يُربط لهم مشروع فردي بعد.`;
    }

    return `ملخص سريع من قاعدة البيانات:\n• المستفيدون: ${totalBen} (${femalePct}% إناث)\n• الطاقم: ${staff.length}\n• الرصيد المالي الصافي: ${formatMoney(net)} درهم\n• المشاريع الفردية: ${projects.length}\n\nجرب سؤالي عن: "المستفيدين"، "المالية والرصيد"، "الغياب اليوم"، أو "الأطر".`;
  };

  const handleSend = (text?: string) => {
    const query = (text ?? input).trim();
    if (!query) return;
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: query };
    const botMsg: ChatMessage = { id: `a-${Date.now() + 1}`, role: 'assistant', text: answerQuestion(query) };
    setMessages((prev) => [...prev, userMsg, botMsg]);
    if (!text) setInput('');
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const libraryEntries = [
    ...BUILTIN_GUIDES.map((g) => ({ id: g.id, title: g.title, category: g.category, text: g.content })),
    ...SMART_LIBRARY_BLOCKS.filter((b) => b.kind === 'text').map((b) => {
      const rawHtml = b.buildHtml(smartCtx);
      const plain = rawHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return { id: b.id, title: b.title, category: b.category, text: plain };
    }),
  ].filter(
    (item) =>
      !libSearch.trim() ||
      item.title.includes(libSearch.trim()) ||
      item.category.includes(libSearch.trim()) ||
      item.text.includes(libSearch.trim())
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" dir="rtl">
      <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col shadow-2xl border border-[#DCE3EC] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#102A43] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0F766E] flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base">المساعد الذكي والمكتبة الداخلية</h2>
              <p className="text-[11px] text-slate-300">يعمل محلياً 100% دون إنترنت · مرتبط ببيانات المركز الحية</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-[#DCE3EC] flex gap-2">
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'chat' ? 'bg-[#0F766E] text-white' : 'bg-white border border-[#DCE3EC] text-[#102A43]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>المساعد الفوري للبيانات</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('library')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'library' ? 'bg-[#0F766E] text-white' : 'bg-white border border-[#DCE3EC] text-[#102A43]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>المكتبة الداخلية ({libraryEntries.length})</span>
          </button>
        </div>

        {/* Content */}
        {tab === 'chat' ? (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC]">
              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-start' : 'justify-end'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                      m.role === 'user'
                        ? 'bg-[#102A43] text-white'
                        : 'bg-white border border-[#DCE3EC] text-[#102A43]'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
            </div>

            <div className="px-4 py-2 bg-white border-t border-[#DCE3EC] flex flex-wrap gap-1.5">
              {['كم عدد المستفيدين؟', 'ما هي الوضعية المالية والرصيد؟', 'إحصائيات الغياب اليوم', 'عدد الأطر والجانب التربوي'].map(
                (chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleSend(chip)}
                    className="px-2.5 py-1 rounded-full bg-[#E6F4F1] text-[#0F766E] text-[11px] font-semibold hover:bg-[#0F766E] hover:text-white transition cursor-pointer"
                  >
                    {chip}
                  </button>
                )
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="p-3 bg-white border-t border-[#DCE3EC] flex gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="اكتب سؤالك هنا (مثلاً: ما هو الرصيد المالي؟)..."
                className="flex-1 px-3.5 py-2 text-xs border border-[#DCE3EC] rounded-xl focus:outline-none focus:border-[#0F766E]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>إرسال</span>
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 p-4 space-y-3">
            <input
              type="text"
              value={libSearch}
              onChange={(e) => setLibSearch(e.target.value)}
              placeholder="ابحث في المكتبة الداخلية (التوحد، الشلل الدماغي، مراسلات، تقارير)..."
              className="w-full px-3.5 py-2 text-xs border border-[#DCE3EC] rounded-xl"
            />
            <div className="flex-1 overflow-y-auto space-y-2.5">
              {libraryEntries.map((item) => (
                <div key={item.id} className="p-3.5 rounded-xl border border-[#DCE3EC] bg-[#F8FAFC] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E6F4F1] text-[#0F766E] font-bold ml-2">
                        {item.category}
                      </span>
                      <span className="text-xs font-bold text-[#102A43]">{item.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(item.id, item.text)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#DCE3EC] text-[11px] font-medium text-[#102A43] hover:bg-[#E6F4F1] cursor-pointer"
                    >
                      {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-[#0F766E]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === item.id ? 'تم النسخ' : 'نسخ النص'}</span>
                    </button>
                  </div>
                  <p className="text-xs text-[#334155] leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
