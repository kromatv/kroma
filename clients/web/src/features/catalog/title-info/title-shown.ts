/** What a title's page shows before anything is written by hand: the text read
 * beside its files or fetched from TMDB. The dialog that changes a title's text
 * shows it where nothing was written. */
export interface TitleShown {
  title: string;
  originalTitle: string | null;
  tagline: string | null;
  year: number | null;
  overview: string | null;
  genres: readonly string[];
  directors: readonly Readonly<{ name: string; profileUrl?: string | null }>[];
  cast: readonly Readonly<{
    name: string;
    character?: string | null;
    profileUrl?: string | null;
  }>[];
  crew: readonly Readonly<{ name: string; job: string; profileUrl?: string | null }>[];
  studios: readonly string[];
  countries: readonly string[];
  tags: readonly string[];
  originalLanguage: string | null;
  runtimeMin: number | null;
  ageRating: Readonly<{ label: string }> | null;
}

/** A title whose page has nothing to show yet. */
export const NOTHING_SHOWN: TitleShown = {
  title: '',
  originalTitle: null,
  tagline: null,
  year: null,
  overview: null,
  genres: [],
  directors: [],
  cast: [],
  crew: [],
  studios: [],
  countries: [],
  tags: [],
  originalLanguage: null,
  runtimeMin: null,
  ageRating: null,
};
