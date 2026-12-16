const ONES = [
  '',
  'واحد',
  'اثنان',
  'ثلاثة',
  'أربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'ثمانية',
  'تسعة',
  'عشرة',
  'أحد عشر',
  'اثنا عشر',
  'ثلاثة عشر',
  'أربعة عشر',
  'خمسة عشر',
  'ستة عشر',
  'سبعة عشر',
  'ثمانية عشر',
  'تسعة عشر',
];

const TENS = [
  '',
  'عشرة',
  'عشرون',
  'ثلاثون',
  'أربعون',
  'خمسون',
  'ستون',
  'سبعون',
  'ثمانون',
  'تسعون',
];

const HUNDREDS = [
  '',
  'مائة',
  'مائتان',
  'ثلاثمائة',
  'أربعمائة',
  'خمسمائة',
  'ستمائة',
  'سبعمائة',
  'ثمانمائة',
  'تسعمائة',
];

function convertUnder1000(n: number): string {
  if (n === 0) return '';
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rem = n % 100;

  if (h > 0) {
    parts.push(HUNDREDS[h]);
  }

  if (rem > 0) {
    if (rem < 20) {
      parts.push(ONES[rem]);
    } else {
      const o = rem % 10;
      const t = Math.floor(rem / 10);
      if (o > 0) {
        parts.push(`${ONES[o]} و${TENS[t]}`);
      } else {
        parts.push(TENS[t]);
      }
    }
  }

  return parts.join(' و');
}

function numberToArabicWords(num: number, isFollowedDirectlyByUnit = false): string {
  if (!Number.isFinite(num) || num === 0) return 'صفر';
  if (num < 0) return `ناقص ${numberToArabicWords(Math.abs(num), isFollowedDirectlyByUnit)}`;

  const millions = Math.floor(num / 1_000_000);
  const thousands = Math.floor((num % 1_000_000) / 1_000);
  const rest = num % 1_000;

  const parts: string[] = [];

  if (millions > 0) {
    const mod100 = millions % 100;
    const direct = isFollowedDirectlyByUnit && thousands === 0 && rest === 0;
    if (millions === 1) parts.push('مليون');
    else if (millions === 2) parts.push(direct ? 'مليونا' : 'مليونان');
    else if (mod100 >= 3 && mod100 <= 10 && millions <= 10) parts.push(`${convertUnder1000(millions)} ملايين`);
    else if (mod100 >= 11 && mod100 <= 99) parts.push(`${convertUnder1000(millions)} مليوناً`);
    else parts.push(`${convertUnder1000(millions)} مليون`);
  }

  if (thousands > 0) {
    const mod100 = thousands % 100;
    const direct = isFollowedDirectlyByUnit && rest === 0;
    if (thousands === 1) parts.push('ألف');
    else if (thousands === 2) parts.push(direct ? 'ألفا' : 'ألفان');
    else if (mod100 >= 3 && mod100 <= 10 && thousands <= 10) parts.push(`${convertUnder1000(thousands)} آلاف`);
    else if (mod100 >= 11 && mod100 <= 99) parts.push(`${convertUnder1000(thousands)} ألفاً`);
    else parts.push(`${convertUnder1000(thousands)} ألف`);
  }

  if (rest > 0) {
    parts.push(convertUnder1000(rest));
  }

  return parts.join(' و');
}

function currencyUnit(value: number, singular: string, dual: string, plural: string, accusative: string): string {
  const mod100 = value % 100;
  if (value === 0) return singular;
  if (value === 1) return singular;
  if (value === 2) return dual;
  if (mod100 >= 3 && mod100 <= 10) return plural;
  if (mod100 >= 11 && mod100 <= 99) return accusative;
  return singular;
}

/**
 * Converts a numeric Moroccan Dirham amount into formal Arabic words (درهم وسنتيم).
 * Example: 4250.50 -> "أربعة آلاف ومائتان وخمسون درهماً وخمسون سنتيماً"
 */
export function amountToArabicWords(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return '';
  const rounded = Math.round(amount * 100) / 100;
  const dirhams = Math.floor(rounded);
  const centimes = Math.round((rounded - dirhams) * 100);

  const dirhamText =
    dirhams === 0 && centimes > 0
      ? ''
      : dirhams === 1
      ? 'درهم واحد'
      : dirhams === 2
      ? 'درهمان'
      : `${numberToArabicWords(dirhams, true)} ${currencyUnit(dirhams, 'درهم', 'درهمان', 'دراهم', 'درهماً')}`;

  const centimeText =
    centimes === 0
      ? ''
      : centimes === 1
      ? 'سنتيم واحد'
      : centimes === 2
      ? 'سنتيمان'
      : `${numberToArabicWords(centimes, true)} ${currencyUnit(centimes, 'سنتيم', 'سنتيمان', 'سنتيمات', 'سنتيماً')}`;

  if (dirhamText && centimeText) {
    return `${dirhamText} و${centimeText}`;
  }
  return dirhamText || centimeText || 'صفر درهم';
}

export function formatMoney(amount: number): string {
  return new Intl.NumberFormat('fr-MA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateAr(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function computePercentage(part: number, total: number): string {
  if (total <= 0) return '0.0';
  return ((part / total) * 100).toFixed(1);
}
