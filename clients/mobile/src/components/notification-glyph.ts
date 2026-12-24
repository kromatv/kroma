import type { NotificationEvent } from '@kromatv/client/notifications';
import type { IconName } from '@kromatv/ui/kit';

// The palette's `danger` is a signal red meant for fills; as a 20pt outline on
// a near-black screen it goes muddy, so its lit step carries the glyph.
const DANGER_INK = 'dangerHover';

const EVENT_GLYPH: Record<string, { name: IconName; color: string }> = {
  'request.submitted': { name: 'inbox', color: 'accentText' },
  'request.approved': { name: 'circle-check', color: 'success' },
  'request.denied': { name: 'circle-x', color: DANGER_INK },
  'request.available': { name: 'sparkles', color: 'accentText' },
  'media.added': { name: 'player-play-filled', color: 'info' },
  'media.episode': { name: 'device-tv', color: 'info' },
  'together.invited': { name: 'users-group', color: 'accentText' },
  'report.submitted': { name: 'flag-3', color: 'hdr' },
  'report.resolved': { name: 'circle-check', color: 'success' },
  'report.dismissed': { name: 'circle-minus', color: 'textMuted' },
  'download.imported': { name: 'download', color: 'h265' },
  'download.failed': { name: 'alert-triangle', color: DANGER_INK },
  'download.ready': { name: 'download', color: 'accentText' },
  'system.job.failed': { name: 'server-bolt', color: DANGER_INK },
  'system.disk.low': { name: 'database', color: 'accentText' },
  'system.join.requested': { name: 'user-plus', color: 'accentText' },
  'system.test': { name: 'bell-ringing', color: 'accentText' },
  custom: { name: 'sparkles', color: 'textMuted' },
};

/** The icon that stands for `event`, a bell for one this phone does not know. */
export function eventGlyph(event: NotificationEvent): { name: IconName; color: string } {
  return EVENT_GLYPH[event] ?? { name: 'bell', color: 'textMuted' };
}
