// A launcher publishes the show's id for an episode, never the episode's own.

import { Linking } from 'react-native';

type LauncherLink = { type: 'movie' | 'show'; id: string };

// By hand: React Native's `URL` is partial.
export function linkInUrl(url: string | null): LauncherLink | null {
  if (!url) {
    return null;
  }
  const [, kind, raw] = /^kroma:\/\/(item|show)\/([^/?#]+)/i.exec(url) ?? [];
  if (!kind || !raw) {
    return null;
  }
  const type = kind.toLowerCase() === 'show' ? 'show' : 'movie';
  let id = raw;
  try {
    id = decodeURIComponent(raw) || raw;
  } catch {
    /* keep the raw id */
  }
  return { type, id };
}

export function startLauncherLinks(requestDeepLink: (link: LauncherLink) => void): () => void {
  void Linking.getInitialURL()
    .then((url) => {
      const link = linkInUrl(url);
      if (link) {
        requestDeepLink(link);
      }
    })
    .catch(() => undefined);

  const sub = Linking.addEventListener('url', ({ url }) => {
    const link = linkInUrl(url);
    if (link) {
      requestDeepLink(link);
    }
  });
  return () => sub.remove();
}
