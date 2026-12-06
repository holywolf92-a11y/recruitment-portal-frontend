/**
 * Template picker for the staff WhatsApp inbox: choose an approved message template, fill in
 * its fields, see exactly what the candidate will get, and send. Also the 24-hour window
 * banner shown above the composer.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Clock, ExternalLink, Phone, RefreshCw, Search, Send, X } from 'lucide-react';

const WA_GREEN = '#25D366';
const WA_TEAL = '#008069';
const WA_OUT_BG = '#d9fdd3';

export type TemplateField = {
  id: string;
  part: 'header' | 'body' | 'button';
  key: string;
  label: string;
  example: string | null;
  kind: 'text' | 'url_suffix' | 'coupon_code';
  prefix?: string;
};

export type InboxTemplate = {
  id: string;
  name: string;
  language: string;
  status: string;
  category: string;
  parameterFormat: 'POSITIONAL' | 'NAMED';
  header: { format: string; text: string | null } | null;
  body: string;
  footer: string | null;
  buttons: Array<{ index: number; type: string; text: string; url?: string | null; phone?: string | null }>;
  fields: TemplateField[];
  sendable: boolean;
  reason: string | null;
};

export type MessagingWindow = { open: boolean; lastInboundAt: string | null; expiresAt: string | null };

const ACRONYMS = new Set(['uae', 'ksa', 'uk', 'usa', 'cv', 'pk', 'otp', 'id', 'hr', 'oep']);

/** "uae_manpower_partnership_v1" -> "UAE manpower partnership". */
export function prettyTemplateName(name: string): string {
  const words = name.replace(/_v\d+$/i, '').split(/[_\s-]+/).filter(Boolean)
    .map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.toLowerCase()));
  if (!words.length) return name;
  words[0] = words[0][0].toUpperCase() + words[0].slice(1);
  return words.join(' ');
}

/** "{{1}}" -> "Field 1", "{{first_name}}" -> "First name"; button fields keep their label. */
function fieldLabel(field: TemplateField): string {
  if (field.part === 'button') return field.label;
  const name = /^\d+$/.test(field.key)
    ? `Field ${field.key}`
    : field.key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  return field.part === 'header' ? `Heading: ${name.toLowerCase()}` : name;
}

const CATEGORY_ORDER: Record<string, number> = { UTILITY: 0, MARKETING: 1, AUTHENTICATION: 2 };

const CATEGORY_LABEL: Record<string, { text: string; color: string; bg: string }> = {
  UTILITY: { text: 'Utility', color: '#075e54', bg: '#d1f4ec' },
  MARKETING: { text: 'Marketing', color: '#9a3412', bg: '#ffedd5' },
  AUTHENTICATION: { text: 'Login code', color: '#1e40af', bg: '#dbeafe' },
};

const LANGUAGE_LABEL: Record<string, string> = {
  en: 'English', en_US: 'English', en_GB: 'English (UK)', ur: 'Urdu', ar: 'Arabic', tr: 'Turkish', pl: 'Polish', ro: 'Romanian',
};

