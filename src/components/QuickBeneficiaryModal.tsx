import React, { useState } from 'react';
import {
  DISABILITY_SEVERITIES,
  DISABILITY_TYPE_LABELS,
  OFFICIAL_DISABILITY_CODES,
  SERVICE_DEFINITIONS,
  type Beneficiary,
  type DisabilitySeverity,
  type DisabilityType,
  type Gender,
  type ServiceKey,
} from '../types';
import { Modal } from './Modal';

interface QuickBeneficiaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (createdId: number) => void;
  onSaveBeneficiary: (data: Omit<Beneficiary, 'id'>) => Promise<number>;
  zIndexClass?: string;
}

const DEFAULT_SERVICES: Record<ServiceKey, boolean> = {
  specialEducation: true,
  ortho: false,
  kine: false,
  psychomot: false,
  ergo: false,
  psychologicalSupport: false,
  vocationalTraining: false,
  transport: true,
};

function makeEmptyBeneficiary(): Omit<Beneficiary, 'id'> {
  return {
    fullName: '',
    gender: 'ذكر',
    age: 8,
    birthDate: '',
    disabilityType: 'A',
    disabilitySeverity: 'متوسطة',
    guardianName: '',
    guardianCin: '',
    guardianPhone: '',
    fatherName: '',
    motherName: '',
    address: '',
    diagnosis: '',
    services: { ...DEFAULT_SERVICES },
    enrollmentDate: new Date().toISOString().slice(0, 10),
    notes: '',
  };
}

export const QuickBeneficiaryModal: React.FC<QuickBeneficiaryModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  onSaveBeneficiary,
  zIndexClass = 'z-[60]',
}) => {
  const [form, setForm] = useState<Omit<Beneficiary, 'id'>>(makeEmptyBeneficiary());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const toggleService = (key: ServiceKey) => {
    setForm((prev) => ({
      ...prev,
      services: { ...prev.services, [key]: !prev.services[key] },
    }));
  };

  const handleClose = () => {
    setForm(makeEmptyBeneficiary());
    setSaveError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    if (!form.fullName.trim() || !form.guardianName.trim() || !form.guardianCin.trim()) return;
    setSaving(true);
    try {
      const newId = await onSaveBeneficiary(form);
      setForm(makeEmptyBeneficiary());
      onCreated(newId);
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المستفيد.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="إضافة مستفيد جديد (مع اعتماده فوراً في الوثيقة)"
      maxWidth="max-w-3xl"
      zIndexClass={zIndexClass}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {saveError && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
            {saveError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-[#102A43] mb-1">
              الاسم الكامل للطفل(ة) *
            </label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="الاسم والنسب..."
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">الجنس *</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
            >
              <option value="ذكر">ذكر</option>
              <option value="أنثى">أنثى</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">السن (سنوات)</label>
            <input
              type="number"
              min={1}
              max={30}
              value={form.age}
              onChange={(e) => setForm({ ...form, age: Number(e.target.value) || 0 })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">تاريخ الازدياد</label>
            <input
              type="date"
              value={form.birthDate}
              onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">تاريخ التسجيل</label>
            <input
              type="date"
              value={form.enrollmentDate}
              onChange={(e) => setForm({ ...form, enrollmentDate: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">نوع الإعاقة *</label>
            <select
              value={form.disabilityType}
              onChange={(e) => setForm({ ...form, disabilityType: e.target.value as DisabilityType })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
            >
              {OFFICIAL_DISABILITY_CODES.map((code) => (
                <option key={code} value={code}>
                  {code} — {DISABILITY_TYPE_LABELS[code].ar}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">درجة الإعاقة *</label>
            <select
              value={form.disabilitySeverity}
              onChange={(e) => setForm({ ...form, disabilitySeverity: e.target.value as DisabilitySeverity })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
            >
              {DISABILITY_SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {sev}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">التشخيص الدقيق</label>
            <input
              type="text"
              value={form.diagnosis}
              onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
              placeholder="مثال: اضطراب طيف التوحد"
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">اسم ولي الأمر *</label>
            <input
              type="text"
              required
              value={form.guardianName}
              onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">
              رقم البطاقة الوطنية (CIN) *
            </label>
            <input
              type="text"
              required
              dir="ltr"
              value={form.guardianCin}
              onChange={(e) => setForm({ ...form, guardianCin: e.target.value.toUpperCase() })}
              placeholder="PB145820"
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#102A43] mb-1">هاتف ولي الأمر</label>
            <input
              type="text"
              dir="ltr"
              value={form.guardianPhone}
              onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
              placeholder="0661000000"
              className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg font-mono-num text-left"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[#DCE3EC]">
          <label className="block text-sm font-semibold text-[#102A43] mb-2.5">
            الخدمات المستفاد منها بالمركز
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {SERVICE_DEFINITIONS.map((s) => {
              const checked = form.services[s.key];
              return (
                <label
                  key={s.key}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#E6F4F1] border-[#0F766E] text-[#102A43] font-medium'
                      : 'bg-[#F8FAFC] border-[#DCE3EC] text-[#52606D] hover:bg-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleService(s.key)}
                    className="w-4 h-4 accent-[#0F766E] rounded"
                  />
                  <span>{s.labelAr}</span>
                </label>
              );
            })}
          </div>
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
            className="px-5 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#0B5D56] rounded-lg disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'جاري الحفظ...' : 'حفظ واختيار المستفيد'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
