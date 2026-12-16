import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Eye,
  FileDown,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Search,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  FINANCIAL_PURPOSES,
  type AssociationSettings,
  type FinancialReceipt,
  type FinancialTransaction,
  type FinancialTxKind,
  type ReceiptType,
} from '../types';
import { amountToArabicWords, formatDateAr, formatMoney } from '../utils/tafqeet';
import { OfficialHeader, OfficialSignatures } from '../components/OfficialHeader';
import { EditableSheet } from '../components/EditableSheet';
import { Modal } from '../components/Modal';
import { exportFinancialReceiptDocx } from '../utils/docxExport';
import { exportFinancialWorkbook, exportWorkbookXlsx, type ExcelOrOdsFormat } from '../utils/officeExport';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';

interface FinancialPageProps {
  settings: AssociationSettings;
  receipts: FinancialReceipt[];
  transactions?: FinancialTransaction[];
  onSave: (data: Omit<FinancialReceipt, 'id'>, id?: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onSaveTransaction?: (data: Omit<FinancialTransaction, 'id' | 'createdAt'>, id?: number) => Promise<void>;
  onDeleteTransaction?: (id: number) => Promise<void>;
}

const INCOME_CATEGORIES = [
  'التعاون الوطني',
  'المبادرة الوطنية للتنمية البشرية',
  'الجماعة الترابية',
  'مساهمات الأسر',
  'تبرعات ومساعدات',
  'أنشطة مدرة للدخل',
  'مداخيل أخرى',
];
const EXPENSE_CATEGORIES = ['تعويضات الأطر', 'النقل والوقود والزيوت', 'النظافة والصيانة', 'تجهيزات ومعدات', 'مصاريف إدارية وإعلامية', 'مصاريف أخرى'];

function createEmptyReceipt(settings: AssociationSettings, nextSeq: number, receiptType: ReceiptType = 'supplier'): Omit<FinancialReceipt, 'id'> {
  const year = new Date().getFullYear();
  return {
    receiptType,
    receiptNumber: `${String(nextSeq).padStart(2, '0')}/${year}`,
    beneficiaryName: '',
    identifier: '',
    amount: 0,
    amountInWords: '',
    checkNumber: '',
    bankName: 'البنك الشعبي - وكالة أكدز',
    purpose: receiptType === 'staff_indemnity' ? 'تعويض عن مهام التأطير' : 'وقود وزيوت',
    monthsCovered: receiptType === 'staff_indemnity' ? 'يناير - فبراير - مارس' : '',
    staffRole: receiptType === 'staff_indemnity' ? 'أخصائي(ة) في التربية الخاصة' : '',
    receiptDate: new Date().toISOString().slice(0, 10),
    city: settings.city,
    notes: '',
  };
}

export const FinancialPage: React.FC<FinancialPageProps> = ({
  settings,
  receipts,
  transactions = [],
  onSave,
  onDelete,
  onSaveTransaction,
  onDeleteTransaction,
}) => {
  const [finTab, setFinTab] = useState<'ledger' | 'receipts' | 'annual_report'>('ledger');
  const [txKindFilter, setTxKindFilter] = useState<'ALL' | FinancialTxKind>('ALL');
  const [txReceiptFilter, setTxReceiptFilter] = useState<'ALL' | 'yes' | 'no'>('ALL');
  const [txSearch, setTxSearch] = useState('');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txEditingId, setTxEditingId] = useState<number | undefined>(undefined);
  const [txForm, setTxForm] = useState<Omit<FinancialTransaction, 'id' | 'createdAt'>>({
    kind: 'expense',
    category: EXPENSE_CATEGORIES[0],
    title: '',
    partyName: '',
    amount: 0,
    hasReceipt: true,
    receiptRef: '',
    paymentMethod: 'شيك',
    txDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const [selectedId, setSelectedId] = useState<number>(receipts[0]?.id ?? 0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [form, setForm] = useState<Omit<FinancialReceipt, 'id'>>(createEmptyReceipt(settings, receipts.length + 1));
  const [autoTafqeet, setAutoTafqeet] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingSheet, setExportingSheet] = useState<ExcelOrOdsFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const activeReceipt = receipts.find((r) => r.id === selectedId) ?? receipts[0] ?? null;

  const openAdd = (type: ReceiptType) => {
    setEditingId(undefined);
    setAutoTafqeet(true);
    setForm(createEmptyReceipt(settings, receipts.length + 1, type));
    setModalOpen(true);
  };

  const openEdit = (r: FinancialReceipt) => {
    setEditingId(r.id);
    setAutoTafqeet(false);
    setForm({
      receiptType: r.receiptType || 'supplier',
      receiptNumber: r.receiptNumber,
      beneficiaryName: r.beneficiaryName,
      identifier: r.identifier,
      amount: r.amount,
      amountInWords: r.amountInWords,
      checkNumber: r.checkNumber,
      bankName: r.bankName,
      purpose: r.purpose,
      monthsCovered: r.monthsCovered || '',
      staffRole: r.staffRole || '',
      receiptDate: r.receiptDate,
      city: r.city,
      notes: r.notes,
    });
    setModalOpen(true);
  };

  const handleAmountChange = (raw: string) => {
    const val = Number(raw);
    const valid = Number.isFinite(val) && val >= 0 ? val : 0;
    setForm((prev) => ({
      ...prev,
      amount: valid,
      amountInWords: autoTafqeet ? amountToArabicWords(valid) : prev.amountInWords,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.beneficiaryName.trim() || form.amount <= 0) return;
    setSaving(true);
    try {
      await onSave(
        {
          ...form,
          amountInWords: form.amountInWords.trim() || amountToArabicWords(form.amount),
        },
        editingId
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDocx = async () => {
    if (!activeReceipt) return;
    setExportError(null);
    setExporting(true);
    try {
      await exportFinancialReceiptDocx(settings, activeReceipt);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير ملف Word.');
    } finally {
      setExporting(false);
    }
  };

  const handleSheetExport = async (fmt: ExcelOrOdsFormat) => {
    setExportError(null);
    setExportingSheet(fmt);
    try {
      await exportFinancialWorkbook(receipts, settings, fmt);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير السجل المالي.');
    } finally {
      setExportingSheet(null);
    }
  };

  const handlePdf = async () => {
    if (!activeReceipt) return;
    setExportError(null);
    setExportingPdf(true);
    try {
      await exportActivePrintContainerPdf(`إشهاد_مالي_${activeReceipt.receiptNumber}`, {
        landscape: false,
        singlePage: true,
        title: `إشهاد مالي - ${activeReceipt.receiptNumber}`,
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'تعذر تصدير ملف PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  // Accurate Financial Accounting Stats (Transactions + Receipts)
  const finStats = useMemo(() => {
    const incomeTxs = transactions.filter((t) => t.kind === 'income');
    const expenseTxs = transactions.filter((t) => t.kind === 'expense');
    const totalIncome = incomeTxs.reduce((s, t) => s + t.amount, 0);
    const totalTxExpense = expenseTxs.reduce((s, t) => s + t.amount, 0);
    const totalReceiptsAmount = receipts.reduce((s, r) => s + r.amount, 0);
    const totalExpense = totalTxExpense + totalReceiptsAmount;
    const netBalance = totalIncome - totalExpense;

    const withReceiptAmount =
      expenseTxs.filter((t) => t.hasReceipt).reduce((s, t) => s + t.amount, 0) + totalReceiptsAmount;
    const withoutReceiptAmount = expenseTxs.filter((t) => !t.hasReceipt).reduce((s, t) => s + t.amount, 0);
    const withoutReceiptCount = expenseTxs.filter((t) => !t.hasReceipt).length;

    return {
      totalIncome,
      totalExpense,
      netBalance,
      withReceiptAmount,
      withoutReceiptAmount,
      withoutReceiptCount,
      incomeCount: incomeTxs.length,
      expenseCount: expenseTxs.length + receipts.length,
    };
  }, [transactions, receipts]);

  const filteredTx = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((t) => {
      if (txKindFilter !== 'ALL' && t.kind !== txKindFilter) return false;
      if (txReceiptFilter === 'yes' && !t.hasReceipt) return false;
      if (txReceiptFilter === 'no' && t.hasReceipt) return false;
      if (q) {
        return (
          t.title.toLowerCase().includes(q) ||
          t.partyName.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.receiptRef.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, txKindFilter, txReceiptFilter, txSearch]);

  const openAddTx = (kind: FinancialTxKind) => {
    setTxEditingId(undefined);
    setTxForm({
      kind,
      category: kind === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
      title: '',
      partyName: '',
      amount: 0,
      hasReceipt: kind === 'income',
      receiptRef: '',
      paymentMethod: 'شيك',
      txDate: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    setTxModalOpen(true);
  };

  const openEditTx = (tx: FinancialTransaction) => {
    setTxEditingId(tx.id);
    setTxForm({
      kind: tx.kind,
      category: tx.category,
      title: tx.title,
      partyName: tx.partyName,
      amount: tx.amount,
      hasReceipt: tx.hasReceipt,
      receiptRef: tx.receiptRef,
      paymentMethod: tx.paymentMethod,
      txDate: tx.txDate,
      notes: tx.notes,
    });
    setTxModalOpen(true);
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveTransaction || !txForm.title.trim() || txForm.amount <= 0) return;
    setSaving(true);
    try {
      await onSaveTransaction(txForm, txEditingId);
      setTxModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const toggleTxReceipt = async (tx: FinancialTransaction) => {
    if (!onSaveTransaction) return;
    await onSaveTransaction(
      {
        kind: tx.kind,
        category: tx.category,
        title: tx.title,
        partyName: tx.partyName,
        amount: tx.amount,
        hasReceipt: !tx.hasReceipt,
        receiptRef: tx.receiptRef,
        paymentMethod: tx.paymentMethod,
        txDate: tx.txDate,
        notes: tx.notes,
      },
      tx.id
    );
  };

  const handleExportLedgerExcel = async () => {
    const headers = ['التاريخ', 'النوع', 'الفئة', 'البيان', 'الطرف / الجهة', 'المبلغ (درهم)', 'وسيلة الأداء', 'حالة التوصل', 'مرجع التوصل'];
    const rows = [
      ...transactions.map((t) => [
        t.txDate,
        t.kind === 'income' ? 'مدخول' : 'مصروف',
        t.category,
        t.title,
        t.partyName,
        t.amount,
        t.paymentMethod,
        t.hasReceipt ? 'توصل' : 'لم يتوصل',
        t.receiptRef || '',
      ]),
      ...receipts.map((r) => [
        r.receiptDate,
        'مصروف (إشهاد)',
        r.receiptType === 'staff_indemnity' ? 'تعويضات الأطر' : r.purpose,
        r.purpose,
        r.beneficiaryName,
        r.amount,
        'شيك',
        'توصل',
        r.receiptNumber,
      ]),
    ];
    await exportWorkbookXlsx(`التدبير_المالي_${settings.schoolYear}`, [
      { name: 'سجل المالية', headers, rows },
    ]);
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation Tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DCE3EC] rounded-xl p-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFinTab('ledger')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              finTab === 'ledger' ? 'bg-[#102A43] text-white' : 'text-[#52606D] hover:bg-[#F8FAFC]'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>التدبير المالي (المداخيل والمصاريف والتوصل)</span>
          </button>
          <button
            type="button"
            onClick={() => setFinTab('receipts')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              finTab === 'receipts' ? 'bg-[#0F766E] text-white' : 'text-[#52606D] hover:bg-[#F8FAFC]'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>إشهادات التوصل والتنمية ({receipts.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setFinTab('annual_report')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              finTab === 'annual_report' ? 'bg-[#102A43] text-white' : 'text-[#0F766E] bg-[#E6F4F1]/60 hover:bg-[#E6F4F1]'
            }`}
          >
            <FileDown className="w-4 h-4" />
            <span>توليد التقرير المالي السنوي</span>
          </button>
        </div>

        <div className="text-xs font-mono-num px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#DCE3EC] text-[#102A43]">
          الرصيد الصافي:{' '}
          <strong className={finStats.netBalance >= 0 ? 'text-[#0F766E]' : 'text-rose-700'}>
            {formatMoney(finStats.netBalance)} درهم
          </strong>
        </div>
      </div>

      {finTab === 'ledger' && (
        <div className="space-y-5">
          {/* Exact Financial KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#52606D]">
                <span>إجمالي المداخيل</span>
                <ArrowDownCircle className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="font-mono-num font-bold text-2xl text-emerald-700 mt-2 tabular-nums">
                +{formatMoney(finStats.totalIncome)} <span className="text-xs font-body text-[#52606D]">د.م</span>
              </p>
              <p className="text-[11px] text-[#52606D] mt-1">{finStats.incomeCount} عملية دخل مسجلة</p>
            </div>

            <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#52606D]">
                <span>إجمالي المصاريف (شامل الإشهادات)</span>
                <ArrowUpCircle className="w-4 h-4 text-rose-600" />
              </div>
              <p className="font-mono-num font-bold text-2xl text-rose-700 mt-2 tabular-nums">
                -{formatMoney(finStats.totalExpense)} <span className="text-xs font-body text-[#52606D]">د.م</span>
              </p>
              <p className="text-[11px] text-[#52606D] mt-1">{finStats.expenseCount} عملية صرف وإشهاد</p>
            </div>

            <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#52606D]">
                <span>الرصيد الصافي المتبقي</span>
                <Wallet className="w-4 h-4 text-[#102A43]" />
              </div>
              <p className={`font-mono-num font-bold text-2xl mt-2 tabular-nums ${finStats.netBalance >= 0 ? 'text-[#102A43]' : 'text-rose-700'}`}>
                {formatMoney(finStats.netBalance)} <span className="text-xs font-body text-[#52606D]">د.م</span>
              </p>
              <p className="text-[11px] text-[#52606D] mt-1">حساب دقيق (المداخيل − المصاريف)</p>
            </div>

            <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#52606D]">
                <span>وضعية التوصل (توصل أم لا)</span>
                <CheckCircle2 className="w-4 h-4 text-[#0F766E]" />
              </div>
              <p className="font-mono-num font-bold text-lg text-[#0F766E] mt-2 tabular-nums">
                بتوصل: {formatMoney(finStats.withReceiptAmount)} د.م
              </p>
              <p className="text-[11px] text-rose-700 font-semibold mt-1 tabular-nums">
                بدون توصل: {formatMoney(finStats.withoutReceiptAmount)} د.م ({finStats.withoutReceiptCount} عمليات)
              </p>
            </div>
          </div>

          {/* Actions & Filters */}
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openAddTx('income')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة مدخول</span>
              </button>
              <button
                type="button"
                onClick={() => openAddTx('expense')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102A43] hover:bg-[#1A3A5C] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة مصروف</span>
              </button>
              <button
                type="button"
                onClick={handleExportLedgerExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3EC] text-[#102A43] text-xs font-medium hover:bg-[#F8FAFC] cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
                <span>تصدير Excel</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#52606D] absolute right-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="بحث في المالية..."
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  className="pr-8 pl-3 py-1.5 border border-[#DCE3EC] rounded-lg"
                />
              </div>
              <select
                value={txKindFilter}
                onChange={(e) => setTxKindFilter(e.target.value as 'ALL' | FinancialTxKind)}
                className="px-2.5 py-1.5 border border-[#DCE3EC] rounded-lg bg-white"
              >
                <option value="ALL">الكل (مداخيل + مصاريف)</option>
                <option value="income">المداخيل فقط</option>
                <option value="expense">المصاريف فقط</option>
              </select>
              <select
                value={txReceiptFilter}
                onChange={(e) => setTxReceiptFilter(e.target.value as 'ALL' | 'yes' | 'no')}
                className="px-2.5 py-1.5 border border-[#DCE3EC] rounded-lg bg-white"
              >
                <option value="ALL">حالة التوصل: الكل</option>
                <option value="yes">تم التوصل بالإشهاد</option>
                <option value="no">لم يتم التوصل</option>
              </select>
            </div>
          </div>

          {/* Ledger Table */}
          <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="bg-[#F8FAFC] text-[#52606D] font-bold border-b border-[#DCE3EC]">
                <tr>
                  <th className="p-3">التاريخ</th>
                  <th className="p-3">النوع</th>
                  <th className="p-3">البيان والفئة</th>
                  <th className="p-3">الجهة / المستفيد</th>
                  <th className="p-3">وسيلة الأداء</th>
                  <th className="p-3">المبلغ (درهم)</th>
                  <th className="p-3 text-center">توصل أم لا</th>
                  <th className="p-3 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {filteredTx.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F8FAFC]">
                    <td className="p-3 font-mono-num text-[#52606D]">{tx.txDate}</td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                          tx.kind === 'income' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
                        }`}
                      >
                        {tx.kind === 'income' ? 'مدخول' : 'مصروف'}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-[#102A43]">{tx.title}</div>
                      <div className="text-[11px] text-[#52606D]">{tx.category}</div>
                    </td>
                    <td className="p-3 text-[#334155]">{tx.partyName || '—'}</td>
                    <td className="p-3 text-[#52606D]">{tx.paymentMethod}</td>
                    <td className={`p-3 font-mono-num font-bold ${tx.kind === 'income' ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {tx.kind === 'income' ? '+' : '-'}{formatMoney(tx.amount)}
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => toggleTxReceipt(tx)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition ${
                          tx.hasReceipt
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                        }`}
                        title="انقر لتبديل حالة التوصل"
                      >
                        {tx.hasReceipt ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        <span>{tx.hasReceipt ? 'توصل' : 'لم يتوصل'}</span>
                      </button>
                      {tx.receiptRef && <div className="text-[10px] font-mono-num text-[#52606D] mt-0.5">{tx.receiptRef}</div>}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1">
                        <button type="button" onClick={() => openEditTx(tx)} className="p-1.5 text-[#1A3A5C] hover:bg-slate-100 rounded cursor-pointer">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {onDeleteTransaction && (
                          <button type="button" onClick={() => onDeleteTransaction(tx.id)} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredTx.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-[#52606D]">
                      لا توجد معاملات مالية مسجلة في السجل. أضف مدخولاً أو مصروفاً لبدء الحساب الدقيق.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {finTab === 'annual_report' && (
        <div className="space-y-4">
          <div className="no-print bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-[#102A43]">
                التقرير المالي السنوي — الموسم {settings.schoolYear}
              </h2>
              <p className="text-xs text-[#52606D]">
                ملخص محاسباتي شامل للمداخيل والمنح والمصاريف وإشهادات الأطر والموردين والرصيد الصافي.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportLedgerExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] text-xs font-semibold text-[#102A43] rounded-lg cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
                <span>تصدير Excel</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportActivePrintContainerPdf(`التقرير_المالي_السنوي_${settings.schoolYear}`, {
                    landscape: false,
                    title: `التقرير المالي السنوي - ${settings.schoolYear}`,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>تصدير PDF</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#102A43] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto pb-4 print-only-container">
            <EditableSheet
              exportFilename={`التقرير_المالي_السنوي_${settings.schoolYear}`}
              exportTitle={`التقرير المالي السنوي - ${settings.schoolYear}`}
              label="التقرير المالي السنوي جاهز للطباعة والتعديل المباشر"
            >
              <OfficialHeader settings={settings} />
              <div className="text-center my-5">
                <p className="text-xs font-display font-semibold text-[#0F766E]">
                  الموسم الدراسي {settings.schoolYear}
                </p>
                <h2 className="font-display font-bold text-2xl text-[#102A43] mt-1">
                  التقرير المالي السنوي للجمعية والمركز
                </h2>
              </div>

              <div className="grid grid-cols-3 gap-3 mb-5 text-center">
                <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/60">
                  <p className="text-xs text-emerald-800 font-semibold">إجمالي المداخيل والمنح</p>
                  <p className="text-lg font-mono-num font-bold text-emerald-700 mt-1">
                    {formatMoney(finStats.totalIncome)} درهم
                  </p>
                </div>
                <div className="p-3 rounded-lg border border-rose-200 bg-rose-50/60">
                  <p className="text-xs text-rose-800 font-semibold">إجمالي المصاريف والإشهادات</p>
                  <p className="text-lg font-mono-num font-bold text-rose-700 mt-1">
                    {formatMoney(finStats.totalExpense)} درهم
                  </p>
                </div>
                <div className="p-3 rounded-lg border border-[#102A43]/20 bg-[#F8FAFC]">
                  <p className="text-xs text-[#102A43] font-semibold">الرصيد الصافي الحقيقي</p>
                  <p className={`text-lg font-mono-num font-bold mt-1 ${finStats.netBalance >= 0 ? 'text-[#0F766E]' : 'text-rose-700'}`}>
                    {formatMoney(finStats.netBalance)} درهم
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                <div className="avoid-break">
                  <h3 className="font-display font-bold text-sm text-[#0F766E] mb-2">أولاً: تفصيل المداخيل والمنح حسب المصدر</h3>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[#102A43] text-white font-display">
                        <th className="p-2 text-right">المصدر / الفئة</th>
                        <th className="p-2 text-center">العمليات</th>
                        <th className="p-2 text-left">المبلغ (درهم)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {INCOME_CATEGORIES.map((cat) => {
                        const list = transactions.filter((t) => t.kind === 'income' && t.category === cat);
                        const sum = list.reduce((s, t) => s + t.amount, 0);
                        if (list.length === 0) return null;
                        return (
                          <tr key={cat}>
                            <td className="p-2 font-medium">{cat}</td>
                            <td className="p-2 text-center font-mono-num">{list.length}</td>
                            <td className="p-2 text-left font-mono-num font-bold text-emerald-700">{formatMoney(sum)}</td>
                          </tr>
                        );
                      })}
                      <tr className="bg-[#E6F4F1] font-bold">
                        <td className="p-2">المجموع العام للمداخيل</td>
                        <td className="p-2 text-center font-mono-num">{finStats.incomeCount}</td>
                        <td className="p-2 text-left font-mono-num text-[#0F766E]">{formatMoney(finStats.totalIncome)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="avoid-break">
                  <h3 className="font-display font-bold text-sm text-rose-700 mb-2">ثانياً: تفصيل المصاريف والتعويضات</h3>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[#102A43] text-white font-display">
                        <th className="p-2 text-right">البند / الفئة</th>
                        <th className="p-2 text-center">العمليات</th>
                        <th className="p-2 text-left">المبلغ (درهم)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {EXPENSE_CATEGORIES.map((cat) => {
                        const list = transactions.filter((t) => t.kind === 'expense' && t.category === cat);
                        const sum = list.reduce((s, t) => s + t.amount, 0);
                        if (list.length === 0) return null;
                        return (
                          <tr key={cat}>
                            <td className="p-2 font-medium">{cat}</td>
                            <td className="p-2 text-center font-mono-num">{list.length}</td>
                            <td className="p-2 text-left font-mono-num font-bold text-rose-700">{formatMoney(sum)}</td>
                          </tr>
                        );
                      })}
                      {receipts.length > 0 && (
                        <tr>
                          <td className="p-2 font-medium">إشهادات الموردين وتعويضات الأطر</td>
                          <td className="p-2 text-center font-mono-num">{receipts.length}</td>
                          <td className="p-2 text-left font-mono-num font-bold text-rose-700">
                            {formatMoney(receipts.reduce((s, r) => s + r.amount, 0))}
                          </td>
                        </tr>
                      )}
                      <tr className="bg-rose-50 font-bold">
                        <td className="p-2">المجموع العام للمصاريف</td>
                        <td className="p-2 text-center font-mono-num">{finStats.expenseCount}</td>
                        <td className="p-2 text-left font-mono-num text-rose-700">{formatMoney(finStats.totalExpense)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <OfficialSignatures
                compact
                items={[
                  { title: 'أمين المال', subtitle: 'إعداد ومراجعة' },
                  { title: 'مدير المركز', subtitle: settings.directorName },
                  { title: 'تأشير رئيسة الجمعية', subtitle: settings.presidentName },
                ]}
              />
            </EditableSheet>
          </div>
        </div>
      )}

      {finTab === 'receipts' && (
        <div className="space-y-5">
      <div className="no-print flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="font-display font-bold text-xl text-[#102A43]">
            إشهادات التنمية والمالية وتعويضات الأطر
          </h1>
          <p className="text-sm text-[#52606D] mt-1">
            يشمل إشهادات الموردين والشركات وإشهاد تعويض الأطر مع التفقيط التلقائي بالحروف العربية
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openAdd('supplier')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إشهاد مورد / شركة</span>
          </button>
          <button
            type="button"
            onClick={() => openAdd('staff_indemnity')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1A3A5C] hover:bg-[#102A43] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إشهاد تعويض إطار</span>
          </button>
          <button
            type="button"
            onClick={() => handleSheetExport('xlsx')}
            disabled={exportingSheet !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
            <span>{exportingSheet === 'xlsx' ? 'تصدير...' : 'Excel'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleSheetExport('ods')}
            disabled={exportingSheet !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#102A43]" />
            <span>{exportingSheet === 'ods' ? 'تصدير...' : 'ODF (.ods)'}</span>
          </button>
          {activeReceipt && (
            <>
              <button
                type="button"
                onClick={handleDocx}
                disabled={exporting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#DCE3EC] hover:bg-[#F8FAFC] text-[#102A43] text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>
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

      {/* Register Table */}
      <div className="no-print bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
        {receipts.length === 0 ? (
          <div className="p-10 text-center">
            <Receipt className="w-10 h-10 text-[#CBD5E1] mx-auto mb-2" />
            <p className="text-sm text-[#52606D]">لا توجد إشهادات مالية مسجلة حالياً.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F8FAFC] text-[#52606D] border-b border-[#DCE3EC]">
                <tr>
                  <th className="py-2.5 px-4 text-right font-semibold">المرجع</th>
                  <th className="py-2.5 px-4 text-right font-semibold">النوع</th>
                  <th className="py-2.5 px-4 text-right font-semibold">المستفيد / الإطار</th>
                  <th className="py-2.5 px-4 text-right font-semibold">الشيك</th>
                  <th className="py-2.5 px-4 text-right font-semibold">الغرض / الأشهر</th>
                  <th className="py-2.5 px-4 text-right font-semibold">التاريخ</th>
                  <th className="py-2.5 px-4 text-left font-semibold">المبلغ (درهم)</th>
                  <th className="py-2.5 px-4 text-center font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {receipts.map((r) => {
                  const isActive = activeReceipt?.id === r.id;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`cursor-pointer transition-colors ${isActive ? 'bg-[#E6F4F1]/60' : 'hover:bg-[#F8FAFC]'}`}
                    >
                      <td className="py-3 px-4 font-mono-num font-semibold text-[#102A43]">{r.receiptNumber}</td>
                      <td className="py-3 px-4 text-xs text-[#0F766E] font-medium whitespace-nowrap">
                        {r.receiptType === 'staff_indemnity' ? 'تعويض إطار' : 'مورد / شركة'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#102A43]">{r.beneficiaryName}</div>
                        <div className="text-xs text-[#64748B] font-mono-num">{r.identifier}</div>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-[#334155]">{r.checkNumber}</td>
                      <td className="py-3 px-4 text-[#334155]">
                        {r.receiptType === 'staff_indemnity' ? r.monthsCovered || r.purpose : r.purpose}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-[#52606D]">{formatDateAr(r.receiptDate)}</td>
                      <td className="py-3 px-4 text-left font-mono-num font-bold text-[#0F766E]">
                        {formatMoney(r.amount)}
                      </td>
                      <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1">
                          <button type="button" onClick={() => setSelectedId(r.id)} className="p-1.5 text-[#0F766E] hover:bg-[#E6F4F1] rounded-lg cursor-pointer">
                            <Eye className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => openEdit(r)} className="p-1.5 text-[#1A3A5C] hover:bg-slate-200/60 rounded-lg cursor-pointer">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => onDelete(r.id)} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Printable Official Receipt A4 Preview */}
      {activeReceipt && (
        <div className="overflow-x-auto pb-4 print-only-container">
          <EditableSheet
            singlePage
            exportFilename={`إشهاد_مالي_${activeReceipt.receiptNumber}`}
            exportTitle={`إشهاد مالي رقم ${activeReceipt.receiptNumber}`}
            label="الإشهاد المالي قابل للتعديل المباشر قبل الطباعة"
          >
            <OfficialHeader settings={settings} compact />

            {activeReceipt.receiptType === 'staff_indemnity' ? (
              <>
                <div className="text-center my-5">
                  <h2 className="font-display font-bold text-2xl text-[#102A43] underline underline-offset-8 decoration-2">
                    إشهاد
                  </h2>
                  <p className="font-mono-num text-xs text-[#64748B] mt-2">مرجع: {activeReceipt.receiptNumber}</p>
                </div>

                <div className="text-[16px] leading-[1.85] space-y-3 my-4 text-justify">
                  <p className="font-bold">أنا الموقع(ة) أسفله:</p>
                  <p>
                    السيد(ة): <strong className="underline decoration-dotted underline-offset-4">{activeReceipt.beneficiaryName}</strong>
                  </p>
                  <p>
                    الحامل(ة) لبطاقة التعريف الوطنية رقم: <strong className="font-mono-num">{activeReceipt.identifier}</strong>
                  </p>
                  <p className="pt-1">
                    أشهد أنني تسلمت من: <strong>{settings.associationNameAr}</strong> مبلغ{' '}
                    <strong className="font-mono-num">{formatMoney(activeReceipt.amount)} درهم</strong>{' '}
                    ({activeReceipt.amountInWords}) كتعويض لي عن أشهر:{' '}
                    <strong>{activeReceipt.monthsCovered || activeReceipt.purpose}</strong> لسنة{' '}
                    <strong className="font-mono-num">{activeReceipt.receiptDate.slice(0, 4)}</strong> من دعم برنامج تحسين ظروف تمدرس الأطفال في وضعية إعاقة بصفتي{' '}
                    <strong>{activeReceipt.staffRole || activeReceipt.purpose}</strong> (المهام في الجمعية).
                  </p>
                  <p className="text-[14.5px] text-[#334155]">
                    طريقة الأداء: شيك رقم <strong className="font-mono-num">{activeReceipt.checkNumber}</strong>
                    {activeReceipt.bankName ? ` — ${activeReceipt.bankName}` : ''}
                  </p>
                </div>

                <div className="mt-5 text-left text-[15px] font-display font-semibold text-[#102A43]">
                  حرر بـ {activeReceipt.city} في: <span className="font-mono-num">{formatDateAr(activeReceipt.receiptDate)}</span>
                </div>

                <div className="avoid-break mt-6 grid grid-cols-2 gap-6">
                  <div className="border-2 border-dashed border-[#475569] rounded-lg p-4 text-center min-h-[115px] flex flex-col justify-between">
                    <p className="font-display font-bold text-[15px] text-[#102A43]">التوقيع مصادق عليه</p>
                    <p className="text-xs text-slate-400">طابع وتصديق السلطة المحلية</p>
                  </div>
                  <div className="border border-slate-300 rounded-lg p-4 text-center min-h-[115px] flex flex-col justify-between">
                    <div>
                      <p className="font-display font-bold text-[14px] text-[#102A43]">تأشير رئيسة الجمعية</p>
                      <p className="text-[12.5px] text-[#475569] mt-0.5">{settings.presidentName}</p>
                    </div>
                    <p className="text-xs text-slate-400">خاتم وإمضاء الجمعية</p>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="text-center my-4">
                  <p className="font-display font-semibold text-xs text-[#0F766E]">وثيقة إثبات مالي ومحاسباتي</p>
                  <h2 className="font-display font-bold text-2xl text-[#102A43] mt-1">
                    إشهاد بالتوصل (إشهاد التنمية)
                  </h2>
                  <p className="font-mono-num text-xs text-[#475569] mt-1.5">المرجع: {activeReceipt.receiptNumber}</p>
                </div>

                <div className="text-[15.5px] leading-[1.8] text-justify my-3">
                  <p>
                    أنا الموقع(ة) أسفله السيد(ة) / الشركة:{' '}
                    <strong className="text-[#102A43] underline decoration-dotted underline-offset-4">{activeReceipt.beneficiaryName}</strong>
                    ، الحامل(ة) لرقم البطاقة الوطنية / السجل التجاري أو التعريف الضريبي:{' '}
                    <strong className="font-mono-num text-[#102A43]">{activeReceipt.identifier}</strong>
                    ، أشهد وأقر بأنني توصلت من <strong>«{settings.associationNameAr}»</strong> بالمبلغ المالي المفصل أدناه:
                  </p>
                </div>

                <table className="text-[14.5px] my-3">
                  <tbody>
                    <tr>
                      <th className="py-2 px-3 bg-[#E6F4F1] text-[#102A43] font-display text-right w-48">المبلغ بالأرقام</th>
                      <td className="py-2 px-3 font-mono-num font-bold text-lg text-[#102A43]">
                        {formatMoney(activeReceipt.amount)} درهم مغربي
                      </td>
                    </tr>
                    <tr>
                      <th className="py-2 px-3 bg-[#E6F4F1] text-[#102A43] font-display text-right">المبلغ بالحروف (تفقيط)</th>
                      <td className="py-2 px-3 font-bold text-[#0F766E] text-[15px]">
                        {activeReceipt.amountInWords} فقط لا غير.
                      </td>
                    </tr>
                    <tr>
                      <th className="py-2 px-3 bg-[#F8FAFC] text-[#102A43] font-display text-right">رقم الشيك والبنك</th>
                      <td className="py-2 px-3">
                        شيك رقم: <strong className="font-mono-num">{activeReceipt.checkNumber}</strong>
                        {activeReceipt.bankName ? ` — ${activeReceipt.bankName}` : ''}
                      </td>
                    </tr>
                    <tr>
                      <th className="py-2 px-3 bg-[#F8FAFC] text-[#102A43] font-display text-right">مقابل الخدمة / الاقتناء</th>
                      <td className="py-2 px-3 font-semibold text-[#102A43]">{activeReceipt.purpose}</td>
                    </tr>
                    {activeReceipt.notes && (
                      <tr>
                        <th className="py-2 px-3 bg-[#F8FAFC] text-[#102A43] font-display text-right">بيان وتوضيح</th>
                        <td className="py-2 px-3 text-[#334155]">{activeReceipt.notes}</td>
                      </tr>
                    )}
                  </tbody>
                </table>

                <div className="mt-5 text-left text-[15px] font-display font-semibold text-[#102A43]">
                  حرر بـ {activeReceipt.city} في: <span className="font-mono-num">{formatDateAr(activeReceipt.receiptDate)}</span>
                </div>

                <div className="avoid-break mt-6 grid grid-cols-2 gap-6">
                  <div className="border-2 border-dashed border-[#475569] rounded-lg p-4 text-center min-h-[115px] flex flex-col justify-between">
                    <div>
                      <p className="font-display font-bold text-[14px] text-[#102A43]">إمضاء المستفيد / المورد</p>
                      <p className="text-[12px] text-[#0F766E] font-display font-semibold mt-0.5">(التوقيع مصادق عليه)</p>
                    </div>
                    <p className="text-xs text-slate-400">طابع وتصديق السلطة المحلية</p>
                  </div>
                  <div className="border border-slate-300 rounded-lg p-4 text-center min-h-[115px] flex flex-col justify-between">
                    <div>
                      <p className="font-display font-bold text-[14px] text-[#102A43]">تأشير رئيسة الجمعية</p>
                      <p className="text-[12.5px] text-[#475569] mt-0.5">{settings.presidentName}</p>
                    </div>
                    <p className="text-xs text-slate-400">خاتم وإمضاء الجمعية</p>
                  </div>
                </div>
              </>
            )}
          </EditableSheet>
        </div>
      )}

      {/* Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.receiptType === 'staff_indemnity' ? 'إشهاد تعويض إطار' : editingId ? 'تعديل الإشهاد المالي' : 'إصدار إشهاد مالي لمورد / شركة'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, receiptType: 'supplier' }))}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${form.receiptType === 'supplier' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'}`}
            >
              مورد / شركة
            </button>
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, receiptType: 'staff_indemnity' }))}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${form.receiptType === 'staff_indemnity' ? 'bg-white text-[#102A43] shadow-sm' : 'text-[#52606D]'}`}
            >
              تعويض إطار (ص 27)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">رقم الإشهاد *</label>
              <input type="text" required dir="ltr" value={form.receiptNumber} onChange={(e) => setForm({ ...form, receiptNumber: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">التاريخ *</label>
              <input type="date" required value={form.receiptDate} onChange={(e) => setForm({ ...form, receiptDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#102A43] mb-1">
                {form.receiptType === 'staff_indemnity' ? 'اسم الإطار / المستفيد *' : 'اسم المستفيد / الشركة *'}
              </label>
              <input type="text" required value={form.beneficiaryName} onChange={(e) => setForm({ ...form, beneficiaryName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#102A43] mb-1">
                {form.receiptType === 'staff_indemnity' ? 'رقم البطاقة الوطنية (CIN) *' : 'رقم البطاقة الوطنية / السجل التجاري / ICE *'}
              </label>
              <input type="text" required dir="ltr" value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">المبلغ بالأرقام (درهم) *</label>
              <input type="number" step="0.01" min="0.01" required dir="ltr" value={form.amount || ''} onChange={(e) => handleAmountChange(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">رقم الشيك *</label>
              <input type="text" required dir="ltr" value={form.checkNumber} onChange={(e) => setForm({ ...form, checkNumber: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left" />
            </div>
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-medium text-[#102A43]">المبلغ بالحروف (تفقيط تلقائي)</label>
                <label className="inline-flex items-center gap-1.5 text-xs text-[#0F766E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoTafqeet}
                    onChange={(e) => {
                      setAutoTafqeet(e.target.checked);
                      if (e.target.checked) setForm((p) => ({ ...p, amountInWords: amountToArabicWords(p.amount) }));
                    }}
                    className="accent-[#0F766E]"
                  />
                  <span>تحويل تلقائي</span>
                </label>
              </div>
              <input
                type="text"
                value={form.amountInWords}
                onChange={(e) => {
                  setAutoTafqeet(false);
                  setForm({ ...form, amountInWords: e.target.value });
                }}
                className="w-full px-3 py-2 text-sm bg-[#E6F4F1]/60 border border-[#0F766E]/40 rounded-lg font-medium"
              />
            </div>

            {form.receiptType === 'staff_indemnity' ? (
              <>
                <div>
                  <label className="block text-sm font-medium text-[#102A43] mb-1">عن أشهر (أسماء الأشهر) *</label>
                  <input type="text" required value={form.monthsCovered} onChange={(e) => setForm({ ...form, monthsCovered: e.target.value })} placeholder="يناير - فبراير - مارس" className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#102A43] mb-1">الصفة / المهمة في الجمعية *</label>
                  <input type="text" required value={form.staffRole} onChange={(e) => setForm({ ...form, staffRole: e.target.value })} placeholder="مربي(ة) / أخصائي(ة) نفسي..." className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
                </div>
              </>
            ) : (
              <div>
                <label className="block text-sm font-medium text-[#102A43] mb-1">مقابل الخدمة *</label>
                <input list="purpose-list" type="text" required value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
                <datalist id="purpose-list">
                  {FINANCIAL_PURPOSES.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-[#102A43] mb-1">الوكالة البنكية</label>
              <input type="text" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg" />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer">إلغاء</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm text-white bg-[#0F766E] hover:bg-[#0B5D56] rounded-lg cursor-pointer">
              {saving ? 'جاري الحفظ...' : 'حفظ الإشهاد'}
            </button>
          </div>
        </form>
      </Modal>
        </div>
      )}

      {/* Add / Edit Income or Expense Modal */}
      <Modal
        isOpen={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={txEditingId ? 'تعديل معاملة مالية' : txForm.kind === 'income' ? 'تسجيل مدخول مالي' : 'تسجيل مصروف مالي'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveTx} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#102A43] mb-1">نوع العملية</label>
              <select
                value={txForm.kind}
                onChange={(e) => {
                  const nextKind = e.target.value as FinancialTxKind;
                  setTxForm({
                    ...txForm,
                    kind: nextKind,
                    category: nextKind === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
                  });
                }}
                className="w-full px-3 py-2 border border-[#DCE3EC] rounded-lg"
              >
                <option value="income">مدخول (إيراد)</option>
                <option value="expense">مصروف (نفقة)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#102A43] mb-1">الفئة</label>
              <select
                value={txForm.category}
                onChange={(e) => setTxForm({ ...txForm, category: e.target.value })}
                className="w-full px-3 py-2 border border-[#DCE3EC] rounded-lg"
              >
                {(txForm.kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block font-semibold text-[#102A43] mb-1">البيان / وصف العملية *</label>
              <input
                required
                type="text"
                value={txForm.title}
                onChange={(e) => setTxForm({ ...txForm, title: e.target.value })}
                className="w-full px-3 py-2 border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#102A43] mb-1">الجهة / المستفيد</label>
              <input
                type="text"
                value={txForm.partyName}
                onChange={(e) => setTxForm({ ...txForm, partyName: e.target.value })}
                className="w-full px-3 py-2 border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#102A43] mb-1">المبلغ (درهم) *</label>
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={txForm.amount}
                onChange={(e) => setTxForm({ ...txForm, amount: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#102A43] mb-1">تاريخ العملية</label>
              <input
                required
                type="date"
                value={txForm.txDate}
                onChange={(e) => setTxForm({ ...txForm, txDate: e.target.value })}
                className="w-full px-3 py-2 border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#102A43] mb-1">وسيلة الأداء</label>
              <select
                value={txForm.paymentMethod}
                onChange={(e) => setTxForm({ ...txForm, paymentMethod: e.target.value as FinancialTransaction['paymentMethod'] })}
                className="w-full px-3 py-2 border border-[#DCE3EC] rounded-lg"
              >
                <option value="شيك">شيك</option>
                <option value="نقداً">نقداً</option>
                <option value="تحويل بنكي">تحويل بنكي</option>
              </select>
            </div>
            <div className="col-span-2 flex items-center justify-between p-3 rounded-lg bg-[#F8FAFC] border border-[#DCE3EC]">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-[#102A43]">
                <input
                  type="checkbox"
                  checked={txForm.hasReceipt}
                  onChange={(e) => setTxForm({ ...txForm, hasReceipt: e.target.checked })}
                  className="accent-[#0F766E] w-4 h-4"
                />
                <span>تم التوصل بالإشهاد / الوصل (توصل أم لا)</span>
              </label>
              <input
                type="text"
                placeholder="مرجع التوصل / رقم الشيك"
                value={txForm.receiptRef}
                onChange={(e) => setTxForm({ ...txForm, receiptRef: e.target.value })}
                className="w-44 px-2.5 py-1 border border-[#DCE3EC] rounded-lg font-mono-num bg-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setTxModalOpen(false)} className="px-4 py-2 border border-[#DCE3EC] rounded-lg cursor-pointer">
              إلغاء
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 bg-[#0F766E] text-white font-bold rounded-lg cursor-pointer">
              {saving ? 'جاري الحفظ...' : 'حفظ العملية'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
