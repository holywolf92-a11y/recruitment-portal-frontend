import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { API_BASE_URL, apiClient, type Candidate } from '../lib/apiClient';
import { useAuth, supabase } from '../lib/authContext';
import { StaffAlertsButton } from './StaffAlertsButton';
import {
  AlertCircle, ArrowLeft, Briefcase, CalendarClock, Check, CheckCheck, ChevronUp, Clock, Download,
  ExternalLink, FileText, Globe, Mic, Paperclip, Phone, Search, Send, Smile, Star, Trash2, User, X,
} from 'lucide-react';
import {
  AttachMenu, AttachmentPreview, EmojiPicker, formatDuration, planForFile, prepareImage,
  uploadWithProgress, useVoiceRecorder, voiceRecordingSupported, type AttachSource,
} from './whatsappComposerParts';
import {
  TemplatePicker, WindowBanner, prettyTemplateName, type InboxTemplate, type MessagingWindow,
} from './whatsappTemplatePicker';
import {
  cleanBody, cleanPreview, conversationTitle, dayLabel, formatPhone, hasContactName,
  isInternalWhatsAppId, listTimeLabel, unreadBadge,
} from '../lib/whatsappInboxFormat';

// ─── Candidate side panel ────────────────────────────────────────────────────

function CandidateSidePanel({
  candidateId,
  onViewProfile,
}: {
  candidateId: string;
  onViewProfile: (id: string) => void;
}) {
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setCandidate(null);
    setLoading(true);
    apiClient
      .getCandidate(candidateId)
      .then((c) => { if (!cancelled) { setCandidate(c); setLoading(false); } })
      .catch(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [candidateId]);

  const statusColor: Record<string, string> = {
    Deployed: WA_MID, Applied: '#2563eb', Pending: '#d97706', Cancelled: '#dc2626',
  };
  const sColor = (candidate?.status && statusColor[candidate.status]) || '#6b7280';

  return (
    <div
      className="hidden lg:flex"
      style={{
        width: 270, flexShrink: 0, flexDirection: 'column',
        background: '#fff', borderLeft: '1px solid #e5e7eb',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        overflowY: 'auto',
      }}
    >
      {/* Header */}
      <div style={{
        padding: '13px 16px', background: `linear-gradient(135deg, ${WA_DARK}, ${WA_MID})`,
        flexShrink: 0,
      }}>
        <div style={{ color: '#fff', fontWeight: 700, fontSize: 13 }}>Candidate Profile</div>
        <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11, marginTop: 1 }}>Linked to this chat</div>
      </div>

      {loading && (
        <div style={{ padding: 24, textAlign: 'center', color: '#9ca3af', fontSize: 12 }}>Loading…</div>
      )}

      {!loading && !candidate && (
        <div style={{ padding: 24, textAlign: 'center', color: '#9ca3af', fontSize: 12 }}>Could not load profile.</div>
      )}

      {!loading && candidate && (
        <>
          {/* Avatar + name */}
          <div style={{ padding: '20px 16px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            {candidate.profile_photo_signed_url ? (
              <img
                src={candidate.profile_photo_signed_url}
                alt={candidate.name}
                style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', border: `3px solid ${WA_MID}` }}
              />
            ) : (
              <WaAvatar name={candidate.name} size={72} />
            )}
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: '#111827', lineHeight: 1.3 }}>{candidate.name}</div>
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>{candidate.candidate_code}</div>
            </div>
            {candidate.status && (
              <span style={{
                fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 12,
                background: `${sColor}18`, color: sColor, border: `1px solid ${sColor}33`,
              }}>{candidate.status}</span>
            )}
          </div>

          <div style={{ borderTop: '1px solid #f3f4f6', margin: '0 12px' }} />

          {/* Info rows */}
          <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {candidate.position && (
              <InfoRow icon={<Briefcase size={13} color={WA_MID} />} label="Position" value={candidate.position} />
            )}
            {candidate.nationality && (
              <InfoRow icon={<Globe size={13} color={WA_MID} />} label="Nationality" value={candidate.nationality} />
            )}
            {candidate.gender && (
              <InfoRow icon={<User size={13} color={WA_MID} />} label="Gender" value={candidate.gender} />
            )}
            {candidate.phone && (
              <InfoRow icon={<Phone size={13} color={WA_MID} />} label="Phone" value={candidate.phone} />
            )}
            {candidate.experience_years != null && (
              <InfoRow icon={<Briefcase size={13} color="#6b7280" />} label="Experience" value={`${candidate.experience_years} yr${candidate.experience_years !== 1 ? 's' : ''}`} />
            )}
            {candidate.country_of_interest && (
              <InfoRow icon={<Globe size={13} color="#6b7280" />} label="Interested in" value={candidate.country_of_interest} />
            )}
          </div>

          <div style={{ flex: 1 }} />

          {/* View Profile button */}
          <div style={{ padding: '12px 16px', borderTop: '1px solid #f3f4f6' }}>
            <button
              onClick={() => onViewProfile(candidateId)}
              style={{
                width: '100%', padding: '9px 0', borderRadius: 10,
                background: `linear-gradient(135deg, ${WA_DARK}, ${WA_MID})`,
                border: 'none', color: '#fff', fontWeight: 700, fontSize: 13,
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              }}
            >
              <ExternalLink size={14} /> View Full Profile
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
      <div style={{ marginTop: 1, flexShrink: 0 }}>{icon}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 10, color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
        <div style={{ fontSize: 12, color: '#374151', fontWeight: 500, wordBreak: 'break-word', marginTop: 1 }}>{value}</div>
      </div>
    </div>
  );
}

// WhatsApp brand palette
const WA_DARK    = '#075E54';
const WA_MID     = '#128C7E';
const WA_LIGHT   = '#25D366';
const WA_OUT_BG  = '#DCF8C6';   // outbound bubble
const WA_CHAT_BG = '#E5DDD5';   // chat area background
const WA_TICK_BLUE = '#34B7F1'; // "read" ticks

const FONT_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

type ReplyMode = 'ai' | 'human';

const COMPOSER_ICON_BUTTON: React.CSSProperties = {
  width: 38, height: 44, flexShrink: 0, border: 'none', background: 'none', cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
};
const COMPOSER_ROUND_BUTTON: React.CSSProperties = {
  width: 44, height: 44, borderRadius: '50%', border: 'none', flexShrink: 0, cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s',
};

type Conversation = {
  id: string;
  phone_number: string;
  display_name: string | null;
  candidate_id?: string | null;
  candidate_name?: string | null;
  last_message_preview: string | null;
  last_message_at: string | null;
  unread_count: number;
  reply_mode: ReplyMode;
  taken_over_by: string | null;
  taken_over_at: string | null;
  taken_over_by_name?: string | null;
  /** Starred by the signed-in staff member. */
  is_favorite?: boolean;
  /** Who the chat is with (migration 047). `contact_type_check` = an automatic guess staff should confirm. */
  contact_type?: ContactType | null;
  contact_type_check?: boolean;
  contact_type_source?: string | null;
};

type ContactType = 'job_seeker' | 'candidate' | 'employer' | 'agency' | 'partner' | 'staff' | 'other' | 'unknown';
const CONTACT_TYPE_OPTIONS: Array<{ value: ContactType; label: string }> = [
  { value: 'job_seeker', label: 'Job seeker' },
  { value: 'candidate', label: 'Candidate' },
  { value: 'employer', label: 'Employer' },
  { value: 'agency', label: 'Agency' },
  { value: 'partner', label: 'Partner' },
  { value: 'staff', label: 'Staff' },
  { value: 'other', label: 'Other' },
];
/** Small label on list rows, only for the business contacts staff filter on. */
const CONTACT_TYPE_BADGE: Partial<Record<ContactType, { label: string; bg: string; fg: string }>> = {
  employer: { label: 'Employer', bg: '#fef3c7', fg: '#92400e' },
  agency: { label: 'Agency', bg: '#ede9fe', fg: '#5b21b6' },
  partner: { label: 'Partner', bg: '#ede9fe', fg: '#5b21b6' },
};

type ChatFilter = 'all' | 'unread' | 'favorites' | 'mine' | 'employers' | 'agencies';
const CHAT_FILTERS: Array<{ key: ChatFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'favorites', label: 'Favorites' },
  { key: 'mine', label: 'Mine' },
  { key: 'employers', label: 'Employers' },
  { key: 'agencies', label: 'Agencies' },
];
const TYPE_FILTER_KEYS: ChatFilter[] = ['employers', 'agencies'];
const FILTER_STORAGE_KEY = 'waInboxFilter';
type FilterCounts = {
  unread: number;
  favorites: number;
  mine: number;
  favoritesAvailable: boolean;
  employers: number;
  agencies: number;
  /** False until migration 047 (contact types) has run. */
  typesAvailable: boolean;
};

function savedFilter(): ChatFilter {
  try {
    const v = window.localStorage.getItem(FILTER_STORAGE_KEY);
    return v === 'unread' || v === 'favorites' || v === 'mine' || v === 'employers' || v === 'agencies' ? v : 'all';
  } catch {
    return 'all';
  }
}

type BotButton = { id?: string; title?: string };

type Message = {
  id: string;
  conversation_id: string;
  direction: 'inbound' | 'outbound' | 'ai';
  body: string | null;
  message_type: string;
  status: string;
  created_at: string;
  media_id: string | null;
  mime_type: string | null;
  file_name: string | null;
  sent_by_user_id?: string | null;
  is_template?: boolean;
  template_name?: string | null;
  /** Buttons a bot message offered (shown as chips under the text). */
  buttons?: BotButton[] | null;
  /** Bot message kind, e.g. "bot_interactive". */
  kind?: string | null;
  /** The original WhatsApp message for inbound rows (button replies, reactions, locations…). */
  inbound?: any;
  /** Media just sent from this device: shown from memory while (and after) it uploads. */
  localUrl?: string | null;
  /** Upload progress 0–1 while sending a file. */
  progress?: number | null;
  /** Why sending failed, shown under the bubble. */
  errorText?: string | null;
};

type AppointmentType = 'Interview' | 'Document Review' | 'Follow-up' | 'In-person Visit' | 'Video Call';
const APPT_TYPES: AppointmentType[] = ['Interview', 'Document Review', 'Follow-up', 'In-person Visit', 'Video Call'];

interface AppointmentForm {
  type: AppointmentType;
  date: string;
  time: string;
  durationMins: number;
  location: string;
  notes: string;
}

type PendingScroll =
  | { kind: 'bottom'; smooth: boolean }
  | { kind: 'keep'; fromHeight: number; fromTop: number };

// ─── Utility functions ──────────────────────────────────────────────────────

function formatBubbleTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function initialsFromName(value: string) {
  const parts = String(value || '').trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const second = parts.length > 1 ? parts[parts.length - 1]?.[0] : '';
  return (first + second).toUpperCase();
}

function playNotificationBeep() {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.6);
    setTimeout(() => ctx.close(), 1000);
  } catch {}
}

