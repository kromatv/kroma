import { site } from '@kromatv/site-meta';

/** What the reader holds, which decides how the app is asked for. */
export type Device = 'apple' | 'android' | 'computer';

/** An iPad calls itself a Mac, and only the number of fingers it reads gives it away. */
export function deviceOf({
  userAgent,
  maxTouchPoints,
}: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): Device {
  if (userAgent.includes('Android')) {
    return 'android';
  }
  const tablet = userAgent.includes('Macintosh') && maxTouchPoints > 1;
  return tablet || /iPhone|iPad|iPod/.test(userAgent) ? 'apple' : 'computer';
}

/** The address that hands `page` to the app. Android goes to the download page by itself where the app is missing. */
export function appAddress(page: URL, device: Exclude<Device, 'computer'>): string {
  const route = `open?${new URLSearchParams({ page: page.href })}`;
  const missing = encodeURIComponent(site.links.download);
  return device === 'android'
    ? `intent://${route}#Intent;scheme=kroma;package=tv.kroma.app;S.browser_fallback_url=${missing};end`
    : `kroma://${route}`;
}
