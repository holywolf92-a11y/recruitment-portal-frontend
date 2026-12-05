// Phone checks for the public application forms (candidate, employer, partner).
// The country code is picked from a list; the box next to it takes the local number.

/** Digits allowed after the country code for mobile/WhatsApp numbers: [min, max], plus an example. */
const NATIONAL_NUMBER_RULES: Record<string, { min: number; max: number; example: string }> = {
  '+92': { min: 10, max: 10, example: '300 1234567' },
  '+91': { min: 10, max: 10, example: '98765 43210' },
  '+880': { min: 10, max: 10, example: '1712 345678' },
  '+977': { min: 10, max: 10, example: '984 1234567' },
  '+94': { min: 9, max: 9, example: '71 234 5678' },
  '+93': { min: 9, max: 9, example: '70 123 4567' },
  '+975': { min: 8, max: 8, example: '17 12 3456' },
  '+960': { min: 7, max: 7, example: '771 2345' },
  '+971': { min: 9, max: 9, example: '50 123 4567' },
  '+966': { min: 9, max: 9, example: '50 123 4567' },
  '+974': { min: 8, max: 8, example: '5512 3456' },
  '+968': { min: 8, max: 8, example: '9212 3456' },
  '+965': { min: 8, max: 8, example: '5001 2345' },
  '+973': { min: 8, max: 8, example: '3600 1234' },
  '+962': { min: 9, max: 9, example: '79 123 4567' },
  '+961': { min: 7, max: 8, example: '71 123 456' },
  '+964': { min: 10, max: 10, example: '790 123 4567' },
};
const DEFAULT_RULE = { min: 7, max: 12, example: '' };

function ruleFor(countryCode: string) {
  return NATIONAL_NUMBER_RULES[countryCode] || DEFAULT_RULE;
}

/** Placeholder for the number box, e.g. "5512 3456" for Qatar. */
export function phonePlaceholder(countryCode: string): string {
  return ruleFor(countryCode).example || 'Mobile number';
}

/**
 * The local number as digits only: drops a country code typed again in the box
 * ("+974 5512 3456" or "00974…") and a leading trunk 0 ("0300 1234567").
 * Returns null when the box holds a different country's code.
 */
export function cleanNationalNumber(countryCode: string, rawNumber: string): string | null {
  const ccDigits = countryCode.replace(/\D/g, '');
  const typed = rawNumber.trim();
  let digits = typed.replace(/\D/g, '');
  const rule = ruleFor(countryCode);

  if (/^(\+|00)/.test(typed)) {
    if (typed.startsWith('00')) digits = digits.slice(2);
    if (!digits.startsWith(ccDigits)) return null;
    digits = digits.slice(ccDigits.length);
  } else if (ccDigits && digits.startsWith(ccDigits) && digits.length > rule.max) {
    const rest = digits.slice(ccDigits.length).replace(/^0+/, '');
    if (rest.length >= rule.min && rest.length <= rule.max) digits = rest;
  }

  // Italy keeps its leading 0 for landlines; everywhere else it is only a local trunk prefix.
  if (countryCode !== '+39') digits = digits.replace(/^0+/, '');
  return digits;
}

/** Error text for the number box, or '' when the number looks right. */
export function validateApplicationPhone(countryCode: string, rawNumber: string, countryLabel?: string): string {
  if (!rawNumber.trim()) return 'Phone / WhatsApp number is required.';
  const digits = cleanNationalNumber(countryCode, rawNumber);
  if (digits === null) {
    return 'This number starts with a different country code. Choose that country in the list, then type the rest of the number.';
  }
  const rule = ruleFor(countryCode);
  if (digits.length >= rule.min && digits.length <= rule.max) return '';

  const where = countryLabel || countryCode;
  const count = rule.min === rule.max ? `${rule.min}` : `${rule.min}–${rule.max}`;
  const example = rule.example ? `, e.g. ${countryCode} ${rule.example}` : '';
  if (rule === DEFAULT_RULE) return `Please enter a valid phone number (without the country code${example}).`;
  return `${where} numbers have ${count} digits after ${countryCode}${example}. You entered ${digits.length}.`;
}

/** The full number sent to the server: "+974 55123456". */
export function buildApplicationPhone(countryCode: string, rawNumber: string): string {
  const digits = cleanNationalNumber(countryCode, rawNumber);
  return `${countryCode} ${digits ?? rawNumber.replace(/\D/g, '')}`.trim();
}
