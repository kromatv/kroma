import { useSyncExternalStore } from 'react';
import {
  type DeviceId,
  deviceFromHash,
  FAMILIES,
  type FamilyId,
  familyOf,
} from '#site/lib/download-devices';
import { guessDevice } from '#site/lib/platform';

const CHANGED = 'kroma:download-device';

const EVENTS = ['popstate', 'hashchange', CHANGED] as const;

const FIRST: DeviceId = 'samsung';

const subscribe = (notify: () => void) => {
  EVENTS.forEach((event) => globalThis.addEventListener(event, notify));
  return () => EVENTS.forEach((event) => globalThis.removeEventListener(event, notify));
};

const ownDevice = () => guessDevice(navigator) ?? FIRST;

const deviceNow = (): DeviceId => deviceFromHash(globalThis.location.hash) ?? ownDevice();

const deviceAtFirst = (): DeviceId => FIRST;

const choose = (device: DeviceId) => {
  const url = new URL(globalThis.location.href);
  url.hash = device;
  globalThis.history.replaceState(globalThis.history.state, '', url);
  globalThis.dispatchEvent(new Event(CHANGED));
};

const chooseFamily = (family: FamilyId) => {
  const own = ownDevice();
  choose(familyOf(own) === family ? own : FAMILIES[family][0]);
};

/**
 * Which device the page shows: the one its address names, `/download#lg`, or
 * the reader's own.
 */
export function useDeviceChoice() {
  const device = useSyncExternalStore(subscribe, deviceNow, deviceAtFirst);
  return { device, family: familyOf(device), choose, chooseFamily };
}
