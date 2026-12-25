import type { SessionStorage } from '@kromatv/client';
// On by default. Off, the television leaves every picker at once.

import { reactivePref } from '#tv/shared/settings/store';

export function createCastReceiverPref(storage?: SessionStorage | null) {
  return reactivePref('kroma:cast-receiver', ['on', 'off'] as const, 'on', storage);
}
