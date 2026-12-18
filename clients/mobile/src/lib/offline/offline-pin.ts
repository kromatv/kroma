import * as SecureStore from 'expo-secure-store';
import { z } from 'zod';
import type { OfflineOwner } from './account-folder';

/** What the phone can say about a PIN with the server out of reach. */
export type PinVerdict = 'match' | 'mismatch' | 'unknown';

const KeptPin = z.object({ pin: z.string(), misses: z.number().int().nonnegative() });
type KeptPin = z.infer<typeof KeptPin>;

const MAX_MISSES = 5;

const keyOf = (owner: OfflineOwner) =>
  `kroma.mobile.offlinepin.${owner.serverUrl}.${owner.userId}`.replaceAll(/[^A-Za-z0-9._-]/g, '_');

async function read(owner: OfflineOwner): Promise<KeptPin | null> {
  try {
    const raw = await SecureStore.getItemAsync(keyOf(owner));
    const parsed = KeptPin.safeParse(JSON.parse(raw ?? 'null'));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function write(owner: OfflineOwner, kept: KeptPin): Promise<void> {
  await SecureStore.setItemAsync(keyOf(owner), JSON.stringify(kept)).catch(() => undefined);
}

/** Keeps a PIN the server just accepted, so the profile opens with the server
 *  out of reach. */
export async function keepOfflinePin(owner: OfflineOwner, pin: string): Promise<void> {
  await write(owner, { pin, misses: 0 });
}

/** True when the phone holds a PIN for this profile. */
export async function knowsOfflinePin(owner: OfflineOwner): Promise<boolean> {
  return (await read(owner)) !== null;
}

/** Checks `pin` against the kept one. Five misses in a row forget it, so the
 *  rest of the guessing goes through the server, which locks the profile. */
export async function checkOfflinePin(owner: OfflineOwner, pin: string): Promise<PinVerdict> {
  const kept = await read(owner);
  if (!kept) {
    return 'unknown';
  }
  if (kept.pin === pin) {
    await (kept.misses === 0 ? Promise.resolve() : write(owner, { pin, misses: 0 }));
    return 'match';
  }
  const misses = kept.misses + 1;
  await (misses < MAX_MISSES ? write(owner, { pin: kept.pin, misses }) : forgetOfflinePin(owner));
  return 'mismatch';
}

/** Drops the kept PIN, when the profile leaves the phone. */
export async function forgetOfflinePin(owner: OfflineOwner): Promise<void> {
  await SecureStore.deleteItemAsync(keyOf(owner)).catch(() => undefined);
}
