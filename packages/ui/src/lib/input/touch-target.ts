import type { Insets } from 'react-native';
import { fingersDrive } from './input-kind';

/** The smallest box a finger hits reliably, in points: Apple's 44 x 44. */
export const TOUCH_TARGET = 44;

const FINGERS = fingersDrive();

/** The hit slop that grows a `width` x `height` box to a finger's target, or
 *  undefined where it already is one or no finger drives the device. */
export function fingerReach(width: number, height: number): Insets | undefined {
  if (!FINGERS) {
    return undefined;
  }
  const across = Math.max(0, Math.ceil((TOUCH_TARGET - width) / 2));
  const down = Math.max(0, Math.ceil((TOUCH_TARGET - height) / 2));
  if (across === 0 && down === 0) {
    return undefined;
  }
  return { top: down, bottom: down, left: across, right: across };
}

/** Whether a finger drives this device, so a control measures itself against
 *  {@link TOUCH_TARGET}. */
export function measuresReach(): boolean {
  return FINGERS;
}
