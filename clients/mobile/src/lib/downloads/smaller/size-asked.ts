import type { DeviceStore } from '@kromatv/ui/device-store';
import { isTurnedOn } from '../../device-switch';

/** The device setting that asks which version to take before each download. */
export const ASKS_SIZE = 'kroma.downloads.asksSize';

/** Whether a press on download asks which version to take. */
export const asksSize = (store: DeviceStore | null): boolean => isTurnedOn(store, ASKS_SIZE);
