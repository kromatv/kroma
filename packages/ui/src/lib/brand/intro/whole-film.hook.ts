import { useState } from 'react';
import { type DeviceStore, useDeviceStore } from '#ui/lib/device/device-store';

const PLAYED = 'kroma:film-played';

/** The whole film plays once in each of these: a day, by the clock of the device. */
const stretch = () => new Date().toDateString();

function isDue(store: DeviceStore | null): boolean {
  try {
    return store?.getItem(PLAYED) !== stretch();
  } catch {
    return true;
  }
}

function keep(store: DeviceStore | null): void {
  try {
    store?.setItem(PLAYED, stretch());
  } catch {}
}

/** Whether this opening of the app plays the whole film, and how to keep that it did. */
export function useWholeFilm({ asked }: { asked?: boolean }) {
  const store = useDeviceStore();
  const [isFirst] = useState(() => isDue(store));
  return { isWhole: asked ?? isFirst, keep: () => keep(store) };
}
