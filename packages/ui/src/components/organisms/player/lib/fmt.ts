import type { TimeFormat } from '@kromatv/client/accounts';
import { clamp01 } from '#ui/components/atoms/progress';
import { formatTime } from '#ui/lib/language/intl';

const FRENCH = /^fr(?:[-_]|$)/i;

function frenchClock(at: Date): string {
  return `${at.getHours()}h${at.getMinutes().toString().padStart(2, '0')}`;
}

/**
 * Wall-clock time the current playback will finish, given the remaining
 * milliseconds (§1, "fin à 22h38"), written the way the reader's language
 * writes a time: `22h38` in French, `10:38 PM` in English, `22:38` in German.
 * French too when no locale is given. `timeFormat` is the clock the reader
 * chose, over their language's own. Empty string when the runtime is unknown.
 */
export function endsAtClock(
  remainingMs: number | null | undefined,
  locale = 'fr',
  timeFormat: TimeFormat | null = null,
): string {
  if (!remainingMs || remainingMs <= 0) {
    return '';
  }
  const at = Date.now() + remainingMs;
  if (FRENCH.test(locale) && timeFormat !== '12h') {
    return frenchClock(new Date(at));
  }
  return formatTime({ locale, timeFormat }, at) ?? '';
}

/** The kit's one clamp (the progress atom's), re-exported for the chrome. */
export { clamp01 };

/** Percentage (0–100) of `value` within `total`, clamped and safe when total=0. */
export function pct(value: number, total: number): number {
  return total > 0 ? clamp01(value / total) * 100 : 0;
}

/** Slider position [0,1] → level [0,max]. The rail is linear in the level a
 *  viewer reads (50% sits halfway to 100%); the platform applies the loudness
 *  curve when it drives the audio (see the web's useVolumeBoost). `max` is the
 *  controller's `volumeMax`, 1 without a boost. */
export function sliderToVolume(position: number, max = 1): number {
  return clamp01(position) * max;
}

/** Level [0,max] → slider position [0,1] (inverse of {@link sliderToVolume}). */
export function volumeToSlider(volume: number, max = 1): number {
  return clamp01(volume / max);
}

/** One 5% step of level, clamped to [0,max]. */
export function volumeStep(volume: number, dir: -1 | 1, max = 1): number {
  return Math.max(0, Math.min(max, Math.round((volume + dir * 0.05) * 100) / 100));
}
