import React, { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import type { AssociationSettings } from '../types';

interface OfficialHeaderProps {
  settings: AssociationSettings;
  compact?: boolean;
}

export const OfficialHeader: React.FC<OfficialHeaderProps> = ({ settings, compact = false }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [settings.logoUrl]);

  return (
    <header className={`border-b-2 border-[#102A43] ${compact ? 'pb-2 mb-3' : 'pb-3 mb-5'}`}>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        {/* Arabic Right Block */}
        <div className="text-right leading-snug">
          <p className={`font-display font-bold text-[#102A43] ${compact ? 'text-[12px]' : 'text-[14px]'}`}>
            {settings.associationNameAr}
          </p>
          <p className={`font-display font-semibold text-[#0F766E] ${compact ? 'text-[11px]' : 'text-[13px]'}`}>
            {settings.centerNameAr}
          </p>
          <p className={`text-[#475569] ${compact ? 'text-[10px]' : 'text-[11.5px]'}`}>
            {settings.city} · {settings.province} · الموسم الدراسي {settings.schoolYear}
          </p>
        </div>

        {/* Center Logo Emblem */}
        <div className={`flex items-center justify-center shrink-0 ${compact ? 'w-14 h-14' : 'w-20 h-20'}`}>
          {!imgError && settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={settings.associationNameAr}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-contain rounded-full"
            />
          ) : (
            <div className="w-full h-full rounded-full border-2 border-[#102A43] bg-[#E6F4F1] flex items-center justify-center text-[#0F766E]">
              <Award className={compact ? 'w-6 h-6' : 'w-8 h-8'} />
            </div>
          )}
        </div>

        {/* French Left Block */}
        <div dir="ltr" className="text-left leading-snug font-body">
          <p className={`font-bold text-[#102A43] ${compact ? 'text-[10.5px]' : 'text-[12px]'}`}>
            {settings.associationNameFr}
          </p>
          <p className={`font-semibold text-[#0F766E] ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
            {settings.centerNameFr}
          </p>
          <p className={`text-[#475569] ${compact ? 'text-[9.5px]' : 'text-[10.5px]'}`}>
            Agdz · Année scolaire {settings.schoolYear}
          </p>
        </div>
      </div>
    </header>
  );
};

interface OfficialSignaturesProps {
  items: Array<{ title: string; subtitle?: string }>;
  className?: string;
  compact?: boolean;
}

export const OfficialSignatures: React.FC<OfficialSignaturesProps> = ({
  items,
  className = '',
  compact = false,
}) => {
  return (
    <div
      className={`avoid-break ${compact ? 'mt-4 pt-2' : 'mt-6 pt-3'} border-t border-slate-300 grid gap-3 ${className}`}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item, idx) => (
        <div key={idx} className="text-center">
          <p className="font-display font-bold text-[12px] text-[#102A43]">{item.title}</p>
          {item.subtitle && <p className="text-[11px] text-[#475569] mt-0.5">{item.subtitle}</p>}
          <div className={compact ? 'h-9' : 'h-14'} />
          <p className="text-[10px] text-slate-400">................................</p>
        </div>
      ))}
    </div>
  );
};
