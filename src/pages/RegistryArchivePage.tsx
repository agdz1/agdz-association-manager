import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  FileCheck2,
  FileSpreadsheet,
  Inbox,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import type {
  AssociationSettings,
  CorrespondenceKind,
  CorrespondenceRecord,
  LegalDocCategory,
  LegalDocumentRecord,
} from '../types';
import { Modal } from '../components/Modal';
import { AttachmentsPanel } from '../components/AttachmentsPanel';
import { getNextCorrespondenceRegNumber } from '../db/sqliteDb';

interface RegistryArchivePageProps {
  settings: AssociationSettings;
  correspondence: CorrespondenceRecord[];
  legalDocuments: LegalDocumentRecord[];
  onSaveCorrespondence: (data: Omit<CorrespondenceRecord, 'id' | 'createdAt'>, id?: number) => Promise<void>;
  onDeleteCorrespondence: (id: number) => Promise<void>;
  onSaveLegalDoc: (data: Omit<LegalDocumentRecord, 'id' | 'createdAt'>, id?: number) => Promise<void>;
  onDeleteLegalDoc: (id: number) => Promise<void>;
}

const LEGAL_CATEGORIES: LegalDocCategory[] = [
  'القانون الأساسي',
  'وصل الإيداع',
  'محضر الجمع العام',
  'اتفاقية شراكة',
  'وثيقة قانونية أخرى',
];