async function fetchJson(url: string, options: RequestInit) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${res.status}: ${text || res.statusText}`);
  }
  return res.json();
}

/** "400: {"error":"Fill in: {{1}}"}" -> "Fill in: {{1}}". */
function apiErrorText(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const json = msg.replace(/^\d{3}:\s*/, '');
  try {
    const parsed = JSON.parse(json);
    if (typeof parsed?.error === 'string') return parsed.error;
    if (typeof parsed?.error?.message === 'string') return parsed.error.message;
  } catch { /* not JSON */ }
  return msg;
}

/** Accepts both API rows (slim columns) and realtime rows (full `raw` payload). */
function toViewMessage(row: any): Message {
  const raw = row?.raw && typeof row.raw === 'object' ? row.raw : null;
  const inbound = row?.inbound ?? raw?.entry?.[0]?.changes?.[0]?.value?.messages?.[0] ?? null;
  const buttons = Array.isArray(row?.buttons) ? row.buttons : Array.isArray(raw?.buttons) ? raw.buttons : null;
  const kind = typeof row?.kind === 'string' ? row.kind : typeof raw?.kind === 'string' ? raw.kind : null;
  return {
    id: String(row.id),
    conversation_id: String(row.conversation_id),
    direction: row.direction,
    body: row.body ?? null,
    message_type: row.message_type || 'text',
    status: row.status || 'sent',
    created_at: row.created_at,
    media_id: row.media_id ?? null,
    mime_type: row.mime_type ?? null,
    file_name: row.file_name ?? null,
    sent_by_user_id: row.sent_by_user_id ?? null,
    is_template: Boolean(row.is_template),
    template_name: row.template_name ?? null,
    buttons,
    kind,
    inbound,
  };
}

function byTime(a: Message, b: Message) {
  return (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0);
}

/** Union of two message lists by id (later list wins), oldest first. */
function mergeMessages(a: Message[], b: Message[]): Message[] {
  const map = new Map<string, Message>();
  for (const m of a) map.set(m.id, m);
  for (const m of b) map.set(m.id, { ...(map.get(m.id) ?? {}), ...m });
  return Array.from(map.values()).sort(byTime);
}

function sortConversations(list: Conversation[]) {
  return [...list].sort(
    (a, b) => (Date.parse(b.last_message_at || '') || 0) - (Date.parse(a.last_message_at || '') || 0),
  );
}

function upsertConversation(list: Conversation[], conv: Conversation): Conversation[] {
  return sortConversations([conv, ...list.filter((c) => c.id !== conv.id)]);
}

function appendConversations(list: Conversation[], more: Conversation[]): Conversation[] {
  const seen = new Set(list.map((c) => c.id));
  return [...list, ...more.filter((c) => !seen.has(c.id))];
}

/** Text shown in a bubble, without internal tags. */
function bubbleBody(m: Message): string | null {
  const raw = String(m.body ?? '');
  if (/^\[(template:|FALISHA_BRIDGE\])/.test(raw.trim())) return cleanPreview(raw);
  return cleanBody(raw);
}

/** Extra line for inbound messages that aren't plain text (button replies, reactions…). */
function inboundExtra(m: Message): { text: string; href?: string } | null {
  const msg = m.inbound;
  if (!msg || m.direction !== 'inbound') return null;
  const reply = msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || msg.button?.text;
  if (reply) return { text: `↩ ${reply}` };
  if (msg.reaction?.emoji) return { text: `${msg.reaction.emoji} Reacted to a message` };
  if (msg.location) {
    const { latitude, longitude, name, address } = msg.location;
    const href = latitude != null && longitude != null ? `https://maps.google.com/?q=${latitude},${longitude}` : undefined;
    return { text: `📍 ${name || address || 'Shared a location'}`, href };
  }
  if (Array.isArray(msg.contacts) && msg.contacts[0]) {
    const c = msg.contacts[0];
    const name = c.name?.formatted_name || 'Contact';
    const phone = c.phones?.[0]?.phone || c.phones?.[0]?.wa_id || '';
    return { text: `👤 ${name}${phone ? ` · ${phone}` : ''}` };
  }
  return null;
}

// WhatsApp-style formatting: *bold*, _italic_, and clickable links. No lookbehind (older
// iPhones can't parse it).
const RICH_TEXT_RE =
  /(https?:\/\/[^\s]*[^\s.,!?:;)'"])|(^|[\s(])\*([^*\n]+)\*(?=$|[\s.,!?:;)])|(^|[\s(])_([^_\n]+)_(?=$|[\s.,!?:;)])/g;

function renderRichText(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  RICH_TEXT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = RICH_TEXT_RE.exec(text))) {
    if (match.index > last) out.push(text.slice(last, match.index));
    if (match[1]) {
      out.push(
        <a key={key++} href={match[1]} target="_blank" rel="noopener noreferrer"
          style={{ color: '#027eb5', textDecoration: 'underline', wordBreak: 'break-all' }}>{match[1]}</a>,
      );
    } else if (match[3] !== undefined) {
      out.push(match[2], <strong key={key++}>{match[3]}</strong>);
    } else if (match[5] !== undefined) {
      out.push(match[4], <em key={key++}>{match[5]}</em>);
    }
    last = RICH_TEXT_RE.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function isNarrowScreen() {
  return typeof window !== 'undefined' && window.matchMedia?.('(max-width: 639px)').matches;
}

// ─── Avatar ─────────────────────────────────────────────────────────────────

const AVATAR_COLOURS = [
  '#AB47BC', '#26A69A', '#EF5350', '#42A5F5',
  '#66BB6A', '#FFA726', '#EC407A', '#7E57C2',
];

function WaAvatar({ name, size = 44, unknown = false }: { name: string; size?: number; unknown?: boolean }) {
  if (unknown) {
    return (
      <div style={{
        width: size, height: size, borderRadius: '50%', background: '#cfd8dc',
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>
        <User size={Math.round(size * 0.55)} color="#fff" />
      </div>
    );
  }
  const initials = initialsFromName(name);
  const colour = AVATAR_COLOURS[(name.charCodeAt(0) || 0) % AVATAR_COLOURS.length];
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      background: colour,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: '#fff', fontSize: size * 0.34, fontWeight: 700, flexShrink: 0,
    }}>
      {initials}
    </div>
  );
}

// ─── Media ──────────────────────────────────────────────────────────────────

type FetchMediaUrl = (id: string) => Promise<string | null>;

// Messages whose file WhatsApp has already deleted (it keeps customers' files about 7 days).
const expiredMedia = new Set<string>();

function unavailableLabel(messageId: string): string {
  return expiredMedia.has(messageId) ? 'expired on WhatsApp' : "couldn't load — reopen the chat to retry";
}

function useMediaUrl(messageId: string, fetchUrl: FetchMediaUrl) {
  const [state, setState] = useState<{ url: string | null; loading: boolean }>({ url: null, loading: true });
  useEffect(() => {
    let cancelled = false;
    setState({ url: null, loading: true });
    fetchUrl(messageId)
      .then((url) => { if (!cancelled) setState({ url, loading: false }); })
      .catch(() => { if (!cancelled) setState({ url: null, loading: false }); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messageId]);
  return state;
}

function MediaNote({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      background: 'rgba(0,0,0,0.06)', borderRadius: 10,
      padding: '7px 10px', fontSize: 12.5, color: '#4b5563',
    }}>
      {children}
    </div>
  );
}

function VoicePlayer({ messageId, fetchUrl }: { messageId: string; fetchUrl: FetchMediaUrl }) {
  const { url, loading } = useMediaUrl(messageId, fetchUrl);
  if (loading) return <MediaNote>🎤 Loading voice message…</MediaNote>;
  if (!url) return <MediaNote>🎤 Voice message ({unavailableLabel(messageId)})</MediaNote>;
  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <audio controls preload="metadata" src={url} style={{ width: 250, maxWidth: '100%', height: 40, display: 'block' }} />
  );
}

function VideoPlayer({ messageId, fetchUrl }: { messageId: string; fetchUrl: FetchMediaUrl }) {
  const { url, loading } = useMediaUrl(messageId, fetchUrl);
  if (loading) return <MediaNote>🎥 Loading video…</MediaNote>;
  if (!url) return <MediaNote>🎥 Video ({unavailableLabel(messageId)})</MediaNote>;
  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <video controls playsInline preload="metadata" src={url}
      style={{ display: 'block', width: 260, maxWidth: '100%', maxHeight: 320, borderRadius: 10, background: '#000' }} />
  );
}

function InlineImage({ messageId, fileName, fetchUrl }: {
  messageId: string;
  fileName: string | null;
  fetchUrl: FetchMediaUrl;
}) {
  const { url, loading } = useMediaUrl(messageId, fetchUrl);
  const [errored, setErrored] = useState(false);

  if (loading) {
    return (
      <div style={{
        width: 220, maxWidth: '100%', height: 150, borderRadius: 10,
        background: 'rgba(0,0,0,0.06)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12, color: '#9ca3af',
      }}>
        Loading photo…
      </div>
    );
  }

  if (!url || errored) return <MediaNote>📷 {fileName || 'Photo'} ({unavailableLabel(messageId)})</MediaNote>;

  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title={fileName || 'View full size'}
      style={{ display: 'block', textDecoration: 'none' }}>
      <img
        src={url}
        alt={fileName || 'Photo'}
        onError={() => setErrored(true)}
        style={{
          display: 'block', maxWidth: 'min(260px, 100%)', maxHeight: 260,
          width: 'auto', height: 'auto', borderRadius: 10, cursor: 'pointer', objectFit: 'cover',
        }}
      />
    </a>
  );
}

