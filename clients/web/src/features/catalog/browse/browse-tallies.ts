import { collectGenres, collectLanguages, type Spoken } from '@kromatv/core';
import { oncePerList } from '#web/shared/lib/once-per-list';

/** The genres a catalogue holds, the most common first. */
export const genresOf = oncePerList(collectGenres);

/** The languages its titles are heard and read in, the most common first. */
export const languagesOf = oncePerList((titles: readonly Spoken[]) => ({
  audio: collectLanguages(titles, 'audio'),
  subtitles: collectLanguages(titles, 'subtitles'),
}));
