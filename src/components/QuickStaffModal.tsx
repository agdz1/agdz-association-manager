import React, { useState } from 'react';
import {
  STAFF_CATEGORIES,
  STAFF_SPECIALTIES,
  type DaySchedule,
  type MedicalStaff,
  type StaffCategory,
  type StaffContractType,
  type WorkDayKey,
} from '../types';
import { Modal } from './Modal';

interface QuickStaffModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (createdId: number) => void;
  onSaveStaff: (data: Omit<MedicalStaff, 'id'>) => Promise<number>;
}

const DEFAULT_SCHEDULE: Record<WorkDayKey, DaySchedule> = {
  mon: { morning: true, evening: true },
  tue: { morning: true, evening: true },
  wed: { morning: true, evening: true },
  thu: { morning: true, evening: true },
  fri: { morning: true, evening: true },
  sat: { morning: true, evening: false },
};

function makeEmptyStaff(): Omit<MedicalStaff, 'id'> {
  return {
    fullName: '',
    specialty: 'التربية الخاصة',
    staffCategory: 'تربوي',
    cin: '',
    diploma: '',
    experienceYears: 2,
    cnssDeclared: true,
    cnssReason: '',
    contractType: 'دائم',
    phone: '',
    schedule: JSON.parse(JSON.stringify(DEFAULT_SCHEDULE)),
    notes: '',
  };
}

export const QuickStaffModal: React.FC<QuickStaffModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  onSaveStaff,
}) => {
  const [form, setForm] = useState<Omit<MedicalStaff, 'id'>>(makeEmptyStaff());
  const [saving, setSaving] = useState(false);

  const handleClose = () => {
    setForm(makeEmptyStaff());
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim()) return;
    setSaving(true);
    try {
      const newId = await onSaveStaff(form);
      setForm(makeEmptyStaff());
      onCreated(newId);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="إضافة إطار / مربية / موظف جديد لفضاء الأطر"
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-[#102A43] mb-1">الاسم الكامل *</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="مثال: ذة. ..."
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">رقم البطاقة الوطنية (CIN)</label>
            <input
              type="text"
              dir="ltr"
              value={form.cin}
              onChange={(e) => setForm({ ...form, cin: e.target.value.toUpperCase() })}
              placeholder="PB..."
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">الفئة الوظيفية *</label>
            <select
              value={form.staffCategory}
              onChange={(e) => setForm({ ...form, staffCategory: e.target.value as StaffCategory })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
            >
              {STAFF_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">مجال التخصص / المهمة *</label>
            <select
              value={form.specialty}
              onChange={(e) => setForm({ ...form, specialty: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
            >
              {STAFF_SPECIALTIES.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">نوع التعاقد</label>
            <select
              value={form.contractType}
              onChange={(e) => setForm({ ...form, contractType: e.target.value as StaffContractType })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
            >
              <option value="دائم">متعاقد(ة) بصفة دائمة</option>
              <option value="حصص محددة">متعاقد(ة) لحصص محددة</option>
              <option value="رهن الإشارة">موضوع رهن الإشارة</option>
              <option value="متطوع">متطوع(ة)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">الشهادة أو الدبلوم</label>
            <input
              type="text"
              value={form.diploma}
              onChange={(e) => setForm({ ...form, diploma: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">سنوات التجربة</label>
            <input
              type="number"
              min={0}
              value={form.experienceYears}
              onChange={(e) => setForm({ ...form, experienceYears: Number(e.target.value) || 0 })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">رقم الهاتف</label>
            <input
              type="text"
              dir="ltr"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="0661000000"
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-[#102A43] cursor-pointer">
            <input
              type="checkbox"
              checked={form.cnssDeclared}
              onChange={(e) => setForm({ ...form, cnssDeclared: e.target.checked })}
              className="w-4 h-4 accent-[#0F766E]"
            />
            <span>مصرح به لدى الصندوق الوطني للضمان الاجتماعي (CNSS)</span>
          </label>
        </div>

        <div>
          <label className="block text-sm font-medium text-[#102A43] mb-1">ملاحظات مهنية / المهام المسندة</label>
          <textarea
            rows={2}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#DCE3EC]">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-[#52606D] bg-white border border-[#DCE3EC] rounded-lg cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium text-white bg-[#102A43] hover:bg-[#1A3A5C] rounded-lg disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'جاري الحفظ...' : 'حفظ وإدراج في فضاء الأطر'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
