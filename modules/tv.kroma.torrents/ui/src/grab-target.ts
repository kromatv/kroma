import type { GrabKind, ReleaseSource } from './release-source';

/** The title a grab is for. The numbers stay as the person types them. */
export interface GrabTarget {
  kind: GrabKind;
  tmdbId: number | null;
  title: string;
  year: string;
  season: string;
  episode: string;
}

export const UNSETTLED_TARGET: GrabTarget = {
  kind: 'movie',
  tmdbId: null,
  title: '',
  year: '',
  season: '',
  episode: '',
};

/** What a field shows for a number, empty while there is none. */
export const textOf = (value: number | null | undefined) => (value == null ? '' : String(value));

/** What a field holds as a number, or null while it is empty. */
export const numberIn = (text: string) => (text ? Number.parseInt(text, 10) : null);

/** The target a release names by itself, before a title is picked for it. */
export function targetNamedBy(source: ReleaseSource): GrabTarget {
  return {
    kind: source.kind,
    tmdbId: null,
    title: source.title,
    year: textOf(source.year),
    season: textOf(source.season),
    episode: textOf(source.episodes?.[0]),
  };
}

/** The season and the episode a target covers: a film has neither, and a
 *  season has no episode, whatever is still typed in the fields. */
export function numbersOf({
  kind,
  season,
  episode,
}: Pick<GrabTarget, 'kind' | 'season' | 'episode'>) {
  return {
    season: kind === 'movie' ? null : numberIn(season),
    episode: kind === 'episode' ? numberIn(episode) : null,
  };
}
