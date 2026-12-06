// Display helpers for the staff WhatsApp inbox: phone numbers, chat titles, list previews,
// message bodies and day labels. Pure functions, no React.

// Country codes we see in the inbox, longest first so "+971" wins over "+97".
const COUNTRY_CODES = [
  '971', '966', '974', '968', '965', '973', '962', '961', '964', '880', '977', '975', '960', '254', '234', '233', '855',
  '92', '91', '94', '93', '90', '60', '65', '27', '44', '49', '48', '39', '33', '34', '31', '20', '86', '81', '82', '61',
  '1', '7',
];

function digitsOf(value: string | null | undefined): string {
  return String(value ?? '').replace(/\D/g, '');
}

/**
 * WhatsApp sometimes gives us an internal account ID instead of a phone number (14+ digits,
 * e.g. "98067709698067"). These can't be called and aren't a real number.
 */
export function isInternalWhatsAppId(phone: string | null | undefined): boolean {
  return digitsOf(phone).length >= 14;
}

/** "923472873215" → "+92 347 2873215", "97455123456" → "+974 5512 3456". */
export function formatPhone(phone: string | null | undefined): string {
  const digits = digitsOf(phone);
  if (!digits) return '';
  if (isInternalWhatsAppId(digits)) return digits;
  if (digits.length === 12 && digits.startsWith('92')) {
    return `+92 ${digits.slice(2, 5)} ${digits.slice(5)}`;
  }
  const code = COUNTRY_CODES.find((c) => digits.startsWith(c) && digits.length - c.length >= 6);
  if (!code) return `+${digits}`;
  const rest = digits.slice(code.length);
  // 9 digits (Saudi, UAE mobiles): "55 123 4567"; otherwise split in two.
  if (rest.length === 9) return `+${code} ${rest.slice(0, 2)} ${rest.slice(2, 5)} ${rest.slice(5)}`;
  const half = Math.ceil(rest.length / 2);
  return `+${code} ${rest.slice(0, half)} ${rest.slice(half)}`;
}

/** What to call a chat: candidate name, then WhatsApp name, then the number. */
export function conversationTitle(c: {
  candidate_name?: string | null;
  display_name?: string | null;
  phone_number?: string | null;
}): string {
  const name = (c.candidate_name || c.display_name || '').trim();
  if (name) return name;
  if (isInternalWhatsAppId(c.phone_number)) return 'Unknown number';
  return formatPhone(c.phone_number) || 'Unknown contact';
}

/** True when the chat has a real name (so the number can be shown underneath it). */
export function hasContactName(c: { candidate_name?: string | null; display_name?: string | null }): boolean {
  return Boolean((c.candidate_name || c.display_name || '').trim());
}

const TAG_LABELS: Record<string, string> = {
  document: '📄 Document',
  image: '📷 Photo',
  audio: '🎤 Voice message',
  voice: '🎤 Voice message',
  video: '🎥 Video',
  sticker: '🙂 Sticker',
  location: '📍 Location',
  contacts: '👤 Contact card',
  reaction: 'Reacted to a message',
  revoke: '🚫 Message deleted',
  unsupported: 'Unsupported message',
  interactive: 'Tapped a menu option',
  button: 'Tapped a button',
  template: '📋 Template message',
  order: '🛒 Order',
  system: 'System message',
};

/**
 * Turns the stored last-message preview into something a person can read: internal tags
 * like "[document]", "[buttons] …" and "[FALISHA_BRIDGE] …" never reach the screen.
 */
export function cleanPreview(preview: string | null | undefined): string {
  const text = String(preview ?? '').trim();
  if (!text) return '';
  const bridge = text.match(/^\[FALISHA_BRIDGE\]\s*(.*?)\s*<=/);
  if (bridge) return `↪ Forwarded from ${bridge[1] || 'the old number'}`;
  const template = text.match(/^\[template:([^\]]+)\]/);
  if (template) return `📋 Template: ${template[1].replace(/_/g, ' ')}`;
  const prefixed = text.match(/^\[(buttons|list)\]\s*([\s\S]*)$/);
  if (prefixed) return prefixed[2].trim() || 'Menu';
  const tag = text.match(/^\[([a-z_]+)\]$/i);
  if (tag) return TAG_LABELS[tag[1].toLowerCase()] ?? 'Message';
  return text;
}

/** Message body without internal prefixes ("[buttons] Welcome…" → "Welcome…"). */
export function cleanBody(body: string | null | undefined): string | null {
  const text = String(body ?? '');
  if (!text.trim()) return null;
  const prefixed = text.match(/^\[(buttons|list)\]\s*([\s\S]*)$/);
  if (prefixed) return prefixed[2].trim() || null;
  if (/^\[[^\]\s]+\]$/.test(text.trim())) return null; // bare tag like "[document]"
  return text;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Divider label between messages: "Today", "Yesterday", "Wednesday", "3 Dec 2026". */
export function dayLabel(value: string | Date, now: Date = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return date.toLocaleDateString('en-GB', { weekday: 'long' });
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Time shown on the chat list: "14:05", "Yesterday", "Wed", "03/12/26". */
export function listTimeLabel(value: string | null | undefined, now: Date = new Date()): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days === 0) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return date.toLocaleDateString('en-GB', { weekday: 'short' });
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

/** Unread badge text, capped like WhatsApp. */
export function unreadBadge(count: number): string {
  return count > 99 ? '99+' : String(count);
}
