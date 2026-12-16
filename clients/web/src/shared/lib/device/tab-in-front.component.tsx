import type { PageInFrontProps } from '@kromatv/app';
import { useSyncExternalStore } from 'react';

function onVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

const tabShown = () => document.visibilityState !== 'hidden';

/** Draws its children told whether the tab is the one being looked at. */
export function TabInFront({ children }: Readonly<PageInFrontProps>) {
  return children(useSyncExternalStore(onVisibility, tabShown, () => true));
}
