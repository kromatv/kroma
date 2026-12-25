import { Linking } from 'react-native';
import { SiriSearch } from '../../modules/siri-search';

// By hand: React Native's `URL` is partial.
function searchInUrl(url: string | null): string | null {
  if (!url) {
    return null;
  }
  const query = /^kroma:\/\/search\/?\?(.*)$/i.exec(url)?.[1];
  if (!query) {
    return null;
  }
  for (const pair of query.split('&')) {
    const [key, value = ''] = pair.split('=');
    if (key !== 'q') {
      continue;
    }
    try {
      return decodeURIComponent(value.replaceAll('+', ' '));
    } catch {
      return value;
    }
  }
  return null;
}

/** Start forwarding Siri's media requests (and search links) to the app.
 * Returns a cleanup function. */
export function startSiriSearch(requestSearch: (query: string) => void): () => void {
  // Siri launches the app for an intent, before any JavaScript runs.
  const pending = SiriSearch?.takePendingQuery();
  if (pending) {
    requestSearch(pending);
  }
  void Linking.getInitialURL()
    .then((url) => {
      const q = searchInUrl(url);
      if (q) {
        requestSearch(q);
      }
    })
    .catch(() => undefined);

  const subs = [
    SiriSearch?.addListener('query', ({ text }) => requestSearch(text)),
    Linking.addEventListener('url', ({ url }) => {
      const q = searchInUrl(url);
      if (q) {
        requestSearch(q);
      }
    }),
  ];
  return () => {
    for (const sub of subs) {
      sub?.remove();
    }
  };
}

export { searchInUrl as parseSearchUrl };