const VARIABLE_RE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/** Splits template text into plain text and variable chips for the preview. */
function previewParts(text: string, part: TemplateField['part'], values: Record<string, string>) {
  const out: Array<{ text: string; filled?: boolean; missing?: boolean }> = [];
  let last = 0;
  for (const match of text.matchAll(VARIABLE_RE)) {
    if (match.index! > last) out.push({ text: text.slice(last, match.index) });
    const value = (values[`${part}.${match[1]}`] ?? '').trim();
    out.push(value ? { text: value, filled: true } : { text: `{{${match[1]}}}`, missing: true });
    last = match.index! + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

function PreviewText({ text, part, values }: { text: string; part: TemplateField['part']; values: Record<string, string> }) {
  return (
    <>
      {previewParts(text, part, values).map((p, i) => p.missing
        ? <span key={i} style={{ background: '#fde68a', color: '#92400e', borderRadius: 4, padding: '0 3px', fontWeight: 600 }}>{p.text}</span>
        : p.filled
          ? <span key={i} style={{ background: 'rgba(0,128,105,0.12)', borderRadius: 4, padding: '0 2px' }}>{p.text}</span>
          : <span key={i}>{p.text}</span>)}
    </>
  );
}

/** What the candidate will see, in a WhatsApp-style bubble. */
function TemplatePreview({ template, values }: { template: InboxTemplate; values: Record<string, string> }) {
  return (
    <div style={{ background: '#efeae2', borderRadius: 12, padding: '14px 12px' }}>
      <div style={{ maxWidth: 340, marginLeft: 'auto' }}>
        <div style={{
          background: WA_OUT_BG, borderRadius: '10px 2px 10px 10px', padding: '7px 10px 6px',
          boxShadow: '0 1px 1px rgba(0,0,0,0.13)', fontSize: 14, lineHeight: '19px', color: '#111b21',
          whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        }}>
          {template.header?.text && (
            <div style={{ fontWeight: 700, marginBottom: 4 }}>
              <PreviewText text={template.header.text} part="header" values={values} />
            </div>
          )}
          {template.header && !template.header.text && (
            <div style={{ fontSize: 12, color: '#667781', marginBottom: 4 }}>[{template.header.format.toLowerCase()}]</div>
          )}
          <PreviewText text={template.body} part="body" values={values} />
          {template.footer && <div style={{ fontSize: 12.5, color: '#667781', marginTop: 4 }}>{template.footer}</div>}
        </div>
        {template.buttons.map((b) => (
          <div key={b.index} style={{
            marginTop: 3, background: WA_OUT_BG, borderRadius: 8, padding: '8px 10px', textAlign: 'center',
            color: '#027eb5', fontSize: 14, fontWeight: 500, boxShadow: '0 1px 1px rgba(0,0,0,0.1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          }}>
            {b.type === 'URL' && <ExternalLink size={14} />}
            {b.type === 'PHONE_NUMBER' && <Phone size={14} />}
            {b.text}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Pre-fills a greeting variable ("Hello {{1}}") with the contact's first name. */
function initialValues(template: InboxTemplate, contactName: string | null): Record<string, string> {
  const values: Record<string, string> = {};
  const first = (contactName || '').trim().split(/\s+/)[0] || '';
  if (!first || /\d|@/.test(first)) return values;
  for (const field of template.fields) {
    if (field.part !== 'body') continue;
    const greeting = new RegExp(`(hello|hi|dear|salam|assalam[^\\s]*)\\s*,?\\s*\\{\\{\\s*${field.key}\\s*\\}\\}`, 'i');
    if (greeting.test(template.body)) values[field.id] = first;
  }
  return values;
}

export function TemplatePicker({
  chatName, contactName, windowOpen, loadTemplates, onSend, onClose,
}: {
  chatName: string;
  /** Used to pre-fill "Hello {{1}}". */
  contactName: string | null;
  /** False when only templates can be sent (shown as a note at the top). */
  windowOpen: boolean;
  loadTemplates: (refresh?: boolean) => Promise<InboxTemplate[]>;
  onSend: (template: InboxTemplate, values: Record<string, string>) => Promise<void>;
  onClose: () => void;
}) {
  const [templates, setTemplates] = useState<InboxTemplate[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<InboxTemplate | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const firstFieldRef = useRef<HTMLInputElement | null>(null);

  async function load(refresh = false) {
    setLoading(true);
    setLoadError(null);
    try {
      setTemplates(await loadTemplates(refresh));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || sending) return;
      if (selected) setSelected(null);
      else onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected, sending, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = templates ?? [];
    if (!q) return list;
    return list.filter((t) => `${t.name} ${prettyTemplateName(t.name)} ${t.body}`.toLowerCase().includes(q));
  }, [templates, query]);
  // Candidate-facing utility templates first, then marketing.
  const ready = filtered.filter((t) => t.sendable)
    .sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9));
  const unavailable = filtered.filter((t) => !t.sendable);

  function choose(template: InboxTemplate) {
    if (!template.sendable) return;
    setSelected(template);
    setValues(initialValues(template, contactName));
    setSendError(null);
    window.setTimeout(() => firstFieldRef.current?.focus({ preventScroll: true }), 50);
  }

  const missing = selected ? selected.fields.filter((f) => !(values[f.id] ?? '').trim()) : [];

  async function send() {
    if (!selected || missing.length || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await onSend(selected, values);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : String(err));
      setSending(false);
    }
  }

  const header = (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px',
      paddingTop: 'max(12px, env(safe-area-inset-top))', borderBottom: '1px solid #f0f2f5',
    }}>
      <button
        type="button"
        onClick={() => (selected ? setSelected(null) : onClose())}
        disabled={sending}
        aria-label={selected ? 'Back to templates' : 'Close'}
        style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}
      >
        {selected ? <ArrowLeft size={22} color="#54656f" /> : <X size={22} color="#54656f" />}
      </button>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 15.5, fontWeight: 700, color: '#111b21', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selected ? prettyTemplateName(selected.name) : 'Send a template'}
        </div>
        <div style={{ fontSize: 12, color: '#667781', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          to {chatName}
        </div>
      </div>
      {!selected && (
        <button type="button" onClick={() => load(true)} disabled={loading} aria-label="Reload templates" title="Reload templates"
          style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 6, display: 'flex' }}>
          <RefreshCw size={18} color="#54656f" className={loading ? 'animate-spin' : undefined} />
        </button>
      )}
    </div>
  );

  return (
    <div role="dialog" aria-label="Send a template" style={{
      position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(17,27,33,0.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div className="wa-attach-sheet" style={{
        background: '#fff', width: 'min(560px, 100%)', height: 'min(720px, 100%)', display: 'flex', flexDirection: 'column',
        borderRadius: 16, overflow: 'hidden', boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
      }}>
        {header}

        {!selected ? (
          <>
            {!windowOpen && (
              <div style={{
                margin: '10px 14px 0', padding: '9px 12px', borderRadius: 10, background: '#fff7e6',
                color: '#7c4a03', fontSize: 13, lineHeight: '18px', display: 'flex', gap: 8,
              }}>
                <Clock size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>This chat is outside WhatsApp's 24-hour window, so only an approved template can be sent. Once they reply, you can message freely again.</span>
              </div>
            )}
            <div style={{ padding: '10px 14px 6px' }}>
              <div style={{ position: 'relative' }}>
                <Search size={16} color="#8696a0" style={{ position: 'absolute', left: 12, top: 11 }} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search templates"
                  style={{
                    width: '100%', padding: '8px 12px 8px 36px', borderRadius: 10, border: 'none',
                    background: '#f0f2f5', fontSize: 16, outline: 'none',
                  }}
                />
              </div>
            </div>
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 14px 14px' }}>
              {loading && !templates && <div style={{ padding: 20, textAlign: 'center', color: '#667781', fontSize: 14 }}>Loading templates…</div>}
              {loadError && (
                <div style={{ padding: 12, borderRadius: 10, background: '#fef2f2', color: '#b91c1c', fontSize: 13 }}>
                  {loadError}
                  <button type="button" onClick={() => load(true)} style={{ marginLeft: 8, border: 'none', background: 'none', color: WA_TEAL, fontWeight: 600, cursor: 'pointer' }}>Try again</button>
                </div>
              )}
              {templates && !filtered.length && (
                <div style={{ padding: 20, textAlign: 'center', color: '#667781', fontSize: 14 }}>
                  {query ? 'No template matches that search.' : 'This WhatsApp account has no templates yet.'}
                </div>
              )}
              {ready.length > 0 && <SectionTitle>Ready to send</SectionTitle>}
              {ready.map((t) => <TemplateRow key={t.id} template={t} onChoose={choose} />)}
              {unavailable.length > 0 && <SectionTitle>Not available</SectionTitle>}
              {unavailable.map((t) => <TemplateRow key={t.id} template={t} onChoose={choose} />)}
            </div>
          </>
        ) : (
          <>
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <TemplatePreview template={selected} values={values} />

              {selected.fields.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#3b4a54' }}>Fill in</div>
                  {selected.fields.map((field, i) => (
                    <label key={field.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontSize: 12.5, color: '#54656f', fontWeight: 600 }}>
                        {fieldLabel(field)}
                        {field.part !== 'button' && (
                          <span style={{ fontWeight: 400, color: '#8696a0' }}> · {`{{${field.key}}}`} in the preview</span>
                        )}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'stretch' }}>
                        {field.prefix && (
                          <span style={{
                            padding: '9px 8px', background: '#f0f2f5', border: '1px solid #e5e7eb', borderRight: 'none',
                            borderRadius: '8px 0 0 8px', fontSize: 13, color: '#667781', maxWidth: '55%',
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          }}>{field.prefix}</span>
                        )}
                        <input
                          ref={i === 0 ? firstFieldRef : undefined}
                          value={values[field.id] ?? ''}
                          onChange={(e) => setValues((prev) => ({ ...prev, [field.id]: e.target.value }))}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } }}
                          placeholder={field.example ? `e.g. ${field.example}` : ''}
                          maxLength={1000}
                          style={{
                            flex: 1, minWidth: 0, padding: '9px 12px', border: '1px solid #e5e7eb',
                            borderRadius: field.prefix ? '0 8px 8px 0' : 8, fontSize: 16, outline: 'none',
                          }}
                        />
                      </div>
                    </label>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 13, color: '#667781' }}>This template has nothing to fill in.</div>
              )}

              {selected.category === 'MARKETING' && (
                <div style={{ fontSize: 12.5, color: '#9a3412', background: '#fff7ed', padding: '8px 10px', borderRadius: 8, lineHeight: '17px' }}>
                  Marketing template: Meta charges the marketing rate, and may not deliver it to people who
                  have had too many marketing messages or opted out.
                </div>
              )}
              {sendError && (
                <div style={{ fontSize: 13, color: '#b91c1c', background: '#fef2f2', padding: '8px 10px', borderRadius: 8 }}>{sendError}</div>
              )}
            </div>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
              paddingBottom: 'calc(10px + env(safe-area-inset-bottom))', background: '#f0f2f5',
            }}>
              <div style={{ flex: 1, fontSize: 12.5, color: '#667781' }}>
                {missing.length ? `Fill in ${missing.length === 1 ? '1 field' : `${missing.length} fields`} to send` : 'Ready to send'}
              </div>
              <button
                type="button"
                onClick={send}
                disabled={missing.length > 0 || sending}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '11px 20px', borderRadius: 24, border: 'none',
                  background: missing.length || sending ? '#c4cdd3' : WA_GREEN, color: '#fff', fontWeight: 700, fontSize: 14.5,
                  cursor: missing.length || sending ? 'default' : 'pointer',
                }}
              >
                <Send size={17} /> {sending ? 'Sending…' : 'Send'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 12, fontWeight: 700, color: '#667781', textTransform: 'uppercase', letterSpacing: 0.4, margin: '12px 2px 6px' }}>{children}</div>;
}