function DocumentChip({ messageId, fileName, fetchUrl }: {
  messageId: string;
  fileName: string | null;
  fetchUrl: FetchMediaUrl;
}) {
  const [state, setState] = useState<'idle' | 'loading' | 'missing'>('idle');

  const open = async () => {
    // Open the tab during the tap itself (phones block pop-ups opened later), then point it
    // at the file once we have the link.
    const win = window.open('', '_blank');
    setState('loading');
    const url = await fetchUrl(messageId);
    if (url) {
      if (win) win.location.href = url;
      else window.location.href = url;
      setState('idle');
    } else {
      win?.close();
      setState('missing');
    }
  };

  return (
    <div>
      <button
        onClick={open}
        style={{
          display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left',
          background: 'rgba(0,0,0,0.06)', borderRadius: 8, border: 'none', cursor: 'pointer',
          padding: '8px 10px',
        }}
        aria-label={`Open ${fileName || 'document'}`}
      >
        <FileText size={20} color={WA_MID} style={{ flexShrink: 0 }} />
        <span style={{
          fontSize: 13, flex: 1, color: '#374151', fontWeight: 500, minWidth: 0,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>{fileName || 'Document'}</span>
        {state === 'loading' ? <Clock size={15} color={WA_MID} /> : <Download size={15} color={WA_MID} />}
      </button>
      {state === 'missing' && (
        <div style={{ fontSize: 11.5, color: '#b91c1c', marginTop: 4 }}>
          {expiredMedia.has(messageId)
            ? 'Expired on WhatsApp — ask them to send it again.'
            : 'Could not open it — try again in a minute.'}
        </div>
      )}
    </div>
  );
}

function MessageTicks({ status }: { status: string }) {
  if (status === 'sending') return <Clock size={12} color="#8696a0" aria-label="Sending" />;
  if (status === 'failed') return <AlertCircle size={13} color="#dc2626" aria-label="Not delivered" />;
  if (status === 'read') return <CheckCheck size={15} color={WA_TICK_BLUE} aria-label="Read" />;
  if (status === 'delivered') return <CheckCheck size={15} color="#8696a0" aria-label="Delivered" />;
  return <Check size={15} color="#8696a0" aria-label="Sent" />;
}

function DayDivider({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', margin: '10px 0 6px', position: 'sticky', top: 4, zIndex: 1 }}>
      <span style={{
        background: '#e1f2fb', color: '#54656f', fontSize: 11.5, fontWeight: 600,
        padding: '4px 12px', borderRadius: 8, boxShadow: '0 1px 1px rgba(0,0,0,0.08)',
      }}>{label}</span>
    </div>
  );
}

function MessageContent({ m, fetchUrl: serverUrl }: { m: Message; fetchUrl: FetchMediaUrl }) {
  // Files sent from this device show from memory: no download, no flicker after upload.
  const fetchUrl: FetchMediaUrl = m.localUrl ? async () => m.localUrl ?? null : serverUrl;
  const type = m.message_type;
  const isImage = type === 'image' || type === 'sticker';
  const isAudio = type === 'audio';
  const isVideo = type === 'video';
  const isDocument = type === 'document';
  const isMedia = isImage || isAudio || isVideo || isDocument;
  const extra = inboundExtra(m);
  const body = bubbleBody(m);
  const fallback = !isMedia && !body && !extra ? cleanPreview(`[${type || 'message'}]`) : null;
  const buttons = (m.buttons ?? []).filter((b) => b && (b.title || b.id));

  return (
    <>
      {isAudio && <VoicePlayer messageId={m.id} fetchUrl={fetchUrl} />}
      {isImage && <InlineImage messageId={m.id} fileName={m.file_name} fetchUrl={fetchUrl} />}
      {isVideo && <VideoPlayer messageId={m.id} fetchUrl={fetchUrl} />}
      {isDocument && <DocumentChip messageId={m.id} fileName={m.file_name} fetchUrl={fetchUrl} />}
      {extra && (
        extra.href ? (
          <a href={extra.href} target="_blank" rel="noopener noreferrer"
            style={{ fontSize: 14, color: '#027eb5', textDecoration: 'underline' }}>{extra.text}</a>
        ) : (
          <div style={{ fontSize: 14, color: '#1f2937', fontWeight: 500 }}>{extra.text}</div>
        )
      )}
      {fallback && (
        <div style={{ fontSize: 13, color: '#6b7280', fontStyle: 'italic', padding: '2px 0' }}>{fallback}</div>
      )}
      {body && (
        <div style={{
          fontSize: 14.5, color: '#111b21', lineHeight: 1.45, marginTop: isMedia || extra ? 4 : 0,
          whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        }}>{renderRichText(body)}</div>
      )}
      {buttons.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
          {buttons.map((b, i) => (
            <span key={`${b.id ?? ''}-${i}`} style={{
              fontSize: 12.5, fontWeight: 600, color: WA_MID, background: 'rgba(255,255,255,0.8)',
              border: '1px solid rgba(18,140,126,0.25)', borderRadius: 14, padding: '3px 10px',
            }}>{b.title || b.id}</span>
          ))}
        </div>
      )}
    </>
  );
}

// ─── Main component ──────────────────────────────────────────────────────────

export function WhatsAppInbox({ onNavigateToCandidate }: { onNavigateToCandidate?: (id: string) => void } = {}) {
  const { session } = useAuth();
  const myUserId = session?.user?.id ?? null;

  // ── State ─────────────────────────────────────────────────────────────────
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [totalConversations, setTotalConversations] = useState(0);
  const [filter, setFilter] = useState<ChatFilter>(savedFilter);
  const filterRef = useRef(filter);
  filterRef.current = filter;
  const [filterCounts, setFilterCounts] = useState<FilterCounts | null>(null);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState('');
  // Templates and WhatsApp's 24-hour window for the open chat
  const [showTemplates, setShowTemplates] = useState(false);
  const [chatWindow, setChatWindow] = useState<MessagingWindow | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const templatesRef = useRef<{ at: number; list: InboxTemplate[] } | null>(null);
  const windowRequestRef = useRef(0);

  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modeError, setModeError] = useState<string | null>(null);
  const [typeError, setTypeError] = useState<string | null>(null);
  const [typeSaving, setTypeSaving] = useState(false);
  const [modeLoading, setModeLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  // Attachments, voice notes, emoji
  const [pendingFiles, setPendingFiles] = useState<File[] | null>(null);
  const [attachCaption, setAttachCaption] = useState('');
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [sharedItems, setSharedItems] = useState<{ files: File[]; text: string } | null>(null);
  const recorder = useVoiceRecorder();
  const canRecord = useMemo(() => voiceRecordingSupported(), []);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const documentInputRef = useRef<HTMLInputElement | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Conversation[] | null>(null);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searching, setSearching] = useState(false);

  // Book Appointment
  const [showBookModal, setShowBookModal] = useState(false);
  const [apptForm, setApptForm] = useState<AppointmentForm>({
    type: 'Interview', date: '', time: '10:00', durationMins: 60, location: '', notes: '',
  });
  const [apptSending, setApptSending] = useState(false);
  const [apptError, setApptError] = useState<string | null>(null);
  const [apptSent, setApptSent] = useState(false);

  // ── Refs ──────────────────────────────────────────────────────────────────
  const mediaUrlCacheRef = useRef<Record<string, string>>({});
  const messagesBoxRef = useRef<HTMLDivElement | null>(null);
  const messagesContentRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingScrollRef = useRef<PendingScroll | null>(null);
  const nearBottomRef = useRef(true);
  const selectedIdRef = useRef<string | null>(null);
  const messagesRequestRef = useRef(0);
  const searchRequestRef = useRef(0);
  const serverOffsetRef = useRef(0);
  const refreshTimersRef = useRef<Record<string, number>>({});
  const waitingTimerRef = useRef<number | null>(null);
  const listRequestRef = useRef(0);
  const fetchingConversationRef = useRef<string | null>(null);

  const coarsePointer = useMemo(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches),
    [],
  );

  // ── Derived ───────────────────────────────────────────────────────────────

  const authHeader = useMemo(() => {
    const token = session?.access_token;
    if (!token) return null;
    return { Authorization: `Bearer ${token}` };
  }, [session?.access_token]);
  const authHeaderRef = useRef(authHeader);
  authHeaderRef.current = authHeader;
  selectedIdRef.current = selectedConversationId;

  const selectedConversation = useMemo(() => {
    if (!selectedConversationId) return null;
    return conversations.find((c) => c.id === selectedConversationId)
      ?? searchResults?.find((c) => c.id === selectedConversationId)
      ?? null;
  }, [conversations, searchResults, selectedConversationId]);

  const isTakenOverByOther = useMemo(() => {
    if (!selectedConversation) return false;
    if (selectedConversation.reply_mode !== 'human') return false;
    if (!selectedConversation.taken_over_by) return false;
    return !!myUserId && selectedConversation.taken_over_by !== myUserId;
  }, [selectedConversation, myUserId]);

  const takeoverLabel = useMemo(() => {
    if (!selectedConversation) return null;
    if (selectedConversation.reply_mode !== 'human') return null;
    if (!selectedConversation.taken_over_by) return null;
    if (myUserId && selectedConversation.taken_over_by === myUserId) return 'You';
    return selectedConversation.taken_over_by_name || 'Another admin';
  }, [selectedConversation, myUserId]);

  // Only templates can go out: the person hasn't written in the last 24 hours.
  const windowClosed = Boolean(chatWindow && (!chatWindow.open
    || (chatWindow.expiresAt != null && Date.parse(chatWindow.expiresAt) <= clockNow)));

  // The list holds only the chats loaded so far; the server count covers every chat.
  const loadedUnreadChats = useMemo(() => conversations.filter((c) => c.unread_count > 0).length, [conversations]);
  const unreadChats = filterCounts?.unread ?? loadedUnreadChats;
  const favoritesAvailable = filterCounts?.favoritesAvailable !== false;
  const typesAvailable = filterCounts?.typesAvailable === true;

  const isSearching = searchQuery.trim().length >= 2;
  const visibleConversations = isSearching ? (searchResults ?? []) : conversations;
  const canLoadMore = isSearching
    ? (searchResults?.length ?? 0) < searchTotal
    : serverOffsetRef.current < totalConversations;

  const selectedTitle = selectedConversation ? conversationTitle(selectedConversation) : '';
  const selectedIsInternalId = isInternalWhatsAppId(selectedConversation?.phone_number);
  const selectedHasName = selectedConversation ? hasContactName(selectedConversation) : false;
  const selectedSubtitle = selectedConversation
    ? [
        selectedIsInternalId
          ? 'WhatsApp didn’t share this number'
          : selectedHasName
            ? formatPhone(selectedConversation.phone_number)
            : null,
        takeoverLabel ? `Handled by ${takeoverLabel}` : null,
        isTakenOverByOther ? '🔒 Locked' : null,
      ].filter(Boolean).join(' · ')
    : '';

  const messageItems = useMemo(() => {
    const out: Array<{ type: 'day'; key: string; label: string } | { type: 'msg'; key: string; m: Message }> = [];
    let lastLabel = '';
    for (const m of messages) {
      const label = dayLabel(m.created_at);
      if (label && label !== lastLabel) {
        out.push({ type: 'day', key: `day-${m.created_at}`, label });
        lastLabel = label;
      }
      out.push({ type: 'msg', key: m.id, m });
    }
    return out;
  }, [messages]);

  // ── API ───────────────────────────────────────────────────────────────────

  async function api(path: string, init?: RequestInit) {
    const header = authHeaderRef.current;
    if (!header) throw new Error('Not signed in');
    return fetchJson(`${API_BASE_URL}/whatsapp-inbox${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...header, ...(init?.headers || {}) },
    });
  }

  async function loadConversations(opts?: { append?: boolean }) {
    if (!authHeaderRef.current) return;
    const append = opts?.append ?? false;
    const offset = append ? serverOffsetRef.current : 0;
    const activeFilter = filterRef.current;
    const seq = ++listRequestRef.current;
    if (append) setLoadingMore(true);
    else setLoadingConversations(true);
    setLoadError(null);
    try {
      const data = await api(`/conversations?limit=50&offset=${offset}&filter=${activeFilter}`);
      if (seq !== listRequestRef.current) return; // the filter changed while this was loading
      const list = (data?.conversations ?? []) as Conversation[];
      serverOffsetRef.current = offset + list.length;
      setTotalConversations((data?.total ?? 0) as number);
      setConversations((prev) => (append ? appendConversations(prev, list) : list));
      if (!append) refreshCounts(0);
    } catch (err) {
      if (seq === listRequestRef.current) setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      if (seq === listRequestRef.current) {
        if (append) setLoadingMore(false);
        else setLoadingConversations(false);
      }
    }
  }

  async function loadMoreSearchResults() {
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setLoadingMore(true);
    try {
      const offset = searchResults?.length ?? 0;
      const data = await api(`/conversations?limit=50&offset=${offset}&search=${encodeURIComponent(q)}`);
      setSearchResults((prev) => appendConversations(prev ?? [], (data?.conversations ?? []) as Conversation[]));
      setSearchTotal((data?.total ?? 0) as number);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingMore(false);
    }
  }

  async function fetchMediaUrl(messageId: string): Promise<string | null> {
    if (!authHeaderRef.current || messageId.startsWith('temp-')) return null;
    const cached = mediaUrlCacheRef.current[messageId];
    if (cached) return cached;
    try {
      const data = await api(`/messages/${messageId}/media-url`);
      const url = data?.url ?? null;
      if (url) mediaUrlCacheRef.current[messageId] = url;
      if (!url && data?.expired) expiredMedia.add(messageId);
      return url;
    } catch {
      return null;
    }
  }

  async function loadMessages(conversationId: string, opts?: { quiet?: boolean }) {
    if (!authHeaderRef.current) return;
    const quiet = opts?.quiet ?? false;
    const seq = ++messagesRequestRef.current;
    if (!quiet) {
      setLoadingMessages(true);
      setMessages([]);
      setHasOlder(false);
    }
    setLoadError(null);
    try {
      const data = await api(`/conversations/${conversationId}/messages?limit=100`);
      if (seq !== messagesRequestRef.current || selectedIdRef.current !== conversationId) return;
      const list = ((data?.messages ?? []) as any[]).map(toViewMessage);
      if (quiet) {
        if (nearBottomRef.current) pendingScrollRef.current = { kind: 'bottom', smooth: true };
        setMessages((prev) => mergeMessages(prev, list));
      } else {
        pendingScrollRef.current = { kind: 'bottom', smooth: false };
        nearBottomRef.current = true;
        setMessages(list);
        setHasOlder(Boolean(data?.hasMore));
      }
    } catch (err) {
      if (seq !== messagesRequestRef.current) return;
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      if (seq === messagesRequestRef.current) setLoadingMessages(false);
    }
  }

  async function loadOlderMessages() {
    const conversationId = selectedIdRef.current;
    const oldest = messages.find((m) => !m.id.startsWith('temp-'));
    if (!conversationId || !oldest || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const data = await api(
        `/conversations/${conversationId}/messages?limit=100&before=${encodeURIComponent(oldest.created_at)}`,
      );
      if (selectedIdRef.current !== conversationId) return;
      const older = ((data?.messages ?? []) as any[]).map(toViewMessage);
      const box = messagesBoxRef.current;
      pendingScrollRef.current = box ? { kind: 'keep', fromHeight: box.scrollHeight, fromTop: box.scrollTop } : null;
      setMessages((prev) => mergeMessages(older, prev));
      setHasOlder(Boolean(data?.hasMore));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingOlder(false);
    }
  }

  function patchConversation(id: string, patch: Partial<Conversation>) {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setSearchResults((prev) => (prev ? prev.map((c) => (c.id === id ? { ...c, ...patch } : c)) : prev));
  }

  /** Re-count the filter chips across all chats (debounced; events come in bursts). */
  function refreshCounts(delayMs = 800) {
    if (waitingTimerRef.current) window.clearTimeout(waitingTimerRef.current);
    waitingTimerRef.current = window.setTimeout(async () => {
      waitingTimerRef.current = null;
      try {
        const data = await api('/filter-counts');
        if (typeof data?.unread === 'number') {
          setFilterCounts({
            unread: data.unread,
            favorites: Number(data.favorites) || 0,
            mine: Number(data.mine) || 0,
            favoritesAvailable: data.favoritesAvailable !== false,
            employers: Number(data.employers) || 0,
            agencies: Number(data.agencies) || 0,
            typesAvailable: data.typesAvailable === true,
          });
        }
      } catch { /* keep showing the loaded-list count */ }
    }, delayMs);
  }

  /** Whether a chat belongs in the list for the chosen filter (for chats that arrive live). */
  function matchesFilter(conv: Conversation): boolean {
    switch (filterRef.current) {
      case 'unread': return conv.unread_count > 0;
      case 'favorites': return Boolean(conv.is_favorite);
      case 'mine': return Boolean(myUserId) && conv.taken_over_by === myUserId;
      case 'employers': return conv.contact_type === 'employer';
      case 'agencies': return conv.contact_type === 'agency' || conv.contact_type === 'partner';
      default: return true;
    }
  }

  function chooseFilter(next: ChatFilter) {
    if (next === filterRef.current) return;
    try { window.localStorage.setItem(FILTER_STORAGE_KEY, next); } catch { /* private mode */ }
    serverOffsetRef.current = 0;
    setConversations([]);
    setTotalConversations(0);
    setFilter(next);
  }

  async function toggleFavorite(conversationId: string, favorite: boolean) {
    patchConversation(conversationId, { is_favorite: favorite });
    setFilterCounts((prev) => (prev ? { ...prev, favorites: Math.max(0, prev.favorites + (favorite ? 1 : -1)) } : prev));
    try {
      await api(`/conversations/${conversationId}/favorite`, { method: favorite ? 'POST' : 'DELETE' });
    } catch (err) {
      patchConversation(conversationId, { is_favorite: !favorite });
      setLoadError(`Couldn't update favorites: ${err instanceof Error ? err.message : String(err)}`);
    }
    refreshCounts();
  }

  /** Staff say who the chat is with; this also confirms an automatic guess. */
  async function setContactType(conversationId: string, type: ContactType | null) {
    setTypeError(null);
    setTypeSaving(true);
    try {
      const conv = (await api(`/conversations/${conversationId}/type`, {
        method: 'PATCH',
        body: JSON.stringify({ type }),
      })) as Conversation;
      patchConversation(conversationId, {
        contact_type: conv?.contact_type ?? type,
        contact_type_check: false,
        contact_type_source: conv?.contact_type_source ?? (type ? 'staff' : 'none'),
      });
      // The chat stays on screen even if it no longer fits the Employers/Agencies filter;
      // the list catches up on the next reload.
    } catch (err) {
      setTypeError(`Couldn't save: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setTypeSaving(false);
    }
    refreshCounts();
  }

  async function markRead(conversationId: string) {
    patchConversation(conversationId, { unread_count: 0 });
    try {
      await api(`/conversations/${conversationId}/mark-read`, { method: 'POST' });
    } catch { /* fail-open */ }
    refreshCounts();
  }

  /** Re-fetch one chat (after a new message or change) instead of reloading the whole list. */
  function scheduleConversationRefresh(conversationId: string) {
    const timers = refreshTimersRef.current;
    if (timers[conversationId]) window.clearTimeout(timers[conversationId]);
    timers[conversationId] = window.setTimeout(async () => {
      delete timers[conversationId];
      try {
        const conv = (await api(`/conversations/${conversationId}`)) as Conversation;
        // Only add a chat to a filtered list if it belongs there (e.g. new unread on "Unread").
        setConversations((prev) => (
          prev.some((c) => c.id === conv.id) || matchesFilter(conv) ? upsertConversation(prev, conv) : prev
        ));
        setSearchResults((prev) => (prev ? prev.map((c) => (c.id === conv.id ? conv : c)) : prev));
        // Staff are looking at this chat right now: new messages are read as they arrive.
        if (conv.id === selectedIdRef.current && conv.unread_count > 0 && document.visibilityState === 'visible') {
          markRead(conv.id);
        } else {
          refreshCounts();
        }
      } catch { /* the next event or refresh will catch up */ }
    }, 400);
  }

  function appendIncoming(msg: Message) {
    if (nearBottomRef.current || msg.direction !== 'inbound') {
      pendingScrollRef.current = { kind: 'bottom', smooth: true };
    }
    setMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) {
        return prev.map((m) => (m.id === msg.id ? { ...m, ...msg } : m));
      }
      let next = prev;
      let incoming = msg;
      // Our own message coming back from the server: replace the "sending" placeholder.
      if (msg.direction === 'outbound' && msg.sent_by_user_id && msg.sent_by_user_id === myUserId) {
        const temp = prev.find((m) => m.id.startsWith('temp-') && m.body === msg.body && m.message_type === msg.message_type);
        if (temp) {
          next = prev.filter((m) => m.id !== temp.id);
          if (temp.localUrl) incoming = { ...msg, localUrl: temp.localUrl };
        }
      }
      return [...next, incoming].sort(byTime);
    });
  }

  // ── Files, voice notes, emoji ─────────────────────────────────────────────

  /** Uploads one file and sends it on WhatsApp, with a "sending" bubble and progress. */
  async function sendMedia(conversationId: string, file: File, opts?: { caption?: string; voice?: boolean }): Promise<boolean> {
    const header = authHeaderRef.current;
    if (!header) return false;
    const caption = (opts?.caption ?? '').trim();
    const plan = planForFile(file);
    const kind = opts?.voice ? 'audio' : plan.kind;
    const toSend = !opts?.voice && plan.kind === 'image' ? await prepareImage(file) : file;
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const localUrl = URL.createObjectURL(toSend);
    const now = new Date().toISOString();
    const body = caption || `[${kind}]`;
    pendingScrollRef.current = { kind: 'bottom', smooth: true };
    setMessages((prev) => [...prev, {
      id: tempId, conversation_id: conversationId, direction: 'outbound', body, message_type: kind,
      status: 'sending', created_at: now, media_id: null, mime_type: toSend.type || null,
      file_name: toSend.name || null, sent_by_user_id: myUserId, localUrl, progress: 0,
    }]);

    const form = new FormData();
    form.append('file', toSend, toSend.name || 'file');
    if (caption) form.append('caption', caption);
    if (opts?.voice) form.append('kind', 'voice');
    try {
      const res = await uploadWithProgress({
        url: `${API_BASE_URL}/whatsapp-inbox/conversations/${conversationId}/send-media`,
        form,
        headers: header,
        onProgress: (fraction) => setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, progress: fraction } : m))),
      });
      const stored = res?.message ? { ...toViewMessage(res.message), localUrl } : null;
      setMessages((prev) => {
        const without = prev.filter((m) => m.id !== tempId);
        if (!stored) return prev.map((m) => (m.id === tempId ? { ...m, status: 'sent', progress: null } : m));
        return without.some((m) => m.id === stored.id)
          ? without.map((m) => (m.id === stored.id ? { ...m, localUrl } : m))
          : [...without, stored].sort(byTime);
      });
      patchConversation(conversationId, {
        last_message_preview: stored?.body ?? body, last_message_at: stored?.created_at ?? now, unread_count: 0,
      });
      setConversations((prev) => sortConversations(prev));
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const windowClosed = msg.includes('24h_window_expired');
      setMessages((prev) => prev.map((m) => (m.id === tempId
        ? { ...m, status: 'failed', progress: null, errorText: windowClosed ? '24-hour window closed' : apiErrorText(err) }
        : m)));
      if (windowClosed) { setSendError(null); markWindowClosed(); }
      else setSendError(apiErrorText(err));
      return !windowClosed;
    }
  }

  function openFilePicker(source: AttachSource) {
    setShowAttachMenu(false);
    if (source === 'template') { setShowTemplates(true); return; }
    const input = source === 'camera' ? cameraInputRef.current
      : source === 'gallery' ? galleryInputRef.current
      : documentInputRef.current;
    input?.click();
  }

  function chooseFiles(list: FileList | File[] | null | undefined) {
    const files = Array.from(list ?? []).filter((f) => f && f.size > 0);
    if (!files.length) return;
    setSendError(null);
    setShowEmoji(false);
    setAttachCaption('');
    setPendingFiles((prev) => [...(prev ?? []), ...files].slice(0, 10));
  }

  async function sendPendingFiles() {
    const conversationId = selectedIdRef.current;
    const files = (pendingFiles ?? []).filter((f) => !planForFile(f).error);
    const caption = attachCaption;
    setPendingFiles(null);
    setAttachCaption('');
    if (!conversationId) return;
    for (let i = 0; i < files.length; i++) {
      const ok = await sendMedia(conversationId, files[i], { caption: i === 0 ? caption : '' });
      if (!ok) break; // 24-hour window closed: the rest would fail the same way
    }
  }

  async function startRecording() {
    setSendError(null);
    setShowEmoji(false);
    setShowAttachMenu(false);
    try {
      await recorder.start();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : String(err));
    }
  }

  async function finishRecording() {
    const conversationId = selectedIdRef.current;
    if (recorder.seconds < 1) { recorder.cancel(); return; } // a tap, not a message
    const file = await recorder.stop();
    if (file && conversationId) await sendMedia(conversationId, file, { voice: true });
  }

  function insertEmoji(emoji: string) {
    const el = composerRef.current;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + emoji + draft.slice(end);
    setDraft(next);
    requestAnimationFrame(() => {
      if (!el) return;
      const caret = start + emoji.length;
      if (!coarsePointer) el.focus(); // on phones, focusing would pop the keyboard over the picker
      el.setSelectionRange(caret, caret);
      growComposer(el);
    });
  }

  async function takeOver(conversationId: string) {
    if (!authHeaderRef.current) return;
    setModeError(null);
    setModeLoading(true);
    try {
      const updated = (await api(`/conversations/${conversationId}/takeover`, { method: 'POST' })) as Partial<Conversation>;
      patchConversation(conversationId, updated);
      scheduleConversationRefresh(conversationId);
    } catch (err) {
      setModeError(err instanceof Error ? err.message : String(err));
    } finally {
      setModeLoading(false);
    }
  }

  async function returnToAI(conversationId: string) {
    if (!authHeaderRef.current) return;
    setModeError(null);
    setModeLoading(true);
    try {
      const updated = (await api(`/conversations/${conversationId}/return-to-ai`, { method: 'POST' })) as Partial<Conversation>;
      patchConversation(conversationId, updated);
      scheduleConversationRefresh(conversationId);
    } catch (err) {
      setModeError(err instanceof Error ? err.message : String(err));
    } finally {
      setModeLoading(false);
    }
  }

  function resetComposerHeight() {
    const el = composerRef.current;
    if (el) el.style.height = 'auto';
  }

  function growComposer(el: HTMLTextAreaElement) {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }

  async function sendText(conversationId: string) {
    if (!authHeaderRef.current) return;
    const text = draft.trim();
    if (!text) return;
    setSendError(null);
    setDraft('');
    resetComposerHeight();
    // Optimistic update — show the message immediately
    const tempId = `temp-${Date.now()}`;
    const optimistic: Message = {
      id: tempId,
      conversation_id: conversationId,
      direction: 'outbound',
      body: text,
      message_type: 'text',
      status: 'sending',
      created_at: new Date().toISOString(),
      media_id: null,
      mime_type: null,
      file_name: null,
      sent_by_user_id: myUserId,
    };
    pendingScrollRef.current = { kind: 'bottom', smooth: true };
    setMessages((prev) => [...prev, optimistic]);
    try {
      const res = await api(`/conversations/${conversationId}/send-text`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      const stored = res?.message ? toViewMessage(res.message) : null;
      setMessages((prev) => {
        const without = prev.filter((m) => m.id !== tempId);
        if (!stored) return prev.map((m) => (m.id === tempId ? { ...m, status: 'sent' } : m));
        return without.some((m) => m.id === stored.id) ? without : [...without, stored].sort(byTime);
      });
      patchConversation(conversationId, {
        last_message_preview: text, last_message_at: stored?.created_at ?? new Date().toISOString(), unread_count: 0,
      });
      setConversations((prev) => sortConversations(prev));
    } catch (err) {
      // Roll back optimistic message on failure
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('24h_window_expired')) { setSendError(null); markWindowClosed(); }
      else setSendError(apiErrorText(err));
      setDraft(text);
    }
  }

  /** Whether the open chat can get free-form messages (WhatsApp's 24-hour window). */
  async function loadWindow(conversationId: string) {
    const seq = ++windowRequestRef.current;
    try {
      const data = (await api(`/conversations/${conversationId}/window`)) as MessagingWindow;
      if (seq !== windowRequestRef.current || selectedIdRef.current !== conversationId) return;
      setChatWindow({ open: Boolean(data?.open), lastInboundAt: data?.lastInboundAt ?? null, expiresAt: data?.expiresAt ?? null });
      setClockNow(Date.now());
    } catch {
      // Unknown: keep the normal composer; the server still refuses if the window is closed.
      if (seq === windowRequestRef.current) setChatWindow(null);
    }
  }

  /** A send was refused because the window is closed: show the banner instead of an error. */
  function markWindowClosed() {
    setChatWindow((prev) => ({ open: false, lastInboundAt: prev?.lastInboundAt ?? null, expiresAt: prev?.expiresAt ?? null }));
    const id = selectedIdRef.current;
    if (id) loadWindow(id);
  }

  async function loadTemplates(refresh = false): Promise<InboxTemplate[]> {
    const cached = templatesRef.current;
    if (!refresh && cached && Date.now() - cached.at < 5 * 60_000) return cached.list;
    try {
      const data = await api(`/templates${refresh ? '?refresh=1' : ''}`);
      const list = (data?.templates ?? []) as InboxTemplate[];
      templatesRef.current = { at: Date.now(), list };
      return list;
    } catch (err) {
      throw new Error(apiErrorText(err));
    }
  }

  async function sendTemplate(conversationId: string, template: InboxTemplate, values: Record<string, string>) {
    let res: any;
    try {
      res = await api(`/conversations/${conversationId}/send-template`, {
        method: 'POST',
        body: JSON.stringify({ templateName: template.name, language: template.language, values }),
      });
    } catch (err) {
      throw new Error(apiErrorText(err));
    }
    setShowTemplates(false);
    setSendError(null);
    const stored = res?.message ? toViewMessage(res.message) : null;
    if (!stored) { loadMessages(conversationId, { quiet: true }); return; }
    if (selectedIdRef.current === conversationId) {
      pendingScrollRef.current = { kind: 'bottom', smooth: true };
      setMessages((prev) => (prev.some((m) => m.id === stored.id) ? prev : [...prev, stored].sort(byTime)));
    }
    // Chat-list preview: the message text without the template heading.
    const preview = String(stored.body ?? '').replace(/^\*[^*\n]+\*\n+/, '');
    patchConversation(conversationId, { last_message_preview: preview, last_message_at: stored.created_at, unread_count: 0 });
    setConversations((prev) => sortConversations(prev));
  }

  async function sendAppointmentMessage(conversationId: string) {
    if (!authHeaderRef.current) return;
    const { type, date, time, durationMins, location, notes } = apptForm;
    if (!date || !time) { setApptError('Date and time are required.'); return; }

    const candidate = selectedConversation?.candidate_name
      || selectedConversation?.display_name
      || 'Candidate';

    const formattedDate = new Date(`${date}T${time}`).toLocaleDateString('en-GB', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });

    const msg =
      `📅 *Appointment Confirmation*\n\n` +
      `Dear ${candidate},\n\n` +
      `Your appointment has been scheduled:\n\n` +
      `📌 *Type:* ${type}\n` +
      `📅 *Date:* ${formattedDate}\n` +
      `🕐 *Time:* ${time}\n` +
      `⏱ *Duration:* ${durationMins} mins` +
      (location ? `\n📍 *Location:* ${location}` : '') +
      (notes ? `\n\n📝 ${notes}` : '') +
      `\n\nPlease reply *CONFIRM* to confirm.\n_— Falisha Manpower Enterprises_`;

    setApptSending(true);
    setApptError(null);
    try {
      await api(`/conversations/${conversationId}/send-text`, {
        method: 'POST',
        body: JSON.stringify({ text: msg }),
      });
      setApptSent(true);
      loadMessages(conversationId, { quiet: true });
      setTimeout(() => {
        setShowBookModal(false);
        setApptSent(false);
        setApptForm({ type: 'Interview', date: '', time: '10:00', durationMins: 60, location: '', notes: '' });
      }, 1500);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setApptError(errMsg.includes('24h') ? '24-hour window expired — send a template message instead.' : errMsg);
    } finally {
      setApptSending(false);
    }
  }

  // ── Opening / closing a chat (phone back button returns to the list) ───────

  function openChat(conversationId: string) {
    setSendError(null);
    setModeError(null);
    setSelectedConversationId(conversationId);
    const state = window.history.state;
    if (isNarrowScreen() && !(state && state.waChat)) {
      window.history.pushState({ ...(state || {}), waChat: true }, '');
    }
  }

  function closeChat() {
    const state = window.history.state;
    if (state && state.waChat) window.history.back();
    else setSelectedConversationId(null);
  }

  // Effects and listeners call the latest versions of these functions.
  const latest = useRef({ loadConversations, loadMessages, appendIncoming, scheduleConversationRefresh, markRead, openChat, loadWindow });
  latest.current = { loadConversations, loadMessages, appendIncoming, scheduleConversationRefresh, markRead, openChat, loadWindow };

  // ── Effects ────────────────────────────────────────────────────────────────

  // Files shared into the installed app (Android: Share → Falisha Manpower Enterprises). public/sw.js keeps
  // them in a cache and opens /staff/whatsapp?share=1; staff then pick the chat.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('share') !== '1') return;
    params.delete('share');
    const query = params.toString();
    window.history.replaceState(window.history.state, '', window.location.pathname + (query ? `?${query}` : ''));
    (async () => {
      try {
        if (!('caches' in window)) return;
        const cache = await caches.open('falisha-share');
        const meta = await cache.match('/share-target/meta');
        if (!meta) return;
        const info = (await meta.json()) as { text?: string; count?: number };
        const files: File[] = [];
        for (let i = 0; i < (info.count ?? 0); i++) {
          const res = await cache.match(`/share-target/file/${i}`);
          if (!res) continue;
          const blob = await res.blob();
          const name = decodeURIComponent(res.headers.get('X-File-Name') || `file-${i + 1}`);
          files.push(new File([blob], name, { type: blob.type || res.headers.get('Content-Type') || '' }));
        }
        await caches.delete('falisha-share');
        if (files.length || info.text) setSharedItems({ files, text: info.text ?? '' });
      } catch { /* nothing usable was shared */ }
    })();
  }, []);

  // Shared files wait until staff pick a chat, then open ready to send.
  useEffect(() => {
    if (!sharedItems || !selectedConversationId) return;
    if (sharedItems.files.length) {
      setPendingFiles(sharedItems.files);
      setAttachCaption(sharedItems.text);
    } else if (sharedItems.text) {
      setDraft((d) => (d ? `${d}\n${sharedItems.text}` : sharedItems.text));
    }
    setSharedItems(null);
  }, [sharedItems, selectedConversationId]);

  // Switching chats stops a recording and closes the menus.
  useEffect(() => {
    recorder.cancel();
    setShowAttachMenu(false);
    setShowEmoji(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConversationId]);

  // Opened from a phone alert (/staff/whatsapp?c=<conversationId>): go straight to that chat.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const target = params.get('c');
    if (!target) return;
    params.delete('c');
    const rest = params.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
    latest.current.openChat(target);
  }, []);

  // Phone back button / gesture closes the open chat instead of leaving the inbox.
  useEffect(() => {
    const onPop = () => {
      const state = window.history.state;
      if (!(state && state.waChat)) setSelectedConversationId(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // A tapped alert while the app is already open switches chats without reloading.
  useEffect(() => {
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    if (!sw) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (data?.type === 'open-chat' && typeof data.conversationId === 'string') {
        latest.current.openChat(data.conversationId);
      }
    };
    sw.addEventListener('message', onMessage);
    return () => sw.removeEventListener('message', onMessage);
  }, []);

  // On phones an open chat fills the screen (the portal header hides; see index.css).
  useEffect(() => {
    document.body.classList.toggle('wa-chat-open', Boolean(selectedConversationId));
  }, [selectedConversationId]);
  useEffect(() => () => document.body.classList.remove('wa-chat-open'), []);

  useEffect(() => {
    latest.current.loadConversations();
  }, [authHeader, filter]);

  useEffect(() => {
    setChatWindow(null);
    setShowTemplates(false);
    if (selectedConversationId) {
      latest.current.loadMessages(selectedConversationId);
      latest.current.markRead(selectedConversationId);
      latest.current.loadWindow(selectedConversationId);
    } else {
      messagesRequestRef.current++;
      setMessages([]);
      setHasOlder(false);
    }
  }, [selectedConversationId]);

  // Chat opened from an alert or search that isn't in the loaded list yet: fetch it.
  useEffect(() => {
    const id = selectedConversationId;
    if (!id || selectedConversation || !authHeader || fetchingConversationRef.current === id) return;
    fetchingConversationRef.current = id;
    api(`/conversations/${id}`)
      .then((conv: Conversation) => setConversations((prev) => upsertConversation(prev, conv)))
      .catch(() => setLoadError('Could not open this chat.'))
      .finally(() => { if (fetchingConversationRef.current === id) fetchingConversationRef.current = null; });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConversationId, selectedConversation, authHeader]);

  // Search every chat on the server (debounced), not just the ones on screen.
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      searchRequestRef.current++;
      setSearchResults(null);
      setSearching(false);
      return;
    }
    const seq = ++searchRequestRef.current;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const data = await api(`/conversations?limit=50&offset=0&search=${encodeURIComponent(q)}`);
        if (seq !== searchRequestRef.current) return;
        setSearchResults((data?.conversations ?? []) as Conversation[]);
        setSearchTotal((data?.total ?? 0) as number);
      } catch (err) {
        if (seq === searchRequestRef.current) setLoadError(err instanceof Error ? err.message : String(err));
      } finally {
        if (seq === searchRequestRef.current) setSearching(false);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, authHeader]);

  // Scroll handling: jump to the newest message on open, keep position when older ones load.
  useLayoutEffect(() => {
    const box = messagesBoxRef.current;
    const pending = pendingScrollRef.current;
    if (!box || !pending) return;
    pendingScrollRef.current = null;
    if (pending.kind === 'bottom') {
      // Smooth only for a short hop; from far up in the history, jump straight down.
      const distance = box.scrollHeight - box.clientHeight - box.scrollTop;
      if (pending.smooth && distance < box.clientHeight * 2) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
      else box.scrollTop = box.scrollHeight;
    } else {
      box.scrollTop = pending.fromTop + (box.scrollHeight - pending.fromHeight);
    }
  }, [messages]);

  // Photos and voice notes load after the text: stay pinned to the bottom while they do.
  useEffect(() => {
    const box = messagesBoxRef.current;
    const content = messagesContentRef.current;
    if (!box || !content || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (nearBottomRef.current) box.scrollTop = box.scrollHeight;
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [selectedConversationId, Boolean(selectedConversation)]);

  // Number on the app icon (installed app), like WhatsApp: chats with unread messages.
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    try {
      if (unreadChats > 0) nav.setAppBadge?.(unreadChats)?.catch?.(() => {});
      else nav.clearAppBadge?.()?.catch?.(() => {});
    } catch { /* not supported */ }
  }, [unreadChats]);

  // Keeps "window closes in…" current and flips to the closed banner when time runs out.
  useEffect(() => {
    if (!selectedConversationId) return;
    const timer = window.setInterval(() => setClockNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [selectedConversationId]);

  // Coming back to the app (phone unlocked, tab re-opened): catch up on anything missed.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      latest.current.loadConversations();
      const id = selectedIdRef.current;
      if (id) {
        latest.current.loadMessages(id, { quiet: true });
        latest.current.loadWindow(id);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // Live updates: patch the open chat and the one changed row, never reload everything.
  useEffect(() => {
    if (!authHeader) return;
    const timers = refreshTimersRef.current;
    const channel = supabase
      .channel('whatsapp-inbox-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'whatsapp_messages' }, (payload) => {
        const row = payload.new as any;
        if (!row?.conversation_id) return;
        if (row.direction === 'inbound') playNotificationBeep();
        if (String(row.conversation_id) === selectedIdRef.current) {
          latest.current.appendIncoming(toViewMessage(row));
          // They wrote in: the 24-hour window (re)opens.
          if (row.direction === 'inbound') latest.current.loadWindow(String(row.conversation_id));
        }
        latest.current.scheduleConversationRefresh(String(row.conversation_id));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'whatsapp_messages' }, (payload) => {
        const row = payload.new as any;
        if (!row?.id || String(row.conversation_id) !== selectedIdRef.current) return;
        setMessages((prev) => prev.map((m) => (m.id === String(row.id) ? { ...m, status: row.status ?? m.status } : m)));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_conversations' }, (payload) => {
        const row = payload.new as any;
        if (row?.id) latest.current.scheduleConversationRefresh(String(row.id));
      })
      .subscribe((status) => {
        console.log('[WhatsAppInbox] Realtime:', status);
      });
    return () => {
      for (const id of Object.keys(timers)) window.clearTimeout(timers[id]);
      supabase.removeChannel(channel);
    };
  }, [authHeader]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      {/* ── Two-panel WhatsApp-style container ──────────────────────────── */}
      <div
        className="flex h-full min-h-0 overflow-hidden bg-white sm:rounded-xl sm:border sm:border-black/10 sm:shadow-[0_4px_24px_rgba(0,0,0,0.1)]"
        style={{ fontFamily: FONT_STACK }}
      >
        {/* ── LEFT PANEL — conversation list ─────────────────────────────── */}
        <div
          className={`flex-col min-h-0 shrink-0 bg-white border-r border-gray-100 w-full sm:w-[340px] lg:w-[360px] ${selectedConversationId ? 'hidden sm:flex' : 'flex'}`}
        >
          {/* Header */}
          <div style={{
            padding: '12px 14px', flexShrink: 0,
            background: `linear-gradient(135deg, ${WA_DARK}, ${WA_MID})`,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
          }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: '#fff', fontWeight: 700, fontSize: 16, lineHeight: 1.2 }}>WhatsApp Inbox</div>
              <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11.5, marginTop: 1 }}>
                {loadingConversations
                  ? 'Updating…'
                  : unreadChats > 0
                    ? `${unreadChats} chat${unreadChats === 1 ? '' : 's'} waiting for a reply`
                    : 'All caught up'}
              </div>
            </div>
            <StaffAlertsButton accessToken={session?.access_token} />
          </div>

          {/* Search bar (searches every chat, not only the ones loaded) */}
          <div style={{ padding: '8px 10px', background: '#fff', borderBottom: '1px solid #f0f2f5', flexShrink: 0 }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={15} color="#8696a0" style={{ position: 'absolute', left: 12, pointerEvents: 'none' }} />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or number"
                inputMode="search"
                style={{
                  width: '100%', padding: '9px 34px 9px 36px',
                  borderRadius: 10, border: 'none', background: '#f0f2f5',
                  fontSize: 16, outline: 'none', boxSizing: 'border-box',
                }}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  style={{ position: 'absolute', right: 8, background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}
                  aria-label="Clear search"
                >
                  <X size={15} color="#8696a0" />
                </button>
              )}
            </div>
            {!isSearching && (
              <div
                role="tablist"
                aria-label="Show chats"
                className="wa-filter-chips"
                style={{ display: 'flex', gap: 6, marginTop: 8, overflowX: 'auto', scrollbarWidth: 'none' }}
              >
                {CHAT_FILTERS.filter((f) => (
                  (f.key !== 'favorites' || favoritesAvailable)
                  && (!TYPE_FILTER_KEYS.includes(f.key) || typesAvailable || filter === f.key)
                )).map((f) => {
                  const active = filter === f.key;
                  const count = f.key === 'unread' ? filterCounts?.unread
                    : f.key === 'favorites' ? filterCounts?.favorites
                    : f.key === 'mine' ? filterCounts?.mine
                    : f.key === 'employers' ? filterCounts?.employers
                    : f.key === 'agencies' ? filterCounts?.agencies
                    : undefined;
                  return (
                    <button
                      key={f.key}
                      role="tab"
                      aria-selected={active}
                      onClick={() => chooseFilter(f.key)}
                      style={{
                        flexShrink: 0, display: 'flex', alignItems: 'center', gap: 5,
                        padding: '5px 12px', borderRadius: 16, cursor: 'pointer',
                        border: 'none', fontSize: 13, fontWeight: 600, lineHeight: 1.3,
                        background: active ? '#d9fdd3' : '#f0f2f5',
                        color: active ? '#008069' : '#54656f',
                      }}
                    >
                      {f.label}
                      {count ? (
                        <span style={{ fontSize: 11.5, fontWeight: 700, opacity: active ? 1 : 0.75 }}>
                          {count > 999 ? '999+' : count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {sharedItems && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', flexShrink: 0,
              background: '#d9fdd3', fontSize: 13, color: '#0b3d2e',
            }}>
              <span style={{ flex: 1 }}>
                📤 Choose a chat to send {sharedItems.files.length
                  ? `${sharedItems.files.length} file${sharedItems.files.length === 1 ? '' : 's'}`
                  : 'the shared text'}
              </span>
              <button onClick={() => setSharedItems(null)} style={{
                border: 'none', background: 'none', color: '#008069', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              }}>Cancel</button>
            </div>
          )}

          {loadError && (
            <div style={{ padding: '8px 14px', fontSize: 12, color: '#dc2626', background: '#fef2f2', flexShrink: 0 }}>
              {loadError}
            </div>
          )}

          {/* Conversation rows */}
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
            {visibleConversations.length === 0 && (
              <div style={{ padding: 24, textAlign: 'center', color: '#9ca3af', fontSize: 13 }}>
                {isSearching
                  ? (searching ? 'Searching…' : 'No chats match your search.')
                  : loadingConversations
                    ? 'Loading chats…'
                    : filter === 'unread'
                      ? 'No chats waiting for a reply. 🎉'
                      : filter === 'favorites'
                        ? 'No favorites yet. Open a chat and tap the ☆ star to keep it here.'
                        : filter === 'mine'
                          ? 'No chats taken over by you. Chats you take over show up here.'
                          : filter === 'employers'
                            ? (typesAvailable
                              ? 'No employer chats yet. Open a chat and set "Who" to Employer to keep it here.'
                              : 'Employer and agency lists switch on once the database update (047) has run.')
                            : filter === 'agencies'
                              ? (typesAvailable
                                ? 'No agency or partner chats yet. Open a chat and set "Who" to Agency to keep it here.'
                                : 'Employer and agency lists switch on once the database update (047) has run.')
                              : 'No conversations yet.'}
              </div>
            )}
            {visibleConversations.map((c) => {
              const title = conversationTitle(c);
              const isSelected = c.id === selectedConversationId;
              const unread = c.unread_count > 0;
              return (
                <button
                  key={c.id}
                  onClick={() => openChat(c.id)}
                  style={{
                    width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer',
                    padding: '10px 14px',
                    background: isSelected ? '#f0f2f5' : 'transparent',
                    borderBottom: '1px solid #f0f2f5',
                    display: 'flex', alignItems: 'center', gap: 12,
                    transition: 'background 0.12s',
                  }}
                  onMouseEnter={(e) => { if (!isSelected) (e.currentTarget as HTMLButtonElement).style.background = '#f7f8fa'; }}
                  onMouseLeave={(e) => { if (!isSelected) (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; }}
                >
                  <WaAvatar name={title} unknown={!hasContactName(c)} size={48} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
                      <span style={{
                        fontWeight: unread ? 700 : 600, fontSize: 15, color: '#111b21',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1,
                      }}>{title}</span>
                      <span style={{
                        fontSize: 11.5, flexShrink: 0, fontWeight: unread ? 600 : 400,
                        color: unread ? '#1fa855' : '#8696a0',
                      }}>{listTimeLabel(c.last_message_at)}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 3 }}>
                      <span style={{
                        fontSize: 13, color: unread ? '#3b4a54' : '#667781',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1,
                      }}>{cleanPreview(c.last_message_preview)}</span>
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexShrink: 0 }}>
                        {c.is_favorite && (
                          <Star size={13} color="#8696a0" fill="#8696a0" aria-label="Favorite" />
                        )}
                        {c.contact_type && CONTACT_TYPE_BADGE[c.contact_type] && (
                          <span
                            title={c.contact_type_check ? 'Automatic guess — open the chat to confirm' : undefined}
                            style={{
                              fontSize: 10, padding: '2px 6px', borderRadius: 8, fontWeight: 600,
                              background: CONTACT_TYPE_BADGE[c.contact_type]!.bg,
                              color: CONTACT_TYPE_BADGE[c.contact_type]!.fg,
                            }}
                          >
                            {CONTACT_TYPE_BADGE[c.contact_type]!.label}{c.contact_type_check ? '?' : ''}
                          </span>
                        )}
                        {unread && (
                          <span style={{
                            minWidth: 20, height: 20, borderRadius: 10,
                            background: WA_LIGHT, color: '#fff',
                            fontSize: 11, fontWeight: 700,
                            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 6px',
                          }}>{unreadBadge(c.unread_count)}</span>
                        )}
                        <span style={{
                          fontSize: 10, padding: '2px 6px', borderRadius: 8, fontWeight: 600,
                          background: c.reply_mode === 'ai' ? '#eff6ff' : '#f0fdf4',
                          color: c.reply_mode === 'ai' ? '#1d4ed8' : WA_MID,
                        }}>
                          {c.reply_mode === 'ai' ? 'AI' : 'Human'}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
            {canLoadMore && visibleConversations.length > 0 && (
              <button
                onClick={() => (isSearching ? loadMoreSearchResults() : loadConversations({ append: true }))}
                disabled={loadingMore}
                style={{
                  width: '100%', padding: 14, border: 'none', cursor: 'pointer',
                  background: 'transparent', color: WA_MID, fontSize: 13, fontWeight: 600,
                  opacity: loadingMore ? 0.5 : 1,
                }}
              >
                {loadingMore ? 'Loading…' : 'Load more chats'}
              </button>
            )}
          </div>
        </div>

        {/* ── RIGHT PANEL — chat view or empty state ──────────────────────── */}
        <div
          className={`flex-col min-w-0 min-h-0 flex-1 ${!selectedConversationId ? 'hidden sm:flex' : 'flex'}`}
          onDragOver={(e) => {
            if (selectedConversation && !isTakenOverByOther && Array.from(e.dataTransfer?.types ?? []).includes('Files')) e.preventDefault();
          }}
          onDrop={(e) => {
            if (!selectedConversation || isTakenOverByOther || !e.dataTransfer?.files?.length) return;
            e.preventDefault();
            chooseFiles(e.dataTransfer.files);
          }}
          style={{ background: WA_CHAT_BG }}
        >
          {selectedConversation ? (
            <>
              {/* Chat header */}
              <div className="wa-chat-header" style={{
                padding: '9px 12px', flexShrink: 0,
                background: `linear-gradient(135deg, ${WA_DARK}, ${WA_MID})`,
                display: 'flex', alignItems: 'center', gap: 10,
              }}>
                <button
                  className="flex sm:hidden"
                  onClick={closeChat}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 6, marginLeft: -4, flexShrink: 0 }}
                  aria-label="Back to chats"
                >
                  <ArrowLeft size={22} color="#fff" />
                </button>

                <WaAvatar name={selectedTitle} unknown={!selectedHasName} size={40} />

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    color: '#fff', fontWeight: 700, fontSize: 15.5, lineHeight: 1.2,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>{selectedTitle}</div>
                  {selectedSubtitle && (
                    <div style={{
                      color: 'rgba(255,255,255,0.75)', fontSize: 11.5, marginTop: 1,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {selectedSubtitle}
                    </div>
                  )}
                </div>

                <span style={{
                  fontSize: 10, padding: '3px 8px', borderRadius: 10, fontWeight: 700,
                  background: 'rgba(255,255,255,0.2)', color: '#fff', flexShrink: 0,
                }}>
                  {selectedConversation.reply_mode === 'ai' ? 'AI' : 'Human'}
                </span>

                {favoritesAvailable && (
                  <button
                    title={selectedConversation.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
                    aria-label={selectedConversation.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
                    aria-pressed={Boolean(selectedConversation.is_favorite)}
                    onClick={() => toggleFavorite(selectedConversation.id, !selectedConversation.is_favorite)}
                    style={{
                      width: 36, height: 36, borderRadius: 10,
                      background: 'rgba(255,255,255,0.15)', border: 'none', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    }}
                  >
                    <Star
                      size={17}
                      color={selectedConversation.is_favorite ? '#ffd54f' : '#fff'}
                      fill={selectedConversation.is_favorite ? '#ffd54f' : 'none'}
                    />
                  </button>
                )}

                <button
                  title={selectedIsInternalId ? 'No phone number to call' : `Call ${formatPhone(selectedConversation.phone_number)}`}
                  disabled={selectedIsInternalId || !selectedConversation.phone_number}
                  onClick={() => {
                    const digits = (selectedConversation.phone_number || '').replace(/\D/g, '');
                    if (digits && !selectedIsInternalId) window.location.href = `tel:+${digits}`;
                  }}
                  style={{
                    width: 36, height: 36, borderRadius: 10,
                    background: 'rgba(255,255,255,0.15)', border: 'none',
                    cursor: selectedIsInternalId ? 'default' : 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    opacity: selectedIsInternalId ? 0.4 : 1,
                  }}
                  aria-label="Call"
                >
                  <Phone size={17} color="#fff" />
                </button>
              </div>

              {/* Quick actions bar */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px',
                background: '#f0fdf4', borderBottom: '1px solid #d1fae5',
                flexShrink: 0, flexWrap: 'wrap',
              }}>
                <button
                  onClick={() => {
                    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
                    setApptForm((f) => ({ ...f, date: tomorrow.toISOString().slice(0, 10) }));
                    setApptError(null);
                    setApptSent(false);
                    setShowBookModal(true);
                  }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '5px 12px', borderRadius: 20,
                    background: WA_MID, border: 'none', color: '#fff',
                    cursor: 'pointer', fontSize: 12, fontWeight: 700,
                  }}
                >
                  <CalendarClock size={13} /> Book Appointment
                </button>

                {selectedConversation.reply_mode === 'ai' ? (
                  <button
                    onClick={() => takeOver(selectedConversation.id)}
                    disabled={isTakenOverByOther || modeLoading}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '5px 12px', borderRadius: 20,
                      background: '#374151', border: 'none', color: '#fff',
                      cursor: 'pointer', fontSize: 12, fontWeight: 700,
                      opacity: isTakenOverByOther || modeLoading ? 0.5 : 1,
                    }}
                  >
                    Take Over
                  </button>
                ) : (
                  <button
                    onClick={() => returnToAI(selectedConversation.id)}
                    disabled={isTakenOverByOther || modeLoading}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '5px 12px', borderRadius: 20,
                      background: '#6366f1', border: 'none', color: '#fff',
                      cursor: 'pointer', fontSize: 12, fontWeight: 700,
                      opacity: isTakenOverByOther || modeLoading ? 0.5 : 1,
                    }}
                  >
                    Return to AI
                  </button>
                )}

                {typesAvailable && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#374151', fontWeight: 600 }}>
                    Who:
                    <select
                      value={selectedConversation.contact_type && selectedConversation.contact_type !== 'unknown'
                        ? selectedConversation.contact_type : ''}
                      disabled={typeSaving}
                      onChange={(e) => setContactType(selectedConversation.id, (e.target.value || null) as ContactType | null)}
                      aria-label="Who is this chat with"
                      style={{
                        padding: '4px 8px', borderRadius: 14, fontSize: 12, fontWeight: 600,
                        border: '1px solid #d1d5db', background: '#fff', color: '#111827', cursor: 'pointer',
                      }}
                    >
                      <option value="">Not set</option>
                      {CONTACT_TYPE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                )}
                {typesAvailable && selectedConversation.contact_type_check && selectedConversation.contact_type && (
                  <button
                    onClick={() => setContactType(selectedConversation.id, selectedConversation.contact_type as ContactType)}
                    disabled={typeSaving}
                    title="This was an automatic guess from the messages. Confirm it, or pick the right one."
                    style={{
                      padding: '4px 10px', borderRadius: 14, fontSize: 12, fontWeight: 700,
                      background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', cursor: 'pointer',
                      opacity: typeSaving ? 0.5 : 1,
                    }}
                  >
                    Guess — confirm?
                  </button>
                )}
                {typeError && (
                  <span style={{ fontSize: 11, color: '#dc2626' }}>{typeError}</span>
                )}

                {modeError && (
                  <span style={{ fontSize: 11, color: '#dc2626' }}>{modeError}</span>
                )}
              </div>

              {/* Messages */}
              <div
                ref={messagesBoxRef}
                onScroll={(e) => {
                  const box = e.currentTarget;
                  nearBottomRef.current = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
                }}
                style={{
                  flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch',
                  padding: '6px 3%', background: WA_CHAT_BG, overscrollBehavior: 'contain',
                }}
              >
                <div ref={messagesContentRef} style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingBottom: 6 }}>
                  {hasOlder && !loadingMessages && (
                    <div style={{ display: 'flex', justifyContent: 'center', margin: '6px 0' }}>
                      <button
                        onClick={loadOlderMessages}
                        disabled={loadingOlder}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 6,
                          background: '#fff', border: 'none', borderRadius: 16, cursor: 'pointer',
                          padding: '6px 14px', fontSize: 12.5, fontWeight: 600, color: WA_MID,
                          boxShadow: '0 1px 2px rgba(0,0,0,0.12)', opacity: loadingOlder ? 0.6 : 1,
                        }}
                      >
                        <ChevronUp size={14} /> {loadingOlder ? 'Loading…' : 'Load older messages'}
                      </button>
                    </div>
                  )}
                  {loadingMessages ? (
                    <div style={{ textAlign: 'center', padding: 24, color: '#667781', fontSize: 13 }}>Loading messages…</div>
                  ) : messages.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 24, color: '#667781', fontSize: 13 }}>No messages yet.</div>
                  ) : (
                    messageItems.map((item) => {
                      if (item.type === 'day') return <DayDivider key={item.key} label={item.label} />;
                      const m = item.m;
                      const isInbound = m.direction === 'inbound';
                      const failed = m.status === 'failed';
                      const templateLabel = m.is_template && m.template_name && !String(m.body ?? '').trim().startsWith('[template:') && Boolean(String(m.body ?? '').trim())
                        ? `📋 Template · ${prettyTemplateName(m.template_name)}`
                        : null;
                      const label = m.direction === 'ai'
                        ? '🤖 AI reply'
                        : templateLabel
                          ? templateLabel
                          : !isInbound && !m.sent_by_user_id
                            ? '⚡ Automatic reply'
                            : null;
                      return (
                        <div key={item.key} style={{
                          display: 'flex',
                          justifyContent: isInbound ? 'flex-start' : 'flex-end',
                          marginBottom: 2,
                        }}>
                          <div style={{
                            maxWidth: 'min(80%, 560px)', minWidth: 72,
                            background: isInbound ? '#fff' : failed ? '#fde8e8' : WA_OUT_BG,
                            borderRadius: isInbound ? '2px 10px 10px 10px' : '10px 2px 10px 10px',
                            padding: '6px 9px 4px',
                            boxShadow: '0 1px 1px rgba(0,0,0,0.13)',
                          }}>
                            {label && (
                              <div style={{
                                fontSize: 11, fontWeight: 700, marginBottom: 2,
                                color: m.direction === 'ai' ? '#1d4ed8' : templateLabel ? '#008069' : '#6b7280',
                              }}>{label}</div>
                            )}
                            <MessageContent m={m} fetchUrl={fetchMediaUrl} />
                            {failed && m.errorText && (
                              <div style={{ fontSize: 11.5, color: '#b91c1c', marginTop: 3 }}>{m.errorText}</div>
                            )}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 2 }}>
                              {m.status === 'sending' && typeof m.progress === 'number' && (
                                <span style={{ fontSize: 10.5, color: '#667781', fontWeight: 600 }}>
                                  {m.progress < 1 ? `Uploading ${Math.round(m.progress * 100)}%` : 'Sending…'}
                                </span>
                              )}
                              {failed && <span style={{ fontSize: 10.5, color: '#dc2626', fontWeight: 600 }}>Not delivered</span>}
                              <span style={{ fontSize: 10.5, color: '#667781' }}>{formatBubbleTime(m.created_at)}</span>
                              {!isInbound && <MessageTicks status={m.status} />}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Composer */}
              <div style={{
                padding: '6px 10px', paddingBottom: 'calc(6px + env(safe-area-inset-bottom))',
                background: '#f0f2f5', borderTop: '1px solid #e5e7eb', flexShrink: 0,
              }}>
                {sendError && (
                  <div style={{
                    marginBottom: 6, fontSize: 12, color: '#dc2626',
                    background: '#fef2f2', padding: '5px 10px', borderRadius: 6,
                  }}>
                    {sendError}
                  </div>
                )}

                {chatWindow && !isTakenOverByOther && (
                  <WindowBanner
                    window={chatWindow}
                    now={clockNow}
                    name={selectedHasName ? selectedTitle : 'This person'}
                    onTemplate={() => setShowTemplates(true)}
                  />
                )}

                <div style={{ position: 'relative' }}>
                  {showEmoji && !windowClosed && <EmojiPicker onPick={insertEmoji} onClose={() => setShowEmoji(false)} />}
                  {showAttachMenu && !windowClosed && <AttachMenu onChoose={openFilePicker} onClose={() => setShowAttachMenu(false)} />}

                  {windowClosed && !isTakenOverByOther ? null : recorder.state !== 'idle' ? (
                    /* Recording a voice note: delete, timer, send */
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
                      <button onClick={() => recorder.cancel()} aria-label="Delete recording" style={COMPOSER_ICON_BUTTON}>
                        <Trash2 size={21} color="#54656f" />
                      </button>
                      <div style={{
                        flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10,
                        background: '#fff', borderRadius: 22, padding: '11px 16px', boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                      }}>
                        <span className="wa-rec-dot" style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444', flexShrink: 0 }} />
                        <span style={{ fontSize: 15, color: '#111b21', fontVariantNumeric: 'tabular-nums' }}>
                          {recorder.state === 'starting' ? 'Starting…' : formatDuration(recorder.seconds)}
                        </span>
                        <span style={{ fontSize: 13, color: '#667781', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          Recording voice note
                        </span>
                      </div>
                      <button
                        onClick={finishRecording}
                        disabled={recorder.state !== 'recording'}
                        aria-label="Send voice note"
                        style={{ ...COMPOSER_ROUND_BUTTON, background: WA_LIGHT, opacity: recorder.state === 'recording' ? 1 : 0.6 }}
                      >
                        <Send size={19} color="#fff" />
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4 }}>
                      <button
                        onClick={() => { setShowAttachMenu(false); setShowEmoji((v) => !v); }}
                        disabled={isTakenOverByOther}
                        aria-label="Emoji"
                        aria-expanded={showEmoji}
                        style={{ ...COMPOSER_ICON_BUTTON, opacity: isTakenOverByOther ? 0.4 : 1 }}
                      >
                        <Smile size={23} color={showEmoji ? WA_MID : '#54656f'} />
                      </button>
                      <button
                        onClick={() => { setShowEmoji(false); setShowAttachMenu((v) => !v); }}
                        disabled={isTakenOverByOther}
                        aria-label="Attach"
                        aria-expanded={showAttachMenu}
                        style={{ ...COMPOSER_ICON_BUTTON, opacity: isTakenOverByOther ? 0.4 : 1 }}
                      >
                        <Paperclip size={22} color={showAttachMenu ? WA_MID : '#54656f'} />
                      </button>
                      <textarea
                        ref={composerRef}
                        rows={1}
                        value={draft}
                        onChange={(e) => { setDraft(e.target.value); growComposer(e.target); }}
                        onKeyDown={(e) => {
                          // Desktop: Enter sends, Shift+Enter adds a line. Phones: Enter adds a line
                          // and the green button sends, like WhatsApp.
                          if (e.key === 'Enter' && !e.shiftKey && !coarsePointer) {
                            e.preventDefault();
                            sendText(selectedConversation.id);
                          }
                        }}
                        onPaste={(e) => {
                          // Pasting a screenshot or file opens the send preview.
                          const files = e.clipboardData?.files;
                          if (files && files.length) { e.preventDefault(); chooseFiles(files); }
                        }}
                        disabled={isTakenOverByOther}
                        placeholder={isTakenOverByOther ? 'Locked by another admin…' : 'Type a message'}
                        style={{
                          flex: 1, minWidth: 0, resize: 'none', marginLeft: 2,
                          padding: '10px 16px', borderRadius: 22,
                          border: 'none', background: '#fff',
                          fontSize: 16, lineHeight: '22px', maxHeight: 132, overflowY: 'auto',
                          outline: 'none', fontFamily: 'inherit',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                        }}
                      />

                      {draft.trim() || !canRecord ? (
                        <button
                          onClick={() => { sendText(selectedConversation.id); composerRef.current?.focus(); }}
                          disabled={isTakenOverByOther || !draft.trim()}
                          style={{
                            ...COMPOSER_ROUND_BUTTON, marginLeft: 4,
                            background: draft.trim() && !isTakenOverByOther ? WA_LIGHT : '#c4cdd3',
                            cursor: draft.trim() && !isTakenOverByOther ? 'pointer' : 'default',
                          }}
                          aria-label="Send message"
                        >
                          <Send size={19} color="#fff" />
                        </button>
                      ) : (
                        <button
                          onClick={startRecording}
                          disabled={isTakenOverByOther}
                          style={{
                            ...COMPOSER_ROUND_BUTTON, marginLeft: 4,
                            background: isTakenOverByOther ? '#c4cdd3' : WA_LIGHT,
                          }}
                          aria-label="Record voice note"
                        >
                          <Mic size={20} color="#fff" />
                        </button>
                      )}
                    </div>
                  )}

                  {/* Hidden pickers behind the attach menu */}
                  <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" hidden
                    onChange={(e) => { chooseFiles(e.target.files); e.target.value = ''; }} />
                  <input ref={galleryInputRef} type="file" accept="image/*,video/*" multiple hidden
                    onChange={(e) => { chooseFiles(e.target.files); e.target.value = ''; }} />
                  <input ref={documentInputRef} type="file" multiple hidden
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,application/pdf,audio/*"
                    onChange={(e) => { chooseFiles(e.target.files); e.target.value = ''; }} />
                </div>

              </div>
            </>
          ) : selectedConversationId ? (
            /* Chat chosen (e.g. from an alert) but still loading */
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <div className="wa-chat-header flex sm:hidden" style={{
                padding: '9px 12px', background: `linear-gradient(135deg, ${WA_DARK}, ${WA_MID})`,
                alignItems: 'center', gap: 10,
              }}>
                <button onClick={closeChat} style={{ background: 'none', border: 'none', padding: 6 }} aria-label="Back to chats">
                  <ArrowLeft size={22} color="#fff" />
                </button>
              </div>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#667781', fontSize: 13 }}>
                Opening chat…
              </div>
            </div>
          ) : (
            /* Desktop empty state */
            <div style={{
              flex: 1, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center',
              background: '#f8fafc',
            }}>
              <div style={{ fontSize: 72, marginBottom: 16 }}>💬</div>
              <div style={{ fontSize: 19, fontWeight: 700, color: '#374151', marginBottom: 8 }}>
                WhatsApp Inbox
              </div>
              <div style={{ fontSize: 14, color: '#9ca3af', textAlign: 'center', maxWidth: 300, lineHeight: 1.6 }}>
                Select a conversation from the left to start messaging your candidates.
              </div>
            </div>
          )}
        </div>
        {/* ── CANDIDATE SIDE PANEL (3rd column, desktop only) ─────────── */}
        {selectedConversation?.candidate_id && (
          <CandidateSidePanel
            candidateId={selectedConversation.candidate_id}
            onViewProfile={(id) => onNavigateToCandidate?.(id)}
          />
        )}
      </div>

      {/* ── Book Appointment Modal ───────────────────────────────────────── */}
      {pendingFiles && pendingFiles.length > 0 && selectedConversation && (
        <AttachmentPreview
          files={pendingFiles}
          chatName={selectedTitle}
          caption={attachCaption}
          onCaption={setAttachCaption}
          onRemove={(i) => setPendingFiles((prev) => {
            const next = (prev ?? []).filter((_, idx) => idx !== i);
            return next.length ? next : null;
          })}
          onCancel={() => { setPendingFiles(null); setAttachCaption(''); }}
          onSend={sendPendingFiles}
        />
      )}

      {showTemplates && selectedConversation && (
        <TemplatePicker
          chatName={selectedTitle}
          contactName={selectedConversation.candidate_name || selectedConversation.display_name || null}
          windowOpen={!windowClosed}
          loadTemplates={loadTemplates}
          onSend={(template, values) => sendTemplate(selectedConversation.id, template, values)}
          onClose={() => setShowTemplates(false)}
        />
      )}

      {showBookModal && selectedConversationId && (
        <BookAppointmentModal
          candidateName={selectedTitle}
          form={apptForm}
          onChange={(updates) => setApptForm((f) => ({ ...f, ...updates }))}
          onClose={() => setShowBookModal(false)}
          onSubmit={() => sendAppointmentMessage(selectedConversationId)}
          sending={apptSending}
          sent={apptSent}
          error={apptError}
        />
      )}
    </>
  );
}

// ─── Book Appointment Modal ──────────────────────────────────────────────────

interface BookApptModalProps {
  candidateName: string;
  form: AppointmentForm;
  onChange: (updates: Partial<AppointmentForm>) => void;
  onClose: () => void;
  onSubmit: () => void;
  sending: boolean;
  sent: boolean;
  error: string | null;
}

function BookAppointmentModal({
  candidateName, form, onChange, onClose, onSubmit, sending, sent, error,
}: BookApptModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{
          background: '#fff', borderRadius: 20, width: '100%', maxWidth: 480,
          boxShadow: '0 24px 60px rgba(0,0,0,0.2)', overflow: 'hidden',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '16px 20px',
          background: `linear-gradient(135deg, ${WA_DARK}, ${WA_MID})`,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 38, height: 38, borderRadius: 10,
              background: 'rgba(255,255,255,0.2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <CalendarClock size={19} color="#fff" />
            </div>
            <div>
              <div style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>Book Appointment</div>
              {candidateName && (
                <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11 }}>for {candidateName}</div>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              width: 32, height: 32, borderRadius: 8,
              background: 'rgba(255,255,255,0.15)', border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
            aria-label="Close"
          >
            <X size={16} color="#fff" />
          </button>
        </div>

        {/* Body */}
        <div style={{
          padding: '20px', display: 'flex', flexDirection: 'column', gap: 14,
          maxHeight: '72vh', overflowY: 'auto',
        }}>
          {/* Success state */}
          {sent && (
            <div style={{ textAlign: 'center', padding: '20px 0' }}>
              <div style={{ fontSize: 52, marginBottom: 10 }}>✅</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#065f46' }}>Appointment confirmation sent!</div>
              <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 4 }}>
                WhatsApp message with the appointment details has been sent.
              </div>
            </div>
          )}

          {!sent && (
            <>
              {/* Type */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                  Appointment Type
                </label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {APPT_TYPES.map((t) => (
                    <button
                      key={t}
                      onClick={() => onChange({ type: t })}
                      style={{
                        padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                        border: `1.5px solid ${form.type === t ? WA_MID : '#e5e7eb'}`,
                        background: form.type === t ? WA_MID : '#f9fafb',
                        color: form.type === t ? '#fff' : '#374151',
                        cursor: 'pointer', transition: 'all 0.15s',
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date / Time / Duration */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Date <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => onChange({ date: e.target.value })}
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: 10,
                      border: '1.5px solid #e5e7eb', fontSize: 13, outline: 'none', boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Time <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <input
                    type="time"
                    value={form.time}
                    onChange={(e) => onChange({ time: e.target.value })}
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: 10,
                      border: '1.5px solid #e5e7eb', fontSize: 13, outline: 'none', boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    value={form.durationMins}
                    onChange={(e) => onChange({ durationMins: Number(e.target.value) || 60 })}
                    min={5} step={15}
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: 10,
                      border: '1.5px solid #e5e7eb', fontSize: 13, outline: 'none', boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              {/* Location */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                  Location <span style={{ fontWeight: 400, color: '#9ca3af' }}>(optional)</span>
                </label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => onChange({ location: e.target.value })}
                  placeholder="Office address or video link"
                  style={{
                    width: '100%', padding: '8px 12px', borderRadius: 10,
                    border: '1.5px solid #e5e7eb', fontSize: 13, outline: 'none', boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Notes */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                  Notes <span style={{ fontWeight: 400, color: '#9ca3af' }}>(optional)</span>
                </label>
                <textarea
                  value={form.notes}
                  onChange={(e) => onChange({ notes: e.target.value })}
                  placeholder="Bring documents, prepare questions, etc."
                  rows={2}
                  style={{
                    width: '100%', padding: '8px 12px', borderRadius: 10,
                    border: '1.5px solid #e5e7eb', fontSize: 13, outline: 'none',
                    resize: 'vertical', boxSizing: 'border-box', fontFamily: 'inherit',
                  }}
                />
              </div>

              {/* Info banner */}
              <div style={{
                display: 'flex', alignItems: 'flex-start', gap: 8,
                background: '#f0fdf4', border: '1.5px solid #bbf7d0',
                borderRadius: 10, padding: '10px 12px', fontSize: 12, color: '#166534',
              }}>
                <span style={{ fontSize: 16, flexShrink: 0 }}>💬</span>
                <span>
                  A WhatsApp message with appointment details will be sent to the candidate.
                  Only works within the 24-hour conversation window.
                </span>
              </div>
            </>
          )}

          {error && (
            <div style={{
              background: '#fef2f2', border: '1.5px solid #fecaca',
              borderRadius: 10, padding: '8px 12px', fontSize: 12, color: '#dc2626',
            }}>
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        {!sent && (
          <div style={{
            padding: '14px 20px', borderTop: '1px solid #f0f2f5',
            display: 'flex', justifyContent: 'flex-end', gap: 10,
          }}>
            <button
              onClick={onClose}
              style={{
                padding: '8px 18px', borderRadius: 10,
                border: '1.5px solid #e5e7eb', background: '#fff',
                cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#374151',
              }}
            >
              Cancel
            </button>
            <button
              onClick={onSubmit}
              disabled={sending || !form.date || !form.time}
              style={{
                padding: '8px 18px', borderRadius: 10, border: 'none',
                background: sending || !form.date || !form.time ? '#d1d5db' : WA_MID,
                color: '#fff',
                cursor: sending || !form.date || !form.time ? 'not-allowed' : 'pointer',
                fontSize: 13, fontWeight: 700,
                display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              <CalendarClock size={14} />
              {sending ? 'Sending…' : 'Send via WhatsApp'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
