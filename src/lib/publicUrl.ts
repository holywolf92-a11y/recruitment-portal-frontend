export const CANONICAL_FRONTEND_URL = 'https://falishajobs.com';

const LEGACY_FRONTEND_HOSTS = [
  'falishajobs.up.railway.app',
  'falishamanpower.up.railway.app',
  'recruitment-portal-frontend-production.up.railway.app',
  'exquisite-surprise-production.up.railway.app',
  'falishamanpower.com',
];

export function getFrontendBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    // Links copied while using an old Railway address still go out as falishajobs.com.
    return normalizeFrontendUrl(window.location.origin);
  }

  return CANONICAL_FRONTEND_URL;
}

export function normalizeFrontendUrl(url?: string | null): string {
  const normalized = (url || '').trim().replace(/\/$/, '');

  if (!normalized) {
    return CANONICAL_FRONTEND_URL;
  }

  if (LEGACY_FRONTEND_HOSTS.some((host) => normalized.includes(host))) {
    return CANONICAL_FRONTEND_URL;
  }

  return normalized;
}

export function getPublicApplicationLink(): string {
  return `${getFrontendBaseUrl()}/apply`;
}