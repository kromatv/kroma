import { isTizenRuntime, isWebOsRuntime } from '@kromatv/core';

/** Whether the page's `<video>` plays a few percent faster or slower with the
 * pitch kept. A browser does. A Samsung or LG television hands the element to its
 * own player, which mutes or refuses any rate but 1, so neither is trusted with
 * one (`docs/reference/tv-playback-rate.md`). */
export function htmlChangesRate(): boolean {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  return !isWebOsRuntime(ua) && !isTizenRuntime(ua);
}
