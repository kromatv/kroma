import type { Translate } from '@kromatv/i18n';
import { decimal } from './intl-numbers';
import type { Language } from './language';
import { twoDigits } from './two-digits';

/** A scrub-bar timecode, `1:04:07` or `4:07`, with no leading hours under one
 *  hour. Digits only, so no locale. */
export function formatTimecode(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${twoDigits(m)}:${twoDigits(s)}` : `${m}:${twoDigits(s)}`;
}

/** {@link formatTimecode} fed milliseconds, which is what the APIs return. */
export function formatTimecodeMs(ms: number): string {
  return formatTimecode((ms || 0) / 1000);
}

/** Hours with one decimal for a chart axis, the unit from the catalog: `14,3 h`. */
export function formatHours(language: Language, ms: number): string {
  return language.t('format.hours', { hours: decimal(language, (ms || 0) / 3_600_000, 1) });
}

/** Watch time from milliseconds, to the minute: `4 h 29 min` / `65 min`. */
export function formatDuration(t: Translate, ms: number): string {
  const total = Math.round((ms || 0) / 60000);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return hours > 0
    ? t('format.durationHours', { hours, minutes: twoDigits(minutes) })
    : t('format.durationMinutes', { minutes });
}

/** How long the server has been up, at the coarsest useful scale:
 *  `18 j 04 h` / `4 h 12 min` / `8 min`. */
export function formatUptime(t: Translate, seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) {
    return t('format.uptimeDays', { days, hours: twoDigits(hours) });
  }
  if (hours > 0) {
    return t('format.uptimeHours', { hours, minutes: twoDigits(minutes) });
  }
  return t('format.uptimeMinutes', { minutes });
}