export const RegistryArchivePage: React.FC<RegistryArchivePageProps> = ({
  settings,
  correspondence,
  legalDocuments,
  onSaveCorrespondence,
  onDeleteCorrespondence,
  onSaveLegalDoc,
  onDeleteLegalDoc,
}) => {
  const [tab, setTab] = useState<'correspondence' | 'legal'>('correspondence');
  const [kindFilter, setKindFilter] = useState<'ALL' | CorrespondenceKind>('ALL');
  const [legalCatFilter, setLegalCatFilter] = useState<'ALL' | LegalDocCategory>('ALL');
  const [search, setSearch] = useState('');

  // Correspondence modal
  const [corrModalOpen, setCorrModalOpen] = useState(false);
  const [editingCorrId, setEditingCorrId] = useState<number | undefined>();
  const [corrForm, setCorrForm] = useState<Omit<CorrespondenceRecord, 'id' | 'createdAt'>>({
    regNumber: getNextCorrespondenceRegNumber('وارد'),
    kind: 'وارد',
    regDate: new Date().toISOString().slice(0, 10),
    party: '',
    subject: '',
    notes: '',
    attachments: [],
  });

  // Legal doc modal
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [editingLegalId, setEditingLegalId] = useState<number | undefined>();
  const [legalForm, setLegalForm] = useState<Omit<LegalDocumentRecord, 'id' | 'createdAt'>>({
    category: 'وصل الإيداع',
    title: '',
    issueDate: new Date().toISOString().slice(0, 10),
    expiryDate: '',
    authority: 'السلطة المحلية / العمالة',
    notes: '',
    attachments: [],
  });

  const expiringLegalAlerts = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return legalDocuments
      .filter((d) => Boolean(d.expiryDate))
      .map((d) => {
        const exp = new Date(d.expiryDate);
        exp.setHours(0, 0, 0, 0);
        const daysLeft = Math.round((exp.getTime() - now.getTime()) / 86400000);
        return { ...d, daysLeft };
      })
      .filter((d) => d.daysLeft <= 45)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [legalDocuments]);

  const filteredCorrespondence = useMemo(() => {
    const q = search.trim().toLowerCase();
    return correspondence.filter((c) => {
      if (kindFilter !== 'ALL' && c.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        c.regNumber.toLowerCase().includes(q) ||
        c.party.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q)
      );
    });
  }, [correspondence, kindFilter, search]);

  const filteredLegalDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return legalDocuments.filter((d) => {
      if (legalCatFilter !== 'ALL' && d.category !== legalCatFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.authority.toLowerCase().includes(q)
      );
    });
  }, [legalDocuments, legalCatFilter, search]);

  const openAddCorr = (kind: CorrespondenceKind = 'وارد') => {
    setEditingCorrId(undefined);
    setCorrForm({
      regNumber: getNextCorrespondenceRegNumber(kind),
      kind,
      regDate: new Date().toISOString().slice(0, 10),
      party: '',
      subject: '',
      notes: '',
      attachments: [],
    });
    setCorrModalOpen(true);
  };

  const openEditCorr = (c: CorrespondenceRecord) => {
    setEditingCorrId(c.id);
    setCorrForm({
      regNumber: c.regNumber,
      kind: c.kind,
      regDate: c.regDate,
      party: c.party,
      subject: c.subject,
      notes: c.notes,
      attachments: c.attachments || [],
    });
    setCorrModalOpen(true);
  };

  const openAddLegal = (cat: LegalDocCategory = 'وصل الإيداع') => {
    setEditingLegalId(undefined);
    setLegalForm({
      category: cat,
      title: '',
      issueDate: new Date().toISOString().slice(0, 10),
      expiryDate: '',
      authority: '',
      notes: '',
      attachments: [],
    });
    setLegalModalOpen(true);
  };

  const openEditLegal = (d: LegalDocumentRecord) => {
    setEditingLegalId(d.id);
    setLegalForm({
      category: d.category,
      title: d.title,
      issueDate: d.issueDate,
      expiryDate: d.expiryDate,
      authority: d.authority,
      notes: d.notes,
      attachments: d.attachments || [],
    });
    setLegalModalOpen(true);
  };

  const handleExportCorrExcel = () => {
    const rows = filteredCorrespondence.map((c) => ({
      'رقم التسجيل': c.regNumber,
      'النوع': c.kind,
      'التاريخ': c.regDate,
      'الجهة المرسلة / المستقبلة': c.party,
      'الموضوع': c.subject,
      'عدد المرفقات': (c.attachments || []).length,
      'ملاحظات': c.notes,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'الصادر والوارد');
    XLSX.writeFile(wb, `سجل_مكتب_الضبط_${settings.schoolYear}.xlsx`);
  };

  const inCount = correspondence.filter((c) => c.kind === 'وارد').length;
  const outCount = correspondence.filter((c) => c.kind === 'صادر').length;

  return (
    <div className="space-y-5">
      {/* Expiring Legal Docs Alert */}
      {expiringLegalAlerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-amber-900 font-display font-bold text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>تنبيه تجديد الوثائق القانونية ({expiringLegalAlerts.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {expiringLegalAlerts.map((d) => (
              <span
                key={d.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-xs text-amber-900"
              >
                <strong>{d.category}:</strong> {d.title || d.category} ·{' '}
                <span className="font-mono-num font-bold text-rose-700">
                  {d.daysLeft < 0 ? `منتهي منذ ${Math.abs(d.daysLeft)} يوم` : `باقي ${d.daysLeft} يوم للتجديد`}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Sub-Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DCE3EC] rounded-xl p-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTab('correspondence')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'correspondence' ? 'bg-[#102A43] text-white' : 'text-[#52606D] hover:bg-[#F8FAFC]'
            }`}
          >
            <Archive className="w-4 h-4" />
            <span>سجل الصادر والوارد ({correspondence.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('legal')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'legal' ? 'bg-[#0F766E] text-white' : 'text-[#52606D] hover:bg-[#F8FAFC]'
            }`}
          >
            <FileCheck2 className="w-4 h-4" />
            <span>الوثائق القانونية للجمعية ({legalDocuments.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالرقم، الجهة، أو الموضوع..."
              className="pr-9 pl-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg w-56"
            />
          </div>
          {tab === 'correspondence' ? (
            <button
              type="button"
              onClick={() => openAddCorr('وارد')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل مراسلة</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAddLegal('وصل الإيداع')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#102A43] hover:bg-[#1A3A5C] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة وثيقة قانونية</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: CORRESPONDENCE */}
      {tab === 'correspondence' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-[#52606D]">الوارد المسجل</p>
                <p className="font-mono-num font-bold text-xl text-[#0F766E] mt-1">{inCount}</p>
              </div>
              <Inbox className="w-6 h-6 text-[#0F766E]" />
            </div>
            <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-[#52606D]">الصادر المسجل</p>
                <p className="font-mono-num font-bold text-xl text-[#102A43] mt-1">{outCount}</p>
              </div>
              <Send className="w-6 h-6 text-[#102A43]" />
            </div>
            <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-[#52606D]">تصدير السجل</p>
                <button
                  type="button"
                  disabled={filteredCorrespondence.length === 0}
                  onClick={handleExportCorrExcel}
                  className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#E6F4F1] text-[#0F766E] text-xs font-bold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Excel (.xlsx)</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex gap-1.5">
            {(['ALL', 'وارد', 'صادر'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                  kindFilter === k
                    ? 'bg-[#102A43] text-white border-[#102A43]'
                    : 'bg-white text-[#52606D] border-[#DCE3EC]'
                }`}
              >
                {k === 'ALL' ? 'الكل' : k}
              </button>
            ))}
          </div>

          <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F8FAFC] text-[#52606D] border-b border-[#DCE3EC]">
                  <tr>
                    <th className="py-3 px-4 text-right font-semibold">رقم التسجيل</th>
                    <th className="py-3 px-4 text-center font-semibold">النوع</th>
                    <th className="py-3 px-4 text-center font-semibold">التاريخ</th>
                    <th className="py-3 px-4 text-right font-semibold">الجهة المرسلة / المستقبلة</th>
                    <th className="py-3 px-4 text-right font-semibold">الموضوع</th>
                    <th className="py-3 px-4 text-center font-semibold">نسخة Scan</th>
                    <th className="py-3 px-4 text-center font-semibold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {filteredCorrespondence.map((c) => (
                    <tr key={c.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4 font-mono-num font-bold text-[#102A43]" dir="ltr">{c.regNumber}</td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            c.kind === 'وارد' ? 'bg-[#E6F4F1] text-[#0F766E]' : 'bg-sky-50 text-sky-800'
                          }`}
                        >
                          {c.kind}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-mono-num">{c.regDate}</td>
                      <td className="py-3 px-4 font-semibold text-[#102A43]">{c.party}</td>
                      <td className="py-3 px-4 text-[#334155]">{c.subject}</td>
                      <td className="py-3 px-4 text-center font-mono-num">
                        {(c.attachments || []).length > 0 ? (
                          <button
                            type="button"
                            onClick={() => openEditCorr(c)}
                            className="px-2 py-0.5 rounded bg-[#E6F4F1] text-[#0F766E] font-semibold cursor-pointer"
                          >
                            {c.attachments.length} ملف
                          </button>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1">
                          <button type="button" onClick={() => openEditCorr(c)} className="p-1.5 text-[#1A3A5C] hover:bg-slate-100 rounded-lg cursor-pointer">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => onDeleteCorrespondence(c.id)} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredCorrespondence.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#64748B]">
                        لا توجد مراسلات مسجلة. انقر على «تسجيل مراسلة» لإضافة أول مراسلة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LEGAL DOCUMENTS */}
      {tab === 'legal' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setLegalCatFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                legalCatFilter === 'ALL' ? 'bg-[#102A43] text-white border-[#102A43]' : 'bg-white text-[#52606D] border-[#DCE3EC]'
              }`}
            >
              الكل ({legalDocuments.length})
            </button>
            {LEGAL_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setLegalCatFilter(cat)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                  legalCatFilter === cat ? 'bg-[#0F766E] text-white border-[#0F766E]' : 'bg-white text-[#52606D] border-[#DCE3EC]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredLegalDocs.map((d) => {
              const now = new Date();
              now.setHours(0, 0, 0, 0);
              const daysLeft = d.expiryDate
                ? Math.round((new Date(d.expiryDate).getTime() - now.getTime()) / 86400000)
                : null;
              return (
                <div key={d.id} className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E6F4F1] text-[#0F766E] text-[11px] font-bold">
                        {d.category}
                      </span>
                      {daysLeft !== null && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono-num ${
                            daysLeft < 0
                              ? 'bg-rose-50 text-rose-700'
                              : daysLeft <= 45
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {daysLeft < 0 ? 'منتهي' : daysLeft <= 45 ? `يجدد خلال ${daysLeft} يوم` : 'ساري المفعول'}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display font-bold text-sm text-[#102A43]">{d.title || d.category}</h3>
                    <p className="text-xs text-[#52606D]">الجهة: {d.authority || '—'}</p>
                    <div className="text-[11px] font-mono-num text-[#64748B] flex flex-wrap gap-3">
                      <span>الإصدار: {d.issueDate || '—'}</span>
                      {d.expiryDate && <span>التجديد: {d.expiryDate}</span>}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-[#EEF2F6]">
                    <span className="text-xs text-[#0F766E] font-semibold">
                      {(d.attachments || []).length} مرفقات Scan
                    </span>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => openEditLegal(d)} className="p-1.5 text-[#1A3A5C] hover:bg-slate-100 rounded-lg cursor-pointer">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => onDeleteLegalDoc(d.id)} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {filteredLegalDocs.length === 0 && (
              <div className="md:col-span-2 lg:col-span-3 bg-white border border-[#DCE3EC] rounded-xl p-8 text-center text-sm text-[#64748B]">
                لا توجد وثائق قانونية محفوظة بعد. أضف القانون الأساسي، وصل الإيداع، محاضر الجموع العامة، أو اتفاقيات الشراكة.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Correspondence Modal */}
      <Modal
        isOpen={corrModalOpen}
        onClose={() => setCorrModalOpen(false)}
        title={editingCorrId ? 'تعديل مراسلة في مكتب الضبط' : 'تسجيل مراسلة جديدة'}
        maxWidth="max-w-2xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!corrForm.party.trim() || !corrForm.subject.trim()) return;
            await onSaveCorrespondence(corrForm, editingCorrId);
            setCorrModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">النوع</label>
              <select
                value={corrForm.kind}
                onChange={(e) => {
                  const nextKind = e.target.value as CorrespondenceKind;
                  setCorrForm({
                    ...corrForm,
                    kind: nextKind,
                    regNumber: editingCorrId ? corrForm.regNumber : getNextCorrespondenceRegNumber(nextKind),
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
              >
                <option value="وارد">وارد</option>
                <option value="صادر">صادر</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">رقم التسجيل التلقائي</label>
              <input
                type="text"
                dir="ltr"
                required
                value={corrForm.regNumber}
                onChange={(e) => setCorrForm({ ...corrForm, regNumber: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">التاريخ</label>
              <input
                type="date"
                required
                value={corrForm.regDate}
                onChange={(e) => setCorrForm({ ...corrForm, regDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">الجهة المرسلة / المستقبلة *</label>
              <input
                type="text"
                required
                value={corrForm.party}
                onChange={(e) => setCorrForm({ ...corrForm, party: e.target.value })}
                placeholder="مثال: المندوبية الإقليمية للتعاون الوطني بزاكورة"
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">الموضوع *</label>
              <input
                type="text"
                required
                value={corrForm.subject}
                onChange={(e) => setCorrForm({ ...corrForm, subject: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
          </div>

          <AttachmentsPanel
            attachments={corrForm.attachments || []}
            onChange={(next) => setCorrForm({ ...corrForm, attachments: next })}
            presetLabels={['نسخة المراسلة (Scan)', 'مرفق إضافي']}
            title="إرفاق نسخة Scan للمراسلة (PDF أو صورة)"
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setCorrModalOpen(false)} className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer">
              إلغاء
            </button>
            <button type="submit" className="px-5 py-2 text-sm text-white bg-[#0F766E] rounded-lg cursor-pointer">
              حفظ في السجل
            </button>
          </div>
        </form>
      </Modal>

      {/* Legal Doc Modal */}
      <Modal
        isOpen={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
        title={editingLegalId ? 'تعديل وثيقة قانونية' : 'حفظ وثيقة قانونية جديدة'}
        maxWidth="max-w-2xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!legalForm.title.trim()) return;
            await onSaveLegalDoc(legalForm, editingLegalId);
            setLegalModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">نوع الوثيقة</label>
              <select
                value={legalForm.category}
                onChange={(e) => setLegalForm({ ...legalForm, category: e.target.value as LegalDocCategory })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
              >
                {LEGAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">عنوان الوثيقة *</label>
              <input
                type="text"
                required
                value={legalForm.title}
                onChange={(e) => setLegalForm({ ...legalForm, title: e.target.value })}
                placeholder="مثال: وصل الإيداع النهائي لتجديد المكتب"
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">تاريخ الإصدار / الإيداع</label>
              <input
                type="date"
                value={legalForm.issueDate}
                onChange={(e) => setLegalForm({ ...legalForm, issueDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">تاريخ التجديد / الانتهاء (للتنبيه التلقائي)</label>
              <input
                type="date"
                value={legalForm.expiryDate}
                onChange={(e) => setLegalForm({ ...legalForm, expiryDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">الجهة المصدرة / الشريك</label>
              <input
                type="text"
                value={legalForm.authority}
                onChange={(e) => setLegalForm({ ...legalForm, authority: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
          </div>

          <AttachmentsPanel
            attachments={legalForm.attachments || []}
            onChange={(next) => setLegalForm({ ...legalForm, attachments: next })}
            presetLabels={['نسخة مصادق عليها (PDF)', 'صورة الوثيقة']}
            title="نسخ الوثيقة القانونية (PDF أو صور)"
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setLegalModalOpen(false)} className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer">
              إلغاء
            </button>
            <button type="submit" className="px-5 py-2 text-sm text-white bg-[#0F766E] rounded-lg cursor-pointer">
              حفظ الوثيقة
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
