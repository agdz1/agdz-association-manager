/**
 * Normalizes a phone number (especially Moroccan 06/07/05 numbers) and returns a WhatsApp wa.me link.
 */
export function buildWhatsAppUrl(rawPhone: string, message?: string): string | null {
  const digits = String(rawPhone || '').replace(/[^0-9+]/g, '');
  if (!digits) return null;

  let intl = digits;
  if (intl.startsWith('+')) {
    intl = intl.slice(1);
  } else if (intl.startsWith('00')) {
    intl = intl.slice(2);
  } else if (intl.startsWith('0') && intl.length >= 9) {
    intl = `212${intl.slice(1)}`;
  }

  const base = `https://wa.me/${intl}`;
  if (message && message.trim()) {
    return `${base}?text=${encodeURIComponent(message.trim())}`;
  }
  return base;
}

export function openWhatsAppChat(rawPhone: string, message?: string): void {
  const url = buildWhatsAppUrl(rawPhone, message);
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}
