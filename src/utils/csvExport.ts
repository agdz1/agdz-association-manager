import { saveAs } from 'file-saver';
import {
  ATTENDANCE_STATUS_META,
  type AttendanceRecord,
  type Beneficiary,
  type MedicalStaff,
} from '../types';
import { sanitizeFilename } from './officeExport';

function escapeCsvCell(value: string | number | undefined | null): string {
  let s = String(value ?? '');
  if (/^[\t\r=+\-@]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Exports attendance records as an Excel-compatible UTF-8 CSV (with BOM)
 * so Arabic characters render properly in Microsoft Excel / LibreOffice Calc.
 */
export function exportAttendanceCsv(
  records: AttendanceRecord[],
  beneficiaries: Beneficiary[],
  staff: MedicalStaff[],
  filenamePrefix = 'تقرير_الغياب_والحضور'
): void {
  const benMap = new Map(beneficiaries.map((b) => [b.id, b]));
  const staffMap = new Map(staff.map((s) => [s.id, s]));

  const headers = [
    'التاريخ',
    'الفترة',
    'نوع الشخص',
    'الفئة الفرعية',
    'الاسم الكامل',
    'الحالة',
    'وقت الوصول',
    'وقت المغادرة',
    'المبرر / السبب',
    'ملاحظات',
    'المسجِّل',
  ];

  const rows = records.map((r) => {
    const isBen = r.personType === 'beneficiary';
    const ben = isBen ? benMap.get(r.personId) : undefined;
    const st = !isBen ? staffMap.get(r.personId) : undefined;
    const name = isBen ? ben?.fullName ?? `#${r.personId}` : st?.fullName ?? `#${r.personId}`;
    const subCategory = isBen ? 'مستفيد' : st?.staffCategory ?? 'أطر وموظفون';

    return [
      r.date,
      r.period === 'morning' ? 'صباحاً' : 'زوالاً',
      isBen ? 'المستفيدون' : 'الأطر والعاملات والإدارة',
      subCategory,
      name,
      ATTENDANCE_STATUS_META[r.status]?.label ?? r.status,
      r.arrivalTime,
      r.departureTime,
      r.reason,
      r.notes,
      r.recordedBy,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  saveAs(blob, `${sanitizeFilename(filenamePrefix)}_${dateStamp}.csv`);
}

/**
 * Exports a compact per-person attendance summary table for Excel.
 */
export function exportAttendanceSummaryCsv(
  summaryRows: Array<{
    name: string;
    group: string;
    category: string;
    present: number;
    absent: number;
    excused: number;
    late: number;
    leave: number;
    ratePct: string;
  }>,
  filenamePrefix = 'ملخص_المواظبة_والإحصائيات'
): void {
  const headers = [
    'الاسم الكامل',
    'المجموعة',
    'الفئة',
    'حاضر',
    'غائب (غير مبرر)',
    'غياب مبرر',
    'متأخر',
    'رخصة',
    'نسبة الحضور (%)',
  ];

  const rows = summaryRows.map((r) =>
    [r.name, r.group, r.category, r.present, r.absent, r.excused, r.late, r.leave, r.ratePct]
      .map(escapeCsvCell)
      .join(',')
  );

  const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  saveAs(blob, `${sanitizeFilename(filenamePrefix)}_${dateStamp}.csv`);
}