function TemplateRow({ template, onChoose }: { template: InboxTemplate; onChoose: (t: InboxTemplate) => void }) {
  const category = CATEGORY_LABEL[template.category];
  const language = LANGUAGE_LABEL[template.language] ?? template.language;
  return (
    <button
      type="button"
      onClick={() => onChoose(template)}
      disabled={!template.sendable}
      style={{
        width: '100%', textAlign: 'left', border: '1px solid #e9edef', borderRadius: 12, background: '#fff',
        padding: '10px 12px', marginBottom: 8, cursor: template.sendable ? 'pointer' : 'default',
        opacity: template.sendable ? 1 : 0.6, display: 'block',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 14.5, fontWeight: 600, color: '#111b21' }}>{prettyTemplateName(template.name)}</span>
        {category && (
          <span style={{ fontSize: 11, fontWeight: 600, color: category.color, background: category.bg, borderRadius: 10, padding: '1px 7px' }}>
            {category.text}
          </span>
        )}
        <span style={{ fontSize: 11.5, color: '#8696a0' }}>{language}</span>
      </div>
      <div style={{
        fontSize: 13, color: '#54656f', marginTop: 3, lineHeight: '18px',
        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
      }}>
        {template.body}
      </div>
      {!template.sendable && template.reason && (
        <div style={{ fontSize: 12, color: '#b45309', marginTop: 4, fontWeight: 600 }}>{template.reason}</div>
      )}
    </button>
  );
}

