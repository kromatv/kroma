import { vi } from 'vitest';

/** Puts the app on the phone's screen, or out of it. */
export function appIs(seen: 'visible' | 'hidden'): void {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(seen);
  document.dispatchEvent(new Event('visibilitychange'));
}
