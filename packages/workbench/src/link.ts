import { Linking } from 'react-native';

// `openURL` takes any scheme: `javascript:` runs in a webview and `file:` reads the disk.
const WEB_LINK = /^https?:\/\//i;

/** Opens `href` in the platform's browser. A URL that is not http(s) opens
 * nothing at all. */
function openWebLink(href: string): void {
  if (!WEB_LINK.test(href)) {
    return;
  }
  Linking.openURL(href).catch(() => undefined);
}

type LinkTarget = 'tree' | 'blob' | 'commit';

const SHA = /^[0-9a-f]{7,40}$/i;

function withoutTrailingSlash(url: string): string {
  return url.endsWith('/') ? withoutTrailingSlash(url.slice(0, -1)) : url;
}

interface Permalink {
  target: LinkTarget;
  rev: string | null;
  path?: string;
}

/**
 * A permalink into `repository`, pinned to `rev`.
 *
 * Null unless the build names both a remote and a real sha: an unpinned link
 * points at whatever the default branch has drifted to, which is not the code
 * being read. A dirty tree still links, at the commit its edits sit on.
 */
function permalink(repository: string | null, { target, rev, path }: Permalink): string | null {
  const pinned = repository !== null && rev !== null && SHA.test(rev);
  const named = target === 'commit' || Boolean(path);
  if (!pinned || !named) {
    return null;
  }
  const url = [withoutTrailingSlash(repository), target, rev, path].filter(Boolean).join('/');
  return WEB_LINK.test(url) ? url : null;
}

export { openWebLink, permalink, WEB_LINK };
