/**
 * Pieces of the WhatsApp inbox composer: attach menu, attachment preview, voice recorder,
 * emoji picker and the upload helper. The server (send-media) has the final say on file
 * types; the checks here only give staff an early, clear message.
 */
import { useEffect, useRef, useState } from 'react';
import { Camera, FileText, Image as ImageIcon, LayoutTemplate, Music, Send, Video, X } from 'lucide-react';

export const MAX_FILE_BYTES = 100 * 1024 * 1024;
const MB = 1024 * 1024;
const WA_GREEN = '#25D366';
const WA_TEAL = '#008069';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / MB).toFixed(bytes < 10 * MB ? 1 : 0)} MB`;
}

// ─── What a file will be sent as ────────────────────────────────────────────

export type SendKind = 'image' | 'video' | 'audio' | 'document';
export type FilePlan = { kind: SendKind; note?: string; error?: string };

const DOC_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv']);
export const UNSUPPORTED_FILE =
  "WhatsApp can't send this type of file. Send photos, videos, audio, PDF, Word, Excel, PowerPoint or text files.";

function extensionOf(name: string): string {
  const match = /\.([a-z0-9]{1,5})$/i.exec(name || '');
  return match ? match[1].toLowerCase() : '';
}

export function planForFile(file: File): FilePlan {
  const type = (file.type || '').toLowerCase();
  const ext = extensionOf(file.name);
  if (file.size > MAX_FILE_BYTES) return { kind: 'document', error: 'Too large: WhatsApp allows files up to 100 MB.' };
  if (type.startsWith('image/')) return { kind: 'image' };
  if (type.startsWith('video/')) {
    const playable = (type === 'video/mp4' || type === 'video/3gpp') && file.size <= 16 * MB;
    return { kind: 'video', note: playable ? undefined : 'Will be converted for WhatsApp (videos can be up to 16 MB).' };
  }
  if (type.startsWith('audio/')) return { kind: 'audio' };
  if (DOC_EXTENSIONS.has(ext)) return { kind: 'document' };
  return { kind: 'document', error: UNSUPPORTED_FILE };
}

/**
 * WhatsApp shows JPEG/PNG photos up to 5 MB. Phone photos are often bigger (or HEIC/WebP),
 * so shrink and convert them here, the way WhatsApp itself does.
 */
export async function prepareImage(file: File): Promise<File> {
  const type = (file.type || '').toLowerCase();
  const smallEnough = file.size <= 1.5 * MB;
  if ((type === 'image/jpeg' || type === 'image/png') && smallEnough) return file;

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode'));
      el.src = url;
    });
    const maxSide = 2048;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && (type === 'image/jpeg' || type === 'image/png') && file.size <= 5 * MB) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff'; // transparent PNG/WebP → white, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) return file;
    const base = (file.name || 'photo').replace(/\.[^.]*$/, '') || 'photo';
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return file; // the server explains if WhatsApp can't take it
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ─── Upload with progress ────────────────────────────────────────────────────

/** POSTs a form with upload progress (fetch can't report upload progress). */
export function uploadWithProgress(opts: {
  url: string;
  form: FormData;
  headers: Record<string, string>;
  onProgress?: (fraction: number) => void;
}): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', opts.url);
    for (const [k, v] of Object.entries(opts.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && opts.onProgress) opts.onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      let body: any = null;
      try { body = JSON.parse(xhr.responseText); } catch { body = null; }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(body?.error || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error('Network error: check the connection and try again.'));
    xhr.send(opts.form);
  });
}

// ─── Voice recorder ──────────────────────────────────────────────────────────

const RECORDER_TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'];

export function voiceRecordingSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as any).MediaRecorder !== 'undefined'
    && !!navigator.mediaDevices?.getUserMedia;
}

/** Tap to record, tap to send (or cancel). Produces a File; the server converts it to a voice note. */
export function useVoiceRecorder(maxSeconds = 600) {
  const [state, setState] = useState<'idle' | 'starting' | 'recording'>('idle');
  const [seconds, setSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const stopResolveRef = useRef<((file: File | null) => void) | null>(null);
  const discardRef = useRef(false);

  function cleanup() {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setState('idle');
    setSeconds(0);
  }

  useEffect(() => () => {
    discardRef.current = true;
    try { recorderRef.current?.stop(); } catch { /* already stopped */ }
    cleanup();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function start(): Promise<void> {
    if (state !== 'idle') return;
    setState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const mimeType = RECORDER_TYPES.find((t) => (window as any).MediaRecorder.isTypeSupported?.(t)) || '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      discardRef.current = false;
      recorder.ondataavailable = (e) => { if (e.data?.size) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        const type = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        const file = discardRef.current || blob.size === 0
          ? null
          : new File([blob], `voice-note.${ext}`, { type: type.split(';')[0], lastModified: Date.now() });
        stopResolveRef.current?.(file);
        stopResolveRef.current = null;
        cleanup();
      };
      recorder.start(1000);
      const startedAt = Date.now();
      setSeconds(0);
      setState('recording');
      timerRef.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - startedAt) / 1000);
        setSeconds(s);
        if (s >= maxSeconds) { try { recorder.stop(); } catch { /* ignore */ } }
      }, 250);
    } catch (err) {
      cleanup();
      const name = (err as any)?.name;
      throw new Error(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Microphone is blocked. Allow microphone access for this site in your browser settings, then try again.'
          : name === 'NotFoundError'
            ? 'No microphone found on this device.'
            : 'Could not start recording.',
      );
    }
  }

  /** Stops and returns the recording (null if it was empty). */
  function stop(): Promise<File | null> {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') return Promise.resolve(null);
    return new Promise((resolve) => {
      stopResolveRef.current = resolve;
      discardRef.current = false;
      recorder.stop();
    });
  }

  function cancel() {
    const recorder = recorderRef.current;
    discardRef.current = true;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    else cleanup();
  }

  return { state, seconds, start, stop, cancel };
}

export function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ─── Emoji picker ────────────────────────────────────────────────────────────

const EMOJI_GROUPS: Array<{ label: string; icon: string; emojis: string }> = [
  { label: 'Smileys', icon: '😀', emojis: '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😋 😛 😜 🤪 🤨 🧐 🤓 😎 🥳 😏 😒 😞 😔 😟 😕 🙁 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤯 😳 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 😶 😐 😑 😬 🙄 😯 😮 😲 🥱 😴 😪 😵 🤐 🥴 🤢 🤧 😷 🤒 🤕' },
  { label: 'Hands', icon: '👍', emojis: '👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 👋 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💪 🫡 🫶' },
  { label: 'Symbols', icon: '❤️', emojis: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💕 💞 💖 ✅ ☑️ ✔️ ❌ ❗ ❓ ⚠️ 🔔 📌 ⭐ 🌟 ✨ 🔥 💯 🎉 🎊 🎁 🏆 🥇 👀 💡 🆕 🆗 🔜' },
  { label: 'Work & travel', icon: '💼', emojis: '💼 📄 📑 📎 🖊️ 📝 📋 📅 📆 ⏰ ⌛ 📞 📱 💻 🖨️ ✉️ 📧 🏢 🏥 🏗️ 🛠️ 🔧 ⚙️ 🚗 🚌 ✈️ 🛫 🛬 🧳 🛂 🏨 🌍 🕋 🕌 💰 💵 🪪' },
  { label: 'Flags', icon: '🇵🇰', emojis: '🇵🇰 🇸🇦 🇦🇪 🇶🇦 🇴🇲 🇰🇼 🇧🇭 🇬🇧 🇹🇷 🇵🇱 🇷🇴 🇩🇪 🇮🇹 🇲🇾 🇯🇵 🇺🇸 🇨🇦 🇦🇺' },
];
const RECENT_KEY = 'waRecentEmoji';

function recentEmojis(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((e) => typeof e === 'string').slice(0, 16) : [];
  } catch {
    return [];
  }
}

export function EmojiPicker({ onPick, onClose }: { onPick: (emoji: string) => void; onClose: () => void }) {
  const [recent] = useState(recentEmojis);
  const [group, setGroup] = useState(recent.length ? -1 : 0);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const pick = (emoji: string) => {
    try {
      const next = [emoji, ...recentEmojis().filter((e) => e !== emoji)].slice(0, 16);
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch { /* private mode */ }
    onPick(emoji);
  };

  const list = group === -1 ? recent : EMOJI_GROUPS[group].emojis.split(' ');
  return (
    <div ref={ref} role="dialog" aria-label="Emoji" style={{
      position: 'absolute', bottom: 'calc(100% + 6px)', left: 8, zIndex: 30,
      width: 'min(340px, calc(100vw - 16px))', background: '#fff', borderRadius: 14,
      boxShadow: '0 6px 24px rgba(0,0,0,0.18)', overflow: 'hidden',
    }}>
      <div style={{ display: 'flex', gap: 2, padding: '6px 6px 0', borderBottom: '1px solid #f0f2f5' }}>
        {recent.length > 0 && (
          <GroupTab active={group === -1} onClick={() => setGroup(-1)} label="Recent">🕘</GroupTab>
        )}
        {EMOJI_GROUPS.map((g, i) => (
          <GroupTab key={g.label} active={group === i} onClick={() => setGroup(i)} label={g.label}>{g.icon}</GroupTab>
        ))}
      </div>
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 2, padding: 6,
        maxHeight: 220, overflowY: 'auto',
      }}>
        {list.map((emoji) => (
          <button key={emoji} type="button" onClick={() => pick(emoji)} aria-label={emoji}
            style={{ fontSize: 24, lineHeight: '36px', height: 38, border: 'none', background: 'none', cursor: 'pointer', borderRadius: 8 }}>
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

function GroupTab({ active, onClick, label, children }: {
  active: boolean; onClick: () => void; label: string; children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} style={{
      flex: 1, fontSize: 18, padding: '4px 0 6px', border: 'none', background: 'none', cursor: 'pointer',
      borderBottom: `2px solid ${active ? WA_TEAL : 'transparent'}`, opacity: active ? 1 : 0.6,
    }}>{children}</button>
  );
}

// ─── Attach menu ─────────────────────────────────────────────────────────────

export type AttachSource = 'camera' | 'gallery' | 'document' | 'template';

export function AttachMenu({ onChoose, onClose }: { onChoose: (source: AttachSource) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const items: Array<{ source: AttachSource; label: string; color: string; icon: React.ReactNode }> = [
    { source: 'document', label: 'Document', color: '#7f66ff', icon: <FileText size={22} color="#fff" /> },
    { source: 'camera', label: 'Camera', color: '#ff2e74', icon: <Camera size={22} color="#fff" /> },
    { source: 'gallery', label: 'Photos & videos', color: '#007bfc', icon: <ImageIcon size={22} color="#fff" /> },
    { source: 'template', label: 'Template', color: '#02a698', icon: <LayoutTemplate size={22} color="#fff" /> },
  ];
  return (
    <div ref={ref} role="menu" aria-label="Attach" style={{
      position: 'absolute', bottom: 'calc(100% + 6px)', left: 8, zIndex: 30,
      background: '#fff', borderRadius: 14, boxShadow: '0 6px 24px rgba(0,0,0,0.18)',
      padding: '10px 6px', display: 'flex', gap: 4,
    }}>
      {items.map((item) => (
        <button key={item.source} type="button" role="menuitem" onClick={() => onChoose(item.source)} style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, width: 80,
          border: 'none', background: 'none', cursor: 'pointer', padding: '4px 2px',
        }}>
          <span style={{
            width: 52, height: 52, borderRadius: '50%', background: item.color,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>{item.icon}</span>
          <span style={{ fontSize: 12.5, color: '#3b4a54', fontWeight: 500, textAlign: 'center' }}>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

// ─── Attachment preview (before sending) ─────────────────────────────────────

function FilePreview({ file, large }: { file: File; large: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const plan = planForFile(file);
  useEffect(() => {
    if (plan.kind !== 'image' && plan.kind !== 'video') return;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  if (plan.kind === 'image' && url) {
    return <img src={url} alt={file.name} style={{
      display: 'block', maxWidth: '100%', maxHeight: large ? '46vh' : 96, borderRadius: 8, objectFit: 'contain',
      margin: large ? '0 auto' : undefined, background: '#f0f2f5',
    }} />;
  }
  if (plan.kind === 'video' && url) {
    // eslint-disable-next-line jsx-a11y/media-has-caption
    return <video src={url} controls={large} playsInline preload="metadata" style={{
      display: 'block', maxWidth: '100%', maxHeight: large ? '46vh' : 96, borderRadius: 8, background: '#000',
      margin: large ? '0 auto' : undefined,
    }} />;
  }
  const Icon = plan.kind === 'audio' ? Music : plan.kind === 'video' ? Video : FileText;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: '#f0f2f5', borderRadius: 10 }}>
      <Icon size={28} color={WA_TEAL} style={{ flexShrink: 0 }} />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#111b21', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {file.name || 'File'}
        </div>
        <div style={{ fontSize: 12, color: '#667781' }}>{formatBytes(file.size)}</div>
      </div>
    </div>
  );
}

export function AttachmentPreview({
  files, chatName, caption, onCaption, onRemove, onCancel, onSend,
}: {
  files: File[];
  chatName: string;
  caption: string;
  onCaption: (value: string) => void;
  onRemove: (index: number) => void;
  onCancel: () => void;
  onSend: () => void;
}) {
  const plans = files.map(planForFile);
  const sendable = plans.filter((p) => !p.error).length;
  const captionAllowed = plans.some((p) => !p.error && p.kind !== 'audio');
  const single = files.length === 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div role="dialog" aria-label="Send files" style={{
      position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(17,27,33,0.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div className="wa-attach-sheet" style={{
        background: '#fff', width: 'min(520px, 100%)', maxHeight: '100%', display: 'flex', flexDirection: 'column',
        borderRadius: 16, overflow: 'hidden', boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px',
          paddingTop: 'max(12px, env(safe-area-inset-top))', borderBottom: '1px solid #f0f2f5',
        }}>
          <button type="button" onClick={onCancel} aria-label="Cancel" style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 4 }}>
            <X size={22} color="#54656f" />
          </button>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15.5, fontWeight: 700, color: '#111b21' }}>
              {single ? 'Send file' : `Send ${files.length} files`}
            </div>
            <div style={{ fontSize: 12, color: '#667781', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              to {chatName}
            </div>
          </div>
        </div>

        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {files.map((file, i) => (
            <div key={`${file.name}-${i}`} style={{ position: 'relative' }}>
              <FilePreview file={file} large={single} />
              {!single && (
                <button type="button" onClick={() => onRemove(i)} aria-label={`Remove ${file.name}`} style={{
                  position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: '50%',
                  border: 'none', background: 'rgba(17,27,33,0.65)', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}><X size={15} color="#fff" /></button>
              )}
              {plans[i].error && <div style={{ fontSize: 12.5, color: '#b91c1c', marginTop: 4 }}>{plans[i].error}</div>}
              {!plans[i].error && plans[i].note && <div style={{ fontSize: 12, color: '#667781', marginTop: 4 }}>{plans[i].note}</div>}
            </div>
          ))}
        </div>

        <div style={{
          display: 'flex', alignItems: 'flex-end', gap: 8, padding: '10px 12px',
          paddingBottom: 'calc(10px + env(safe-area-inset-bottom))', background: '#f0f2f5',
        }}>
          {captionAllowed ? (
            <textarea
              value={caption}
              onChange={(e) => onCaption(e.target.value)}
              placeholder={single ? 'Add a caption' : 'Add a caption (goes with the first file)'}
              rows={1}
              maxLength={1024}
              style={{
                flex: 1, minWidth: 0, resize: 'none', padding: '10px 14px', borderRadius: 20, border: 'none',
                background: '#fff', fontSize: 16, lineHeight: '22px', maxHeight: 110, outline: 'none', fontFamily: 'inherit',
              }}
            />
          ) : <div style={{ flex: 1 }} />}
          <button type="button" onClick={onSend} disabled={!sendable} aria-label="Send" style={{
            width: 48, height: 48, borderRadius: '50%', border: 'none', flexShrink: 0,
            background: sendable ? WA_GREEN : '#c4cdd3', cursor: sendable ? 'pointer' : 'default',
            display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative',
          }}>
            <Send size={20} color="#fff" />
            {files.length > 1 && sendable > 0 && (
              <span style={{
                position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10,
                background: WA_TEAL, color: '#fff', fontSize: 11, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px',
              }}>{sendable}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
