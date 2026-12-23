import { onTestFinished } from 'vitest';
import { type Device, THIS_DEVICE } from '#site/lib/device';

const GOOD: Device = { usual: 24, hasCard: true, tooSlowFor: 0 };

/** Puts the page on a device with a graphics card, that was never too slow, until the test is
 *  over. What is given is otherwise. */
export function deviceByHand(otherwise: Partial<Device> = GOOD): Device {
  const before = { hasCard: undefined, ...THIS_DEVICE };
  Object.assign(THIS_DEVICE, GOOD, otherwise);
  onTestFinished(() => {
    Object.assign(THIS_DEVICE, before);
  });
  return THIS_DEVICE;
}
