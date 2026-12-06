import { useEffect, useRef, useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
import { disableStaffAlerts, enableStaffAlerts, getStaffAlertsState, type StaffAlertsState } from '../lib/staffAlerts';

/**
 * "Alerts" bell in the WhatsApp Inbox header: turns phone/desktop notifications for new
 * WhatsApp messages on or off for this device.
 */

const MESSAGES: Record<StaffAlertsState, string> = {
  on: 'Alerts are on for this device. New WhatsApp messages will pop up even when the app is closed.',
  off: 'Turn on alerts to get new WhatsApp messages on this device, even when the app is closed.',
  denied: 'Notifications are blocked for falishajobs.com. Allow them in the browser or phone settings, then try again.',
  'ios-install': 'On iPhone, first install the app: tap Share, then Add to Home Screen. Open Falisha Manpower Enterprises from the Home Screen and turn alerts on there.',
  unsupported: 'This browser cannot show alerts. Use Chrome or Edge, or install the Falisha Manpower Enterprises app.',
};

export function StaffAlertsButton({ accessToken }: { accessToken: string | null | undefined }) {
  const [state, setState] = useState<StaffAlertsState | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    getStaffAlertsState()
      .then((s) => alive && setState(s))
      .catch(() => alive && setState('unsupported'));
    return () => {
      alive = false;
      if (noteTimer.current) window.clearTimeout(noteTimer.current);
    };
  }, []);

  const flash = (text: string) => {
    setNote(text);
    if (noteTimer.current) window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 7000);
  };

  const onClick = async () => {
    if (busy || !state) return;
    if (state !== 'on' && state !== 'off') {
      flash(MESSAGES[state]);
      return;
    }
    if (!accessToken) {
      flash('Please sign in again, then turn alerts on.');
      return;
    }
    setBusy(true);
    try {
      const next = state === 'on' ? await disableStaffAlerts(accessToken) : await enableStaffAlerts(accessToken);
      setState(next);
      flash(next === 'off' && state === 'on' ? 'Alerts turned off for this device.' : MESSAGES[next]);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not change alerts on this device.');
    } finally {
      setBusy(false);
    }
  };

  if (!state) return null;
  const on = state === 'on';
  const Icon = on ? BellRing : state === 'off' ? Bell : BellOff;

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        title={MESSAGES[state]}
        aria-label={on ? 'Turn off WhatsApp alerts on this device' : 'Turn on WhatsApp alerts on this device'}
        style={{
          height: 34, borderRadius: 8, padding: '0 10px',
          background: on ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.15)',
          border: 'none', cursor: busy ? 'wait' : 'pointer', color: '#fff',
          display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600,
        }}
      >
        <Icon size={15} color="#fff" />
        <span>{busy ? '…' : on ? 'Alerts on' : 'Alerts'}</span>
      </button>
      {note && (
        <div
          role="status"
          style={{
            position: 'absolute', right: 0, top: 40, zIndex: 50, width: 260,
            background: '#111827', color: '#fff', fontSize: 12, lineHeight: 1.45,
            padding: '10px 12px', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
          }}
        >
          {note}
        </div>
      )}
    </div>
  );
}

export default StaffAlertsButton;
