import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { DEFAULT_ADMIN_ZONES, type AdminConfigStatus, type AdminProtectedZones } from '../types';

interface AdminGateProps {
  zoneLabel: string;
  description: string;
  adminStatus: AdminConfigStatus;
  adminUnlocked: boolean;
  onVerifyLogin: (username: string, password: string) => Promise<boolean>;
  onSetupAdmin: (
    username: string,
    password: string,
    zones: AdminProtectedZones
  ) => Promise<void>;
  onUnlocked: () => void;
  children: React.ReactNode;
}

export const AdminGate: React.FC<AdminGateProps> = ({
  zoneLabel,
  description,
  adminStatus,
  adminUnlocked,
  onVerifyLogin,
  onSetupAdmin,
  onUnlocked,
  children,
}) => {
  const [username, setUsername] = useState(adminStatus.username || 'admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [zones, setZones] = useState<AdminProtectedZones>(
    adminStatus.protectedZones || DEFAULT_ADMIN_ZONES
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (adminStatus.isConfigured && adminUnlocked) {
    return <>{children}</>;
  }

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanUser = username.trim() || 'admin';
    if (cleanUser.length < 2) {
      setError('اسم المشرف يجب أن يتكون من حرفين على الأقل.');
      return;
    }
    if (password.length < 6) {
      setError('كلمة المرور يجب أن تتكون من 6 أحرف أو أرقام على الأقل.');
      return;
    }
    if (password !== confirmPassword) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setBusy(true);
    try {
      await onSetupAdmin(cleanUser, password, zones);
      setPassword('');
      setConfirmPassword('');
      onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المشرف.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError('يرجى إدخال كلمة مرور المشرف.');
      return;
    }
    setBusy(true);
    try {
      const ok = await onVerifyLogin(username.trim(), password);
      if (!ok) {
        setError('اسم المستخدم أو كلمة المرور غير صحيحة.');
        return;
      }
      setPassword('');
      onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر التحقق من كلمة المرور.');
    } finally {
      setBusy(false);
    }
  };

  if (!adminStatus.isConfigured) {
    return (
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-6 max-w-2xl mx-auto">
        <div className="flex items-start gap-3 pb-4 border-b border-[#DCE3EC]">
          <div className="w-10 h-10 rounded-lg bg-[#E6F4F1] border border-[#0F766E]/25 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-[#0F766E]" />
          </div>
          <div>
            <h3 className="font-display font-bold text-base text-[#102A43]">
              إعداد حساب وكلمة مرور المشرف (Admin)
            </h3>
            <p className="text-xs text-[#52606D] mt-1 leading-relaxed">
              لحماية جوانب الضبط ({zoneLabel}) محلياً دون كلمات مرور افتراضية ثابتة، يرجى تعيين اسم
              المشرف وكلمة المرور الخاصة بكم. تُحفظ كلمة المرور مشفرة محلياً داخل قاعدة البيانات SQLite.
            </p>
          </div>
        </div>

        <form onSubmit={handleSetup} className="space-y-4 mt-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#102A43] mb-1">
                اسم حساب المشرف (Admin) *
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#102A43] mb-1">
                كلمة المرور الجديدة * (6+ خانات)
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#102A43] cursor-pointer"
                  aria-label="إظهار كلمة المرور"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#102A43] mb-1">
                تأكيد كلمة المرور *
              </label>
              <input
                type={showPass ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <div className="bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg p-3.5 space-y-2">
            <div className="text-xs font-bold text-[#102A43]">جوانب الضبط المحمية بكلمة المرور:</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-[#102A43]">
                <input
                  type="checkbox"
                  checked={zones.directorSpace}
                  onChange={(e) => setZones({ ...zones, directorSpace: e.target.checked })}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>فضاء مدير المركز</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[#102A43]">
                <input
                  type="checkbox"
                  checked={zones.attendanceControl}
                  onChange={(e) => setZones({ ...zones, attendanceControl: e.target.checked })}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>ضبط ومسك الغياب وفضاء الأطر</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[#102A43]">
                <input
                  type="checkbox"
                  checked={zones.staffManagement}
                  onChange={(e) => setZones({ ...zones, staffManagement: e.target.checked })}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>تدبير الأطر والموظفين و CNSS</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[#102A43]">
                <input
                  type="checkbox"
                  checked={zones.settingsControl}
                  onChange={(e) => setZones({ ...zones, settingsControl: e.target.checked })}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>الإعدادات والأمان والنسخ الاحتياطي</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-[#0F766E] hover:bg-[#0B5D56] text-white rounded-lg disabled:opacity-60 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{busy ? 'جاري التفعيل...' : 'إنشاء كلمة مرور المشرف والدخول'}</span>
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#DCE3EC] rounded-xl p-6 max-w-lg mx-auto">
      <div className="flex items-start gap-3 pb-4 border-b border-[#DCE3EC]">
        <div className="w-10 h-10 rounded-lg bg-[#102A43] flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5 text-white" />
        </div>
        <div>
          <h3 className="font-display font-bold text-base text-[#102A43]">
            منطقة محمية — {zoneLabel}
          </h3>
          <p className="text-xs text-[#52606D] mt-1 leading-relaxed">{description}</p>
        </div>
      </div>

      <form onSubmit={handleUnlock} className="space-y-4 mt-4">
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#102A43] mb-1">اسم المشرف</label>
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#102A43] mb-1">كلمة المرور *</label>
          <div className="relative">
            <input
              type={showPass ? 'text' : 'password'}
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="أدخل كلمة مرور المشرف"
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#102A43] cursor-pointer"
              aria-label="إظهار كلمة المرور"
            >
              {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-[#64748B]">
            يفتح القفل طيلة جلسة العمل الحالية إلى أن تضغط «قفل المشرف».
          </span>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-[#102A43] hover:bg-[#1A3A5C] text-white rounded-lg disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            <span>{busy ? 'جاري التحقق...' : 'فتح القفل'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
