import { API_BASE_URL } from './apiClient';

/**
 * Staff WhatsApp alerts (web push) for the Falisha Manpower Enterprises app.
 * The service worker (/sw.js) shows the notification; tapping it opens the chat.
 */

export type StaffAlertsState =
  | 'unsupported' // browser has no push support
  | 'ios-install' // iPhone/iPad: alerts only work from the installed app (Home Screen)
  | 'denied' // blocked in browser / phone settings
  | 'off'
  | 'on';

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

async function api(path: string, token: string, init?: RequestInit) {
  const res = await fetch(`${API_BASE_URL}/staff-push${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export async function getStaffAlertsState(): Promise<StaffAlertsState> {
  if (isIos() && !isStandalone()) return 'ios-install';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

export async function enableStaffAlerts(token: string): Promise<StaffAlertsState> {
  if (isIos() && !isStandalone()) return 'ios-install';
  if (!pushSupported()) return 'unsupported';

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';

  const config = await api('/config', token, { method: 'GET' });
  if (!config?.enabled || !config?.publicKey) throw new Error('Alerts are not set up on the server yet');

  const reg = await getRegistration();
  if (!reg) throw new Error('Could not start the app service on this device');
  await navigator.serviceWorker.ready;

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.publicKey) as unknown as BufferSource,
    });
  }
  await api('/subscribe', token, { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON() }) });
  await api('/test', token, { method: 'POST' }).catch(() => undefined);
  return 'on';
}

export async function disableStaffAlerts(token: string): Promise<StaffAlertsState> {
  const reg = await getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api('/unsubscribe', token, { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => undefined);
    await sub.unsubscribe().catch(() => undefined);
  }
  return 'off';
}
