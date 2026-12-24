import { useSyncExternalStore } from 'react';
import { listen } from './listen';

const onVisibility = (onChange: () => void) => listen(document, 'visibilitychange', onChange);

const tabShown = () => document.visibilityState !== 'hidden';

/** Whether the tab is the one being looked at, kept live. */
export function useTabShown(): boolean {
  return useSyncExternalStore(onVisibility, tabShown, () => true);
}
