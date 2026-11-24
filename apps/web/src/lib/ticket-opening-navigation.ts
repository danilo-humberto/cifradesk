'use client';

import { usePathname, useSearchParams } from 'next/navigation';

export function ticketReturnPath(value: string | null) {
  if (!value?.startsWith('/')) return '/requests';
  const base = 'https://cifradesk.invalid';
  try {
    const url = new URL(value, base);
    const workspacePage = /^\/(?:admin|departments|notifications|settings|requests(?:\/[a-f\d-]{36})?)?$/i;
    if (url.origin === base && workspacePage.test(url.pathname)) return url.pathname + url.search + url.hash;
  } catch { /* A malformed return address uses the requests list. */ }
  return '/requests';
}

export function useTicketOpeningHref() {
  const pathname = usePathname();
  const search = useSearchParams();
  if (pathname === '/requests/new') return '/requests/new' + (search.size ? '?' + search.toString() : '');
  const from = pathname + (search.size ? '?' + search.toString() : '');
  return '/requests/new?returnTo=' + encodeURIComponent(from);
}
