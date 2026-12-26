import { useSyncExternalStore } from 'react';

function onTurn(turned: () => void): () => void {
  document.addEventListener('visibilitychange', turned);
  return () => document.removeEventListener('visibilitychange', turned);
}

/** Whether the page can be seen: a tab that opens behind another one cannot. */
export const usePageShown = (): boolean =>
  useSyncExternalStore(
    onTurn,
    () => !document.hidden,
    () => false,
  );
