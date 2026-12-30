import type { DeviceStore } from '@kromatv/ui/device-store';
import * as Network from 'expo-network';
import { z } from 'zod';

const SPEEDS = 'kroma.downloads.speeds';

const Speeds = z.partialRecord(z.string(), z.number().positive()).catch({});

function speeds(store: DeviceStore | null) {
  try {
    return Speeds.parse(JSON.parse(store?.getItem(SPEEDS) ?? '{}'));
  } catch {
    return {};
  }
}

const networkKind = () =>
  Network.getNetworkStateAsync().then(
    ({ type }) => type ?? null,
    () => null,
  );

/** Bytes a second of the last title this phone downloaded as it is over the kind
 * of network it is on now, or null when there was none. */
export async function lineSpeed(store: DeviceStore | null): Promise<number | null> {
  const kind = await networkKind();
  return kind ? (speeds(store)[kind] ?? null) : null;
}

/** Remembers `speed` for the kind of network the phone is on. */
export async function keepLineSpeed(store: DeviceStore | null, speed: number): Promise<void> {
  const kind = await networkKind();
  if (kind) {
    store?.setItem(SPEEDS, JSON.stringify({ ...speeds(store), [kind]: speed }));
  }
}
