import { useRouterState } from '@tanstack/react-router';
import { deLocalizeUrl, getLocale, locales, localizeUrl } from '#site/paraglide/runtime';

// `strategy: ['url']` in vite.config: a prerendered page has one language per URL.

export type Lang = (typeof locales)[number];

export { baseLocale as defaultLocale } from '#site/paraglide/runtime';
export { getLocale, locales };

// Paraglide's helpers parse absolute URLs; only the pathname is read back.
const ORIGIN = 'https://kroma.tv';

/** Strip the locale prefix to the canonical path: `/fr/blog` → `/blog`. */
export function canonicalPath(pathname: string): string {
  return deLocalizeUrl(new URL(pathname, ORIGIN)).pathname || '/';
}

/** Add a locale's prefix to a canonical path: `('/blog', 'fr')` → `/fr/blog`. The
 *  base locale stays unprefixed. */
export function localizePath(path: string, lang: Lang): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  const localized = localizeUrl(new URL(clean, ORIGIN), { locale: lang }).pathname || '/';
  // Cloudflare's `drop-trailing-slash` (wrangler.jsonc) redirects `/fr/download/`, and a canonical
  // URL must not point at a redirect.
  if (localized === '/' || !localized.endsWith('/')) {
    return localized;
  }
  return localized.slice(0, -1);
}

/** The active locale, from Paraglide's own resolver, NOT the router's
 *  pathname: the router is locale-blind, so `s.location.pathname` reads
 *  `/download` even on `/fr/download`. Needs no subscription because a locale
 *  change is a full document load - see the language switcher. */
export function useLang(): Lang {
  return getLocale();
}

/** The current pathname without its locale prefix, for the language switcher:
 *  it has to swap the prefix while keeping the reader on the same page. */
export function useCanonicalPath(): string {
  return useRouterState({ select: (s) => canonicalPath(s.location.pathname) });
}
