import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface CertificateQrBlockProps {
  referenceNumber: string;
  beneficiaryName: string;
  issueDate: string;
  docTypeLabel: string;
  showDigitalStamp: boolean;
  associationName: string;
}

export const CertificateQrBlock: React.FC<CertificateQrBlockProps> = ({
  referenceNumber,
  beneficiaryName,
  issueDate,
  docTypeLabel,
  showDigitalStamp,
  associationName,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    const payload = [
      `المرجع: ${referenceNumber}`,
      `الوثيقة: ${docTypeLabel}`,
      `المعني(ة): ${beneficiaryName}`,
      `التاريخ: ${issueDate}`,
      `الجهة: ${associationName}`,
    ].join('\n');

    QRCode.toDataURL(payload, {
      width: 112,
      margin: 1,
      color: { dark: '#102A43', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [referenceNumber, beneficiaryName, issueDate, docTypeLabel, associationName]);

  return (
    <div className="avoid-break mt-4 pt-3 border-t border-dashed border-slate-300 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        {qrDataUrl && (
          <img
            src={qrDataUrl}
            alt={`QR ${referenceNumber}`}
            className="w-16 h-16 border border-slate-200 rounded p-0.5 bg-white shrink-0"
          />
        )}
        <div className="text-[10.5px] text-[#475569] leading-5">
          <p className="font-display font-bold text-[#102A43]">رمز التحقق الرقمي للوثيقة</p>
          <p className="font-mono-num">المرجع: {referenceNumber}</p>
          <p className="font-mono-num">التاريخ: {issueDate}</p>
        </div>
      </div>

      {showDigitalStamp && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border-2 border-[#0F766E]/60 bg-[#E6F4F1]/40 text-[#0F766E] text-center">
          <div className="text-[10px] leading-4">
            <p className="font-display font-bold">الختم والتوقيع الرقمي المعتمد</p>
            <p className="font-semibold text-[#102A43]">{associationName}</p>
            <p className="font-mono-num text-[9.5px] text-[#475569]">مؤشر إلكترونياً · {issueDate}</p>
          </div>
        </div>
      )}
    </div>
  );
};
