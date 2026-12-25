import type { SessionStorage } from '@kromatv/client';
import { createContext } from 'react';
import { createCastReceiverPref } from '#tv/shared/settings/cast-pref';
import { createCrashReportingPref } from './crash-reporting-pref';
import { createKeyboardLayoutPref } from './keyboard-layout-pref';
import { useOwned } from './owned.hook';
import { createPerfHudPref } from './store';

/** All reactive device choices share their root's hydrated backend. */
export function createDevicePreferences(storage?: SessionStorage | null) {
  return {
    keyboard: createKeyboardLayoutPref(storage),
    perfHud: createPerfHudPref(storage),
    castReceiver: createCastReceiverPref(storage),
    crashReporting: createCrashReportingPref(storage),
  };
}
export type DevicePreferences = ReturnType<typeof createDevicePreferences>;
const Context = createContext<DevicePreferences | null>(null);
export const DevicePreferencesProvider = Context.Provider;
export function useDevicePreferences(): DevicePreferences {
  return useOwned(Context, createDevicePreferences);
}
