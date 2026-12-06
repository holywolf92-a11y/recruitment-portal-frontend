import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

/**
 * "Install app" prompt for falishajobs.com (PWA).
 * - Android / desktop Chrome & Edge: real one-tap install via the browser's install prompt.
 * - iPhone / iPad Safari (no install prompt exists): a short "Share → Add to Home Screen" tip.
 * Hidden when already running as the installed app, and for 7 days after "Not now".
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'falisha-install-dismissed-at';
const DISMISS_DAYS = 7;
const SHOW_DELAY_MS = 2500;

function isInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function recentlyDismissed(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function isIosSafari(): boolean {
  const ua = window.navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  const safari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//i.test(ua);
  return ios && safari;
}

export function InstallAppPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<'hidden' | 'install' | 'ios'>('hidden');

  useEffect(() => {
    if (isInstalled() || recentlyDismissed()) return;

    let timer: number | undefined;
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      timer = window.setTimeout(() => setMode('install'), SHOW_DELAY_MS);
    };
    const onInstalled = () => {
      setMode('hidden');
      setDeferred(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    if (isIosSafari()) timer = window.setTimeout(() => setMode('ios'), SHOW_DELAY_MS);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* private mode: just hide */
    }
    setMode('hidden');
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice.catch(() => null);
    setDeferred(null);
    if (choice?.outcome === 'accepted') setMode('hidden');
    else dismiss();
  };

  if (mode === 'hidden') return null;

  return (
    <div
      role="dialog"
      aria-label="Install the Falisha Manpower Enterprises app"
      className="fixed inset-x-3 bottom-3 z-[1000] mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl sm:bottom-5"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-center gap-3">
        <img src="/icons/icon-192.png" alt="" className="h-12 w-12 flex-none rounded-xl border border-slate-100" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">Install the Falisha Manpower Enterprises app</p>
          {mode === 'install' ? (
            <p className="text-xs text-slate-600">Open it from your home screen in one tap, like WhatsApp.</p>
          ) : (
            <p className="text-xs text-slate-600">
              Tap <Share className="inline h-3.5 w-3.5 align-text-bottom" aria-label="Share" /> then{' '}
              <span className="font-semibold">Add to Home Screen</span>.
            </p>
          )}
        </div>
        {mode === 'install' && (
          <button
            type="button"
            onClick={install}
            className="inline-flex flex-none items-center gap-1.5 rounded-full bg-[#002752] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#003a7a]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Install
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Not now"
          className="flex-none rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default InstallAppPrompt;
