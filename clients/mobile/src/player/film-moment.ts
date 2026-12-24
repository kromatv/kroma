import type { MediaItem } from '@kromatv/client/media';

/** What the markers of a film say of its second `sec`: when the intro it is in
 * ends, null outside of one, and whether the credits roll. */
export function filmMoment({ markers }: Pick<MediaItem, 'markers'>, sec: number) {
  const ms = sec * 1000;
  const begun = (markers ?? []).filter(({ startMs }) => ms >= startMs);
  const intro = begun.find(({ kind, endMs }) => kind === 'intro' && ms < endMs);
  return {
    introEndSec: intro ? intro.endMs / 1000 : null,
    inCredits: begun.some(({ kind }) => kind === 'credits'),
  };
}
