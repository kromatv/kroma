import type { DeviceId } from '@kromatv/client';
import type { CastReceiver } from '@kromatv/client/cast';
import { isGoogleCastReceiver } from '@kromatv/core';
import { castPicker } from './cast-picker.component';

/** The screen a cast press plays on: when Google Cast is the only choice, its
 *  row at once, so the press reaches the browser's own chooser; otherwise the
 *  one the person picks, `null` for this device, `undefined` when dismissed. */
export function chooseScreen(receivers: CastReceiver[]): Promise<DeviceId | null | undefined> {
  const only = receivers.length === 1 ? receivers[0] : undefined;
  return only && isGoogleCastReceiver(only) ? Promise.resolve(only.id) : castPicker();
}
