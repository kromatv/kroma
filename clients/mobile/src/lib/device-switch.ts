import type { DeviceStore } from '@kromatv/ui/device-store';

/** Whether the setting of this phone kept under `key` is on. It is off until it is turned on. */
export function isTurnedOn(store: DeviceStore | null, key: string): boolean {
  return store?.getItem(key) === '1';
}