/** "3h 20m", "45m", "2 days". */
export function formatSpan(ms: number): string {
  const mins = Math.max(1, Math.round(Math.abs(ms) / 60000));
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h${mins % 60 ? ` ${mins % 60}m` : ''}`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1 day' : `${days} days`;
}

/**
 * Above the composer: closed window (only templates can go out), or a reminder when it
 * closes within the next few hours.
 */
export function WindowBanner({
  window: win, now, name, onTemplate, disabled,
}: {
  window: MessagingWindow;
  now: number;
  name: string;
  onTemplate: () => void;
  disabled?: boolean;
}) {
  const expires = win.expiresAt ? Date.parse(win.expiresAt) : NaN;
  const closed = !win.open || (Number.isFinite(expires) && expires <= now);
  if (!closed) {
    const left = expires - now;
    if (!Number.isFinite(left) || left > 3 * 3600_000) return null;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#7c4a03', margin: '0 4px 6px' }}>
        <Clock size={13} />
        <span>Reply window closes in {formatSpan(left)} · then templates only</span>
      </div>
    );
  }
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: '#fff7e6',
      border: '1px solid #fde3b0', borderRadius: 12, padding: '9px 12px', marginBottom: 8,
    }}>
      <Clock size={18} color="#b45309" style={{ flexShrink: 0 }} />
      <div style={{ flex: '1 1 200px', minWidth: 0, fontSize: 13, color: '#7c4a03', lineHeight: '18px' }}>
        {Number.isFinite(expires)
          ? <><b>24-hour window closed</b> {formatSpan(now - expires)} ago.</>
          : <><b>{name} hasn't messaged this number yet.</b></>}
        {' '}WhatsApp only allows an approved template until they reply.
      </div>
      <button
        type="button"
        onClick={onTemplate}
        disabled={disabled}
        style={{
          border: 'none', borderRadius: 18, padding: '8px 14px', background: WA_TEAL, color: '#fff',
          fontWeight: 700, fontSize: 13, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.5 : 1, flexShrink: 0,
        }}
      >
        Send template
      </button>
    </div>
  );
}
