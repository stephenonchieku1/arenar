export function formatUnitType(rawType?: string | null): string {
  if (!rawType) return 'Unspecified';
  switch (rawType.toUpperCase()) {
    case 'BEDSITTER':
      return 'Bedsitter';
    case 'ONE_BEDROOM':
    case '1_BEDROOM':
    case '1BD':
      return '1BD';
    case 'TWO_BEDROOM':
    case '2_BEDROOM':
    case '2BD':
      return '2BD';
    case 'THREE_BEDROOM':
    case '3_BEDROOM':
    case '3BD':
      return '3BD';
    case 'STUDIO':
      return 'Studio';
    case 'COMMERCIAL':
      return 'Commercial';
    case 'SINGLE_ROOM':
      return 'Single Room';
    default:
      return rawType.replace(/_/g, ' ').replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.substring(1).toLowerCase());
  }
}

export function formatUnitTypeFull(rawType?: string | null): string {
  if (!rawType) return 'Unspecified';
  switch (rawType.toUpperCase()) {
    case 'BEDSITTER':
      return 'Bedsitter';
    case 'ONE_BEDROOM':
    case '1_BEDROOM':
    case '1BD':
      return '1 Bedroom (1BD)';
    case 'TWO_BEDROOM':
    case '2_BEDROOM':
    case '2BD':
      return '2 Bedroom (2BD)';
    case 'THREE_BEDROOM':
    case '3_BEDROOM':
    case '3BD':
      return '3 Bedroom (3BD)';
    case 'STUDIO':
      return 'Studio Apartment';
    case 'COMMERCIAL':
      return 'Commercial / Shop';
    case 'SINGLE_ROOM':
      return 'Single Room';
    default:
      return rawType.replace(/_/g, ' ').replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.substring(1).toLowerCase());
  }
}

export function formatCurrency(val: number | string | null | undefined): string {
  const num = typeof val === 'number' ? val : Number(val) || 0;
  return `KSh ${new Intl.NumberFormat('en-KE', { maximumFractionDigits: 0 }).format(num)}`;
}

export function parseCleanNumberInput(raw: string | number | null | undefined): number | '' {
  if (raw === null || raw === undefined || raw === '') return '';
  const str = String(raw).trim();
  if (str === '') return '';
  // Strip any leading zeros before digits (e.g. "0500" -> "500", "07" -> "7")
  const stripped = str.replace(/^0+(?=\d)/, '');
  if (stripped === '') return '';
  const parsed = Number(stripped);
  return isNaN(parsed) ? '' : Math.max(0, parsed);
}

export function formatDisplayDate(dateStr?: string | null): string {
  if (!dateStr || !dateStr.trim()) return '—';
  const cleanStr = dateStr.split('T')[0];
  const parts = cleanStr.split(/[-/.]/);
  if (parts.length === 3) {
    let year: number, month: number, day: number;
    if (parts[0].length === 4) {
      year = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
      day = parseInt(parts[2], 10);
    } else {
      day = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
      year = parseInt(parts[2], 10);
    }

    if (!isNaN(year) && !isNaN(month) && !isNaN(day) && month >= 1 && month <= 12) {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${months[month - 1]} ${day}, ${year}`;
    }
  }

  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  return dateStr;
}

export function formatDateDDMMYYYY(dateStr?: string | null): string {
  if (!dateStr || !dateStr.trim()) return '—';
  const cleanStr = dateStr.split('T')[0];
  const parts = cleanStr.split(/[-/.]/);
  if (parts.length === 3) {
    let year: number, month: number, day: number;
    if (parts[0].length === 4) {
      year = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
      day = parseInt(parts[2], 10);
    } else {
      day = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
      year = parseInt(parts[2], 10);
    }

    if (!isNaN(year) && !isNaN(month) && !isNaN(day) && month >= 1 && month <= 12) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
  }

  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  return dateStr;
}

/**
 * Formats any raw phone string into a clean international format suitable for WhatsApp (wa.me/NUMBER)
 * Converts Kenya local numbers (07XXXXXXXX, 01XXXXXXXX) to international format (2547XXXXXXXX, 2541XXXXXXXX).
 */
export function formatWhatsAppNumber(phone?: string | null): string {
  if (!phone || !phone.trim()) return '';

  let digits = phone.replace(/[^0-9]/g, '');
  if (!digits) return '';

  // Handle leading international double zero (e.g. 00254... -> 254...)
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  // If already starts with 254 (e.g. 254708012026 or 2548012026)
  if (digits.startsWith('254')) {
    return digits;
  }

  // If starts with 0 (e.g. 0708012026, 08012026, 0112345678)
  if (digits.startsWith('0')) {
    return '254' + digits.slice(1);
  }

  // If 7 to 9 digits without leading 0 (e.g. 708012026 or 8012026)
  if (digits.length >= 7 && digits.length <= 9) {
    return '254' + digits;
  }

  return digits;
}

/**
 * Formats a phone number for clean human display (e.g. +254 708 012 026)
 */
export function formatDisplayPhone(phone?: string | null): string {
  if (!phone || !phone.trim()) return '—';
  const clean = formatWhatsAppNumber(phone);
  if (clean.length === 12 && clean.startsWith('254')) {
    return `+254 ${clean.slice(3, 6)} ${clean.slice(6, 9)} ${clean.slice(9)}`;
  }
  return phone;
}

