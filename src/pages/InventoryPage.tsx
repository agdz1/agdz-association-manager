import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import type {
  AssociationSettings,
  InventoryCategory,
  InventoryCondition,
  InventoryItem,
} from '../types';
import { Modal } from '../components/Modal';
import { OfficialHeader, OfficialSignatures } from '../components/OfficialHeader';
import { exportActivePrintContainerPdf } from '../utils/pdfExport';
import { formatMoney } from '../utils/tafqeet';

interface InventoryPageProps {
  settings: AssociationSettings;
  items: InventoryItem[];
  onSaveItem: (data: Omit<InventoryItem, 'id' | 'createdAt'>, id?: number) => Promise<void>;
  onDeleteItem: (id: number) => Promise<void>;
}

const INVENTORY_CATEGORIES: InventoryCategory[] = [
  'المعدات شبه الطبية',
  'الحواسيب والمعلوميات',
  'الأثاث والتجهيزات',
  'اللوازم التربوية',
  'تجهيزات أخرى',
];

const INVENTORY_CONDITIONS: InventoryCondition[] = ['جيدة', 'تحتاج صيانة', 'متلفة'];

export const InventoryPage: React.FC<InventoryPageProps> = ({
  settings,
  items,
  onSaveItem,
  onDeleteItem,
}) => {
  const [catFilter, setCatFilter] = useState<'ALL' | InventoryCategory>('ALL');
  const [condFilter, setCondFilter] = useState<'ALL' | InventoryCondition>('ALL');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>();
  const [form, setForm] = useState<Omit<InventoryItem, 'id' | 'createdAt'>>({
    name: '',
    category: 'المعدات شبه الطبية',
    quantity: 1,
    condition: 'جيدة',
    acquisitionDate: new Date().toISOString().slice(0, 10),
    estimatedValue: 0,
    location: 'قاعة التأهيل',
    notes: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (catFilter !== 'ALL' && item.category !== catFilter) return false;
      if (condFilter !== 'ALL' && item.condition !== condFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q)
      );
    });
  }, [items, catFilter, condFilter, search]);

  const stats = useMemo(() => {
    const totalUnits = items.reduce((s, i) => s + Number(i.quantity || 0), 0);
    const goodUnits = items.filter((i) => i.condition === 'جيدة').reduce((s, i) => s + Number(i.quantity || 0), 0);
    const maintenanceUnits = items.filter((i) => i.condition !== 'جيدة').reduce((s, i) => s + Number(i.quantity || 0), 0);
    const totalValue = items.reduce((s, i) => s + Number(i.estimatedValue || 0) * Number(i.quantity || 1), 0);
    return { totalUnits, goodUnits, maintenanceUnits, totalValue };
  }, [items]);

  const openAdd = () => {
    setEditingId(undefined);
    setForm({
      name: '',
      category: 'المعدات شبه الطبية',
      quantity: 1,
      condition: 'جيدة',
      acquisitionDate: new Date().toISOString().slice(0, 10),
      estimatedValue: 0,
      location: 'المركز السوسيوتربوي',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: InventoryItem) => {
    setEditingId(item.id);
    setForm({
      name: item.name,
      category: item.category,
      quantity: item.quantity,
      condition: item.condition,
      acquisitionDate: item.acquisitionDate,
      estimatedValue: item.estimatedValue,
      location: item.location,
      notes: item.notes,
    });
    setModalOpen(true);
  };

  const handleExportExcel = () => {
    const rows = filtered.map((i) => ({
      'التجهيز / الممتلك': i.name,
      'الفئة': i.category,
      'الكمية': i.quantity,
      'الحالة': i.condition,
      'تاريخ الاقتناء': i.acquisitionDate,
      'القيمة التقديرية للوحدة (درهم)': i.estimatedValue,
      'المكان / القاعة': i.location,
      'ملاحظات': i.notes,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'الجرد والممتلكات');
    XLSX.writeFile(wb, `لائحة_الجرد_والممتلكات_${settings.schoolYear}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DCE3EC] rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة تجهيز</span>
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] text-xs font-semibold text-[#102A43] rounded-lg cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() =>
              exportActivePrintContainerPdf(`لائحة_الجرد_${settings.schoolYear}`, {
                landscape: true,
                title: `لائحة الجرد والممتلكات - ${settings.schoolYear}`,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#102A43] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
          >
            <FileDown className="w-4 h-4" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DCE3EC] text-xs font-semibold text-[#102A43] rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#52606D]">إجمالي الوحدات المسجلة</p>
            <p className="font-mono-num font-bold text-2xl text-[#102A43] mt-1">{stats.totalUnits}</p>
          </div>
          <Package className="w-7 h-7 text-[#0F766E]" />
        </div>
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#52606D]">تجهيزات في حالة جيدة</p>
            <p className="font-mono-num font-bold text-2xl text-emerald-700 mt-1">{stats.goodUnits}</p>
          </div>
          <CheckCircle2 className="w-7 h-7 text-emerald-600" />
        </div>
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#52606D]">تحتاج صيانة / متلفة</p>
            <p className="font-mono-num font-bold text-2xl text-amber-700 mt-1">{stats.maintenanceUnits}</p>
          </div>
          <Wrench className="w-7 h-7 text-amber-600" />
        </div>
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#52606D]">القيمة التقديرية الإجمالية</p>
            <p className="font-mono-num font-bold text-xl text-[#102A43] mt-1">{formatMoney(stats.totalValue)} <span className="text-xs font-normal">درهم</span></p>
          </div>
          <AlertTriangle className="w-6 h-6 text-[#64748B]" />
        </div>
      </div>

      {/* Filters */}
      <div className="no-print bg-white border border-[#DCE3EC] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'ALL' | InventoryCategory)}
            className="px-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg bg-white"
          >
            <option value="ALL">جميع الفئات</option>
            {INVENTORY_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={condFilter}
            onChange={(e) => setCondFilter(e.target.value as 'ALL' | InventoryCondition)}
            className="px-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg bg-white"
          >
            <option value="ALL">جميع الحالات</option>
            {INVENTORY_CONDITIONS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم التجهيز أو القاعة..."
            className="pr-9 pl-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg w-60"
          />
        </div>
      </div>

      {/* Printable Official Inventory Sheet */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 print-only-container">
        <div className="hidden print:block">
          <OfficialHeader settings={settings} compact />
          <h2 className="font-display font-bold text-xl text-center text-[#102A43] my-3">
            لائحة الجرد والممتلكات والتجهيزات — الموسم الدراسي {settings.schoolYear}
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#102A43] text-white font-display">
              <tr>
                <th className="py-2.5 px-3 text-right">التجهيز / الممتلك</th>
                <th className="py-2.5 px-3 text-right">الفئة</th>
                <th className="py-2.5 px-3 text-center">الكمية</th>
                <th className="py-2.5 px-3 text-center">الحالة</th>
                <th className="py-2.5 px-3 text-center">تاريخ الاقتناء</th>
                <th className="py-2.5 px-3 text-right">المكان / القاعة</th>
                <th className="py-2.5 px-3 text-left">القيمة التقديرية</th>
                <th className="py-2.5 px-3 text-center no-print">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6]">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-2.5 px-3 font-semibold text-[#102A43]">
                    <div>{item.name}</div>
                    {item.notes && <div className="text-[11px] font-normal text-[#64748B]">{item.notes}</div>}
                  </td>
                  <td className="py-2.5 px-3 text-[#334155]">{item.category}</td>
                  <td className="py-2.5 px-3 text-center font-mono-num font-bold">{item.quantity}</td>
                  <td className="py-2.5 px-3 text-center">
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        item.condition === 'جيدة'
                          ? 'bg-emerald-50 text-emerald-800'
                          : item.condition === 'تحتاج صيانة'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-rose-50 text-rose-800'
                      }`}
                    >
                      {item.condition}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono-num">{item.acquisitionDate || '—'}</td>
                  <td className="py-2.5 px-3 text-[#52606D]">{item.location || '—'}</td>
                  <td className="py-2.5 px-3 text-left font-mono-num">
                    {item.estimatedValue > 0 ? `${formatMoney(item.estimatedValue * item.quantity)} درهم` : '—'}
                  </td>
                  <td className="py-2.5 px-3 no-print">
                    <div className="flex items-center justify-center gap-1">
                      <button type="button" onClick={() => openEdit(item)} className="p-1.5 text-[#1A3A5C] hover:bg-slate-100 rounded-lg cursor-pointer">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => onDeleteItem(item.id)} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#64748B]">
                    لا توجد تجهيزات مسجلة في سجل الجرد. انقر على «إضافة تجهيز» لبدء الجرد.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="hidden print:block mt-6">
          <OfficialSignatures
            compact
            items={[
              { title: 'المسؤول عن الجرد', subtitle: '' },
              { title: 'مدير المركز', subtitle: settings.directorName },
              { title: 'رئيسة الجمعية', subtitle: settings.presidentName },
            ]}
          />
        </div>
      </div>

      {/* Add/Edit Inventory Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'تعديل بيانات التجهيز' : 'إضافة تجهيز جديد للجرد'}
        maxWidth="max-w-xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!form.name.trim()) return;
            await onSaveItem(form, editingId);
            setModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">اسم التجهيز / الممتلك *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="مثال: طاولة ترويض طبي، حاسوب محمول، كرسي متحرك..."
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">الفئة</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as InventoryCategory })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
              >
                {INVENTORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">الحالة</label>
              <select
                value={form.condition}
                onChange={(e) => setForm({ ...form, condition: e.target.value as InventoryCondition })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
              >
                {INVENTORY_CONDITIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">الكمية</label>
              <input
                type="number"
                min={1}
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">تاريخ الاقتناء</label>
              <input
                type="date"
                value={form.acquisitionDate}
                onChange={(e) => setForm({ ...form, acquisitionDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">القيمة التقديرية للوحدة (درهم)</label>
              <input
                type="number"
                min={0}
                value={form.estimatedValue}
                onChange={(e) => setForm({ ...form, estimatedValue: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">المكان / القاعة</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">ملاحظات</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border border-[#DCE3EC] rounded-lg cursor-pointer">
              إلغاء
            </button>
            <button type="submit" className="px-5 py-2 text-sm text-white bg-[#0F766E] rounded-lg cursor-pointer">
              حفظ في الجرد
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
