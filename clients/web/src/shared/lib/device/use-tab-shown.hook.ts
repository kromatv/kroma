import { useSyncExternalStore } from 'react';

function onVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

const tabShown = () => document.visibilityState !== 'hidden';

/** Whether the tab is the one being looked at, kept live. */
export function useTabShown(): boolean {
  return useSyncExternalStore(onVisibility, tabShown, () => true);
}
