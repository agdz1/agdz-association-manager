import React, { useState } from 'react';
import { Download, FileText, Paperclip, Plus, Trash2 } from 'lucide-react';
import type { DigitalAttachment } from '../types';

interface AttachmentsPanelProps {
  attachments: DigitalAttachment[];
  onChange: (next: DigitalAttachment[]) => void;
  presetLabels: string[];
  title?: string;
}

export const AttachmentsPanel: React.FC<AttachmentsPanelProps> = ({
  attachments,
  onChange,
  presetLabels,
  title = 'المرفقات الرقمية (PDF / صور)',
}) => {
  const [selectedLabel, setSelectedLabel] = useState<string>(presetLabels[0] || 'وثيقة مرفقة');

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (!dataUrl) return;
        const item: DigitalAttachment = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          label: selectedLabel || file.name,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          dataUrl,
          uploadedAt: new Date().toISOString().slice(0, 10),
        };
        onChange([...attachments, item]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleDownload = (att: DigitalAttachment) => {
    const a = document.createElement('a');
    a.href = att.dataUrl;
    a.download = att.fileName || `${att.label}`;
    a.click();
  };

  return (
    <div className="bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#102A43]">
          <Paperclip className="w-4 h-4 text-[#0F766E]" />
          <span>{title} ({attachments.length})</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedLabel}
            onChange={(e) => setSelectedLabel(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-[#DCE3EC] rounded-lg bg-white"
          >
            {presetLabels.map((lbl) => (
              <option key={lbl} value={lbl}>
                {lbl}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-medium cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>رفع ملف (PDF / صورة)</span>
            <input
              type="file"
              accept="application/pdf,image/*"
              multiple
              className="hidden"
              onChange={handleUpload}
            />
          </label>
        </div>
      </div>

      {attachments.length === 0 ? (
        <p className="text-xs text-[#64748B] text-center py-2">لا توجد مرفقات رقمية محفوظة لهذا الملف بعد.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {attachments.map((att) => {
            const isImg = att.mimeType.startsWith('image/');
            return (
              <div key={att.id} className="bg-white border border-[#DCE3EC] rounded-lg p-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {isImg ? (
                    <img src={att.dataUrl} alt={att.label} className="w-10 h-10 rounded object-cover border border-slate-200 shrink-0" />
                  ) : (
                    <div className="w-10 h-10 rounded bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#102A43] truncate">{att.label}</p>
                    <p className="text-[10.5px] text-[#52606D] truncate">{att.fileName} · {att.uploadedAt}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownload(att)}
                    title="تحميل / معاينة"
                    className="p-1.5 text-[#0F766E] hover:bg-[#E6F4F1] rounded cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange(attachments.filter((x) => x.id !== att.id))}
                    title="حذف المرفق"
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
