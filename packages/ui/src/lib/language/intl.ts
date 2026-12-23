// Locale-aware rendering of values, next door to i18n.ts which renders
// messages. What `Intl` cannot write, a unit symbol or a separator on an engine
// without it, is the language's own and comes from its catalogs.

export { formatClock, formatElapsed, formatStamp } from './intl-dates';
export {
  formatDuration,
  formatHours,
  formatTimecode,
  formatTimecodeMs,
  formatUptime,
} from './intl-durations';
export { decimal, formatBytes, formatCount, formatGigabytes, formatMbps } from './intl-numbers';
export type { Language } from './language';
