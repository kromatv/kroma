import { pageBehind, site } from '@kromatv/site-meta';
import { useSyncExternalStore } from 'react';

const listen = (changed: () => void) => {
  addEventListener('hashchange', changed);
  return () => removeEventListener('hashchange', changed);
};

/** The server's page this link leads to, or `null` when the link names none. */
export function usePage(): URL | null {
  const hash = useSyncExternalStore(listen, () => location.hash);
  return pageBehind(`${site.openUrl}/${hash}`);
}
