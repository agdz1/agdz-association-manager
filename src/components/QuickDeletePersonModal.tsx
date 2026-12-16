import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Search, Trash2 } from 'lucide-react';
import { DISABILITY_TYPE_LABELS, type Beneficiary, type MedicalStaff } from '../types';
import { Modal } from './Modal';

type QuickDeletePersonModalProps =
  | {
      isOpen: boolean;
      onClose: () => void;
      mode: 'beneficiary';
      items: Beneficiary[];
      initialId?: number;
      title?: string;
      onDelete: (id: number) => Promise<void>;
      onDeleted?: (deletedId: number) => void;
      zIndexClass?: string;
    }
  | {
      isOpen: boolean;
      onClose: () => void;
      mode: 'staff';
      items: MedicalStaff[];
      initialId?: number;
      title?: string;
      onDelete: (id: number) => Promise<void>;
      onDeleted?: (deletedId: number) => void;
      zIndexClass?: string;
    };

export const QuickDeletePersonModal: React.FC<QuickDeletePersonModalProps> = (props) => {
  const { isOpen, onClose, mode, items, initialId, title, onDelete, onDeleted, zIndexClass = 'z-[60]' } = props;
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number>(initialId || items[0]?.id || 0);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBen = mode === 'beneficiary';

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    if (mode === 'beneficiary') {
      return items.filter(
        (b) =>
          b.fullName.toLowerCase().includes(q) ||
          b.guardianName.toLowerCase().includes(q) ||
          b.guardianCin.toLowerCase().includes(q)
      );
    }
    return items.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.specialty.toLowerCase().includes(q) ||
        s.staffCategory.toLowerCase().includes(q) ||
        s.cin.toLowerCase().includes(q)
    );
  }, [items, mode, search]);

  useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setError(null);
    const hasInitial = initialId && items.some((i) => i.id === initialId);
    setSelectedId(hasInitial ? initialId : items[0]?.id ?? 0);
  }, [isOpen, initialId, items]);

  useEffect(() => {
    if (filteredItems.length === 0) return;
    if (!filteredItems.some((i) => i.id === selectedId)) {
      setSelectedId(filteredItems[0].id);
    }
  }, [filteredItems, selectedId]);

  const selectedBen =
    mode === 'beneficiary' ? items.find((b) => b.id === selectedId) ?? null : null;
  const selectedStaff =
    mode === 'staff' ? items.find((s) => s.id === selectedId) ?? null : null;

  const handleClose = () => {
    if (deleting) return;
    setError(null);
    onClose();
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setError(null);
    setDeleting(true);
    try {
      await onDelete(selectedId);
      onDeleted?.(selectedId);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isBen
          ? 'تعذر حذف ملف المستفيد.'
          : 'تعذر حذف ملف الإطار / الموظف.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const modalTitle =
    title || (isBen ? 'حذف مستفيد من قاعدة البيانات' : 'حذف إطار / مربية / موظف من قاعدة البيانات');

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={modalTitle}
      maxWidth="max-w-lg"
      zIndexClass={zIndexClass}
    >
      <form onSubmit={handleConfirmDelete} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
            {error}
          </div>
        )}

        {items.length === 0 ? (
          <p className="text-sm text-[#52606D] py-4 text-center">
            {isBen ? 'لا يوجد أي مستفيد مسجل حالياً للحذف.' : 'لا يوجد أي إطار أو موظف مسجل حالياً للحذف.'}
          </p>
        ) : (
          <>
            <div className="space-y-2.5">
              {items.length > 5 && (
                <div className="relative">
                  <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={isBen ? 'تصفية باسم الطفل أو ولي الأمر...' : 'تصفية باسم الإطار أو التخصص...'}
                    className="w-full pr-9 pl-3 py-2 text-sm bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-rose-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-[#102A43] mb-1">
                  {isBen ? 'اختر المستفيد المراد حذفه *' : 'اختر الإطار / الموظف المراد حذفه *'}
                </label>
                <select
                  value={selectedId}
                  onChange={(e) => setSelectedId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white text-[#102A43]"
                >
                  {filteredItems.length === 0 ? (
                    <option value={0}>لا توجد نتائج مطابقة للبحث</option>
                  ) : mode === 'beneficiary' ? (
                    (filteredItems as Beneficiary[]).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.fullName} — {DISABILITY_TYPE_LABELS[b.disabilityType]?.short || b.disabilityType} ({b.guardianName})
                      </option>
                    ))
                  ) : (
                    (filteredItems as MedicalStaff[]).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} — {s.specialty} ({s.staffCategory})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {(selectedBen || selectedStaff) && (
              <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-2">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                  <div className="text-xs text-rose-900 space-y-1">
                    <p className="font-display font-bold text-sm text-rose-950">
                      {selectedBen ? selectedBen.fullName : selectedStaff?.fullName}
                    </p>
                    {selectedBen ? (
                      <p className="text-rose-800">
                        ولي الأمر: {selectedBen.guardianName} ({selectedBen.guardianCin || 'بدون CIN'}) · {DISABILITY_TYPE_LABELS[selectedBen.disabilityType]?.ar}
                      </p>
                    ) : (
                      <p className="text-rose-800">
                        {selectedStaff?.specialty} · {selectedStaff?.staffCategory} · {selectedStaff?.cin || 'بدون CIN'}
                      </p>
                    )}
                    <p className="leading-5 pt-1 text-rose-800">
                      {isBen
                        ? 'سيتم حذف ملف الطفل وجميع سجلات الحضور والتتبع وتقييم المهارات والمشروع الفردي المرتبطة به نهائياً من قاعدة البيانات.'
                        : 'سيتم حذف ملف الإطار وجميع سجلات الحضور والتتبع المرتبطة به نهائياً من قاعدة البيانات.'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#DCE3EC]">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-[#52606D] bg-white border border-[#DCE3EC] rounded-lg cursor-pointer"
          >
            إلغاء
          </button>
          {items.length > 0 && filteredItems.length > 0 && (
            <button
              type="submit"
              disabled={deleting || !selectedId}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{deleting ? 'جاري الحذف...' : 'حذف نهائياً'}</span>
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
};
