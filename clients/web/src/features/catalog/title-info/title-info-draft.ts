import type { TitleEdit } from '@kromatv/client/media';

/** Names a form holds for a list: null while the list follows the `.nfo` file
 * or the provider. */
export type Names = readonly string[] | null;

/** A title's hand-written fields as a form holds them: plain text, the year or
 * the full release date in one field, the runtime in minutes, and the genres,
 * the directors, the studios, the countries and the tags as names. */
export interface TitleDraft {
  title: string;
  originalTitle: string;
  sortTitle: string;
  tagline: string;
  overview: string;
  released: string;
  runtime: string;
  genres: Names;
  directors: Names;
  studios: Names;
  countries: Names;
  tags: Names;
  originalLanguage: string;
  contentRating: string;
}

const shown = (text: string | null) => text ?? '';

/** A title's hand-written fields but the people of its cast and its crew. */
export type PlainEdit = Omit<TitleEdit, 'cast' | 'crew'>;

/** The form's text for what was written about a title. */
export function draftOf(edit: PlainEdit): TitleDraft {
  return {
    title: shown(edit.title),
    originalTitle: shown(edit.originalTitle),
    sortTitle: shown(edit.sortTitle),
    tagline: shown(edit.tagline),
    overview: shown(edit.overview),
    released: edit.released ?? (edit.year === null ? '' : String(edit.year)),
    runtime: edit.runtime === null ? '' : String(edit.runtime),
    genres: edit.genres,
    directors: edit.directors,
    studios: edit.studios,
    countries: edit.countries,
    tags: edit.tags,
    originalLanguage: shown(edit.originalLanguage),
    contentRating: shown(edit.contentRating),
  };
}

const kept = (text: string) => text.trim() || null;

function listOf(names: Names): string[] | null {
  const trimmed = (names ?? []).map((name) => name.trim()).filter(Boolean);
  return trimmed.length > 0 ? trimmed : null;
}

function dateOf(text: string): Pick<TitleEdit, 'year' | 'released'> {
  const date = text.trim();
  if (date === '') {
    return { year: null, released: null };
  }
  if (/^\d{1,4}$/.test(date)) {
    return { year: Number.parseInt(date, 10), released: null };
  }
  return { year: null, released: date };
}

const minutesOf = (text: string) => Number.parseInt(text, 10) || null;

/** The edit a form asks for, with each field left empty handed back to the
 * provider. A full date goes as the release date, and the server
 * takes the year from it. */
export function editOf(draft: TitleDraft): PlainEdit {
  return {
    title: kept(draft.title),
    originalTitle: kept(draft.originalTitle),
    sortTitle: kept(draft.sortTitle),
    tagline: kept(draft.tagline),
    overview: kept(draft.overview),
    ...dateOf(draft.released),
    runtime: minutesOf(draft.runtime),
    genres: listOf(draft.genres),
    directors: listOf(draft.directors),
    studios: listOf(draft.studios),
    countries: listOf(draft.countries),
    tags: listOf(draft.tags),
    originalLanguage: kept(draft.originalLanguage),
    contentRating: kept(draft.contentRating),
  };
}

/** The names a list field shows: those the form holds, else those the page
 * shows, unless the page shows names that were written and then reset, which
 * the provider's own replace only once saved. */
export function namesShown(
  held: Names,
  { page, wasWritten }: Readonly<{ page: readonly string[]; wasWritten: boolean }>,
) {
  if (held !== null) {
    return held;
  }
  return wasWritten ? [] : page;
}
