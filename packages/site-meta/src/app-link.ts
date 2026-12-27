import { site } from './site-meta.ts';

const CARRIER = `${site.openUrl}/#`;
const PAGE = /^(https?:\/\/)?(?![a-z][a-z\d+.-]*:\/\/)([^/\\].*)$/i;

/**
 * The link that opens `page`, an address on any KROMA server, in the KROMA app.
 *
 * iOS and Android open an app only for domains named when it was built, which a
 * self-hosted server's never is. So the link is on KROMA's own domain and
 * carries the server's page after the `#`, which a browser never sends.
 */
export function appLink(page: string): string {
  return `${CARRIER}${page.replace(/^https:\/\//i, '')}`;
}

/**
 * The server's page an app link stands for, or `null` when the link is not one.
 * Anyone can write such a link: show the page's host before going there.
 */
export function pageBehind(link: string): URL | null {
  const carried = link.toLowerCase().startsWith(CARRIER) ? link.slice(CARRIER.length) : '';
  const [, scheme = 'https://', rest = ''] = PAGE.exec(carried) ?? [];
  return withoutCredentials(scheme + rest);
}

function withoutCredentials(address: string): URL | null {
  try {
    const url = new URL(address);
    return url.username || url.password ? null : url;
  } catch {
    return null;
  }
}
