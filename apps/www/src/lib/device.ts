import { wantsMotion } from '#site/lib/wants-motion';

const ENOUGH = 2;

/** What the page has found out about the device it is on. */
export interface Device {
  /** The most milliseconds that a frame takes when nothing is wrong. */
  usual: number;
  /** Whether it has a graphics card. Nobody has looked yet when it is left out. */
  hasCard?: boolean;
  /** How many scenes it was too slow for. */
  tooSlowFor: number;
}

export const THIS_DEVICE: Device = { usual: 24, tooSlowFor: 0 };

function hasCard(): boolean {
  const gl = document
    .createElement('canvas')
    .getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
}

/** Whether something that moves can be drawn live: there is a graphics card, it was not too slow
 *  for what was drawn before, and the reader did not ask for less motion. */
export function drawsMotion(device = THIS_DEVICE): boolean {
  if (!wantsMotion() || device.tooSlowFor >= ENOUGH) {
    return false;
  }
  device.hasCard ??= hasCard();
  return device.hasCard;
}
