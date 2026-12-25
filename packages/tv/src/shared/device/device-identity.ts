// Kept, so a television that starts again is the same one in every picker. Not a credential: the
// roster ties the id to the account that first announced it.

import { DeviceId, type SessionStorage } from '@kromatv/client';
import { readDeviceValue, writeDeviceValue } from '#tv/shared/settings/device-pref';

// Named for the cast roster and kept, so an installed television keeps its identity.
const KEY = 'kroma:cast-receiver-id';

function mint(): DeviceId {
  // Older webviews and Hermes have no `randomUUID`.
  const suffix =
    globalThis.crypto?.randomUUID?.() ??
    Array.from({ length: 4 }, () =>
      Math.floor(Math.random() * 0x100000000)
        .toString(16)
        .padStart(8, '0'),
    ).join('');
  return DeviceId.parse(`tv-${suffix}`);
}

/** One root's stable identity, read lazily after its device storage is ready. */
export function createDeviceIdentity(storage?: SessionStorage | null) {
  let cached: DeviceId | null = null;
  return function deviceId(): DeviceId {
    if (cached) {
      return cached;
    }
    const stored = readDeviceValue(KEY, storage);
    const kept = DeviceId.safeParse(stored);
    const id = kept.success ? kept.data : mint();
    if (id !== stored) {
      writeDeviceValue(KEY, id, storage);
    }
    cached = id;
    return id;
  };
}
export type DeviceIdentity = ReturnType<typeof createDeviceIdentity>;
