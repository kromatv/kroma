import type { QualityId, SizeLimit, Sizes } from './rules-schemas';
import { typedNumber } from './typed-number';

export type SizeTable = 'movie' | 'episode';
export type SizeField = 'min' | 'preferred' | 'max';

export const SIZE_TABLES: readonly SizeTable[] = ['movie', 'episode'];
export const SIZE_FIELDS: readonly SizeField[] = ['min', 'preferred', 'max'];

/** The field that holds how long a table's titles usually run, in minutes. */
export const RUNTIME_OF = {
  movie: 'movieRuntime',
  episode: 'episodeRuntime',
} as const satisfies Record<SizeTable, string>;

export interface SizesDraft {
  cells: Readonly<Record<string, string>>;
  movieRuntime: string;
  episodeRuntime: string;
}

export function cellKey(table: SizeTable, quality: QualityId, field: SizeField): string {
  return `${table}.${quality}.${field}`;
}

/** What was typed in a cell, blank for one the draft does not hold. */
export function typedIn(draft: SizesDraft, key: string): string {
  return draft.cells[key] ?? '';
}

const PLACES = 10;

function text(value: number | null | undefined): string {
  return value == null ? '' : String(Math.round(value * PLACES) / PLACES);
}

const NO_LIMIT: Omit<SizeLimit, 'quality'> = { min: 0 };

export function draftOfSizes(sizes: Sizes, qualities: readonly QualityId[]): SizesDraft {
  const cells: Record<string, string> = {};
  for (const table of SIZE_TABLES) {
    for (const quality of qualities) {
      const limit = sizes[table].find((row) => row.quality === quality) ?? NO_LIMIT;
      for (const field of SIZE_FIELDS) {
        cells[cellKey(table, quality, field)] = text(limit[field]);
      }
    }
  }
  return {
    cells,
    movieRuntime: String(sizes.movieRuntime),
    episodeRuntime: String(sizes.episodeRuntime),
  };
}

export function setCell(draft: SizesDraft, key: string, value: string): SizesDraft {
  return { ...draft, cells: { ...draft.cells, [key]: value } };
}

function isUnreadable(typed: string): boolean {
  const value = typedNumber(typed);
  return value !== null && !(Number.isFinite(value) && value >= 0);
}

function read(typed: string): number | null {
  return isUnreadable(typed) ? null : typedNumber(typed);
}

type Range = ReturnType<typeof rangeOf>;

function rangeOf(draft: SizesDraft, table: SizeTable, quality: QualityId) {
  const held = (field: SizeField) => read(typedIn(draft, cellKey(table, quality, field)));
  return { min: held('min') ?? 0, preferred: held('preferred'), max: held('max') };
}

/** What a draft cannot be sent with: one limit of a quality, or the length of a
 *  table's titles when `limit` is left out. */
export interface BadCell {
  key: string;
  table: SizeTable;
  limit?: { quality: QualityId; field: SizeField };
}

/** The first cell that holds something unreadable or a range out of order;
 *  `null` when the draft is sound. */
export function badCell(draft: SizesDraft, qualities: readonly QualityId[]): BadCell | null {
  const endless = SIZE_TABLES.find((table) => (read(draft[RUNTIME_OF[table]]) ?? 0) < 1);
  if (endless) {
    return { key: RUNTIME_OF[endless], table: endless };
  }
  const limits = SIZE_TABLES.flatMap((table) =>
    qualities.map((quality) => badLimit(draft, table, quality)),
  );
  return limits.find((bad) => bad !== null) ?? null;
}

function badLimit(draft: SizesDraft, table: SizeTable, quality: QualityId): BadCell | null {
  const field =
    SIZE_FIELDS.find((one) => isUnreadable(typedIn(draft, cellKey(table, quality, one)))) ??
    outOfOrder(rangeOf(draft, table, quality));
  return field && { key: cellKey(table, quality, field), table, limit: { quality, field } };
}

function outOfOrder({ min, preferred, max }: Range): SizeField | null {
  const ceiling = max ?? Number.POSITIVE_INFINITY;
  if (min > ceiling) {
    return 'max';
  }
  const wanted = preferred ?? min;
  return wanted < min || wanted > ceiling ? 'preferred' : null;
}

const MEGABYTE = 1_048_576;

/** What the ceiling comes to at the runtime beside it, in bytes, so a limit per
 *  minute can be read as the file it allows. Null while either box is empty or
 *  unreadable. The megabyte is the server's, which counts it as 1024 KiB. */
export function limitBytes(draft: SizesDraft, table: SizeTable, quality: QualityId): number | null {
  const minutes = read(draft[RUNTIME_OF[table]]) ?? 0;
  const max = rangeOf(draft, table, quality).max ?? 0;
  return minutes < 1 || max === 0 ? null : max * minutes * MEGABYTE;
}

/** The payload for `PUT /acquisition/sizes`. Call it on a draft `badCell`
 *  cleared, which is where unreadable text is caught. */
export function toSizes(draft: SizesDraft, qualities: readonly QualityId[]): Sizes {
  const limits = (table: SizeTable) =>
    qualities.map((quality) => ({ quality, ...rangeOf(draft, table, quality) }));
  return {
    movie: limits('movie'),
    episode: limits('episode'),
    movieRuntime: read(draft.movieRuntime) ?? 1,
    episodeRuntime: read(draft.episodeRuntime) ?? 1,
  };
}
