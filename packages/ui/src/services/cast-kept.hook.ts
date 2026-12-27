import { DeviceId } from '@kromatv/client';
import type { CastReceiver } from '@kromatv/client/cast';
import { ItemId } from '@kromatv/client/media';
import { isGoogleCastRowId } from '@kromatv/core';
import { useEffect, useMemo } from 'react';
import { z } from 'zod';
import { type DeviceStore, useDeviceStore } from '#ui/lib/device/device-store';

const KeptCast = z.object({ receiverId: DeviceId, itemId: ItemId.nullable() });

/** The TV a device drives, and the title it put there when it is a Google Cast one. */
export type KeptCast = z.infer<typeof KeptCast>;

/** What survives the app being closed about the TV this device drives. */
export interface CastMemory {
  read: () => KeptCast | null;
  write: (kept: KeptCast | null) => void;
}

const FORGETFUL: CastMemory = { read: () => null, write: () => undefined };

function readKept(raw: string | null): KeptCast | null {
  try {
    return KeptCast.safeParse(JSON.parse(raw ?? 'null')).data ?? null;
  } catch {
    return null;
  }
}

function memoryIn(store: DeviceStore, userId: string): CastMemory {
  const key = `kroma:cast:${userId}`;
  return {
    read: () => readKept(store.getItem(key)),
    write: (kept) => (kept ? store.setItem(key, JSON.stringify(kept)) : store.removeItem(key)),
  };
}

/** The memory of the account `userId` on this device. Nobody's keeps nothing. */
export function useCastMemory(userId: string | null): CastMemory {
  const store = useDeviceStore();
  return useMemo(() => (store && userId ? memoryIn(store, userId) : FORGETFUL), [store, userId]);
}

/** Keeps `driven` until another TV is driven or none is. */
export function useCastKept(
  memory: CastMemory,
  { receiverId, itemId }: { receiverId: DeviceId | null; itemId: ItemId | null },
): void {
  useEffect(() => {
    if (!receiverId) {
      return undefined;
    }
    memory.write({ receiverId, itemId });
    return () => memory.write(null);
  }, [memory, receiverId, itemId]);
}

interface Roster {
  receivers: CastReceiver[];
  activeId: DeviceId | null;
  select: (receiverId: DeviceId) => void;
}

/** Drives again, once the first list is in, the KROMA TV this device drove before
 *  the app was closed, unless it has stopped playing since. */
export function useKromaTvTakenBack(
  memory: CastMemory,
  { receivers, activeId, select }: Roster,
): void {
  useEffect(() => {
    const kept = activeId ? null : memory.read();
    if (!kept || receivers.length === 0 || isGoogleCastRowId(kept.receiverId)) {
      return;
    }
    if (receivers.some((row) => row.id === kept.receiverId && row.nowPlaying)) {
      select(kept.receiverId);
    } else {
      memory.write(null);
    }
  }, [memory, receivers, activeId, select]);
}
