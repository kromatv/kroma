import { describe, expect, it } from 'vitest';
import type { QualityId, Sizes } from './rules-schemas';
import {
  badCell,
  cellKey,
  draftOfSizes,
  limitBytes,
  type SizeField,
  type SizesDraft,
  setCell,
  toSizes,
  typedIn,
} from './sizes-draft';

const QUALITIES: QualityId[] = ['webdl-1080p', 'remux-2160p'];

function sizes(): Sizes {
  return {
    movie: [{ quality: 'webdl-1080p', min: 2, preferred: 20, max: 40 }],
    episode: [{ quality: 'remux-2160p', min: 1, preferred: null, max: null }],
    movieRuntime: 110,
    episodeRuntime: 45,
  };
}

const badKey = (draft: SizesDraft) => badCell(draft, QUALITIES)?.key;

function badAfter(field: SizeField, value: string): string | undefined {
  const key = cellKey('movie', 'webdl-1080p', field);
  return badKey(setCell(draftOfSizes(sizes(), QUALITIES), key, value));
}

describe('draftOfSizes', () => {
  it('gives every quality a row, whether the server sent one or not', () => {
    const draft = draftOfSizes(sizes(), QUALITIES);

    expect(draft.cells[cellKey('movie', 'webdl-1080p', 'preferred')]).toBe('20');
    expect(draft.cells[cellKey('movie', 'remux-2160p', 'min')]).toBe('0');
    expect(draft.cells[cellKey('movie', 'remux-2160p', 'max')]).toBe('');
  });

  it('shows an absent limit as a blank cell, which is no limit', () => {
    const draft = draftOfSizes(sizes(), QUALITIES);

    expect(draft.cells[cellKey('episode', 'remux-2160p', 'max')]).toBe('');
    expect(draft.episodeRuntime).toBe('45');
  });
});

describe('typedIn', () => {
  it('is blank for a cell the draft does not hold', () => {
    const draft = setCell(draftOfSizes(sizes(), QUALITIES), 'held', '7');

    expect(typedIn(draft, 'held')).toBe('7');
    expect(typedIn(draft, 'elsewhere')).toBe('');
  });
});

describe('a size shown in a cell', () => {
  it('is rounded to a tenth', () => {
    const fine = { ...sizes(), movie: [{ quality: QUALITIES[0] ?? 'unknown', min: 17.26 }] };

    const draft = draftOfSizes(fine, QUALITIES);

    expect(draft.cells[cellKey('movie', 'webdl-1080p', 'min')]).toBe('17.3');
  });
});

describe('badCell, at the edges of a range', () => {
  it.each([
    ['min', '20'],
    ['preferred', '2'],
    ['preferred', '40'],
    ['max', '20'],
    ['min', '0'],
  ] as const)('takes a %s of %s, which touches the next one', (field, value) => {
    expect(badAfter(field, value)).toBeUndefined();
  });

  it.each([
    ['min', '-1', 'min'],
    ['min', 'Infinity', 'min'],
    ['min', '21', 'preferred'],
    ['min', '41', 'max'],
    ['preferred', '1', 'preferred'],
    ['max', '19', 'preferred'],
    ['max', '0', 'max'],
    ['preferred', '0', 'preferred'],
  ] as const)('refuses a %s of %s', (field, value, blamed) => {
    expect(badAfter(field, value)).toBe(cellKey('movie', 'webdl-1080p', blamed));
  });

  it('takes a range of one size, with nothing preferred', () => {
    const one = { ...sizes(), movie: [{ quality: QUALITIES[0] ?? 'unknown', min: 5, max: 5 }] };

    expect(badCell(draftOfSizes(one, QUALITIES), QUALITIES)).toBeNull();
  });

  it('blames the length of the films before any size', () => {
    const draft = { ...draftOfSizes(sizes(), QUALITIES), movieRuntime: '1', episodeRuntime: '0.5' };

    expect(badKey(draft)).toBe('episodeRuntime');
  });
});

describe('badCell', () => {
  it('says which table, quality and limit it is', () => {
    const key = cellKey('episode', 'remux-2160p', 'max');
    const draft = setCell(draftOfSizes(sizes(), QUALITIES), key, 'big');

    expect(badCell(draft, QUALITIES)).toEqual({
      key,
      table: 'episode',
      limit: { quality: 'remux-2160p', field: 'max' },
    });
  });

  it('says whose length it is', () => {
    const draft = { ...draftOfSizes(sizes(), QUALITIES), episodeRuntime: '0' };

    expect(badCell(draft, QUALITIES)).toEqual({ key: 'episodeRuntime', table: 'episode' });
  });

  it('passes a draft read straight off the server', () => {
    expect(badCell(draftOfSizes(sizes(), QUALITIES), QUALITIES)).toBeNull();
  });

  it('names a cell holding something that is not a size', () => {
    const key = cellKey('movie', 'webdl-1080p', 'min');

    const typo = setCell(draftOfSizes(sizes(), QUALITIES), key, 'deux');

    expect(badKey(typo)).toBe(key);
  });

  it('names the ceiling of a range that runs backwards', () => {
    const low = setCell(
      draftOfSizes(sizes(), QUALITIES),
      cellKey('movie', 'webdl-1080p', 'max'),
      '1',
    );

    expect(badKey(low)).toBe(cellKey('movie', 'webdl-1080p', 'max'));
  });

  it('names a preferred size outside the range it sits in', () => {
    const key = cellKey('movie', 'webdl-1080p', 'preferred');

    const outside = setCell(draftOfSizes(sizes(), QUALITIES), key, '90');

    expect(badKey(outside)).toBe(key);
  });

  it('refuses a runtime of zero, which no size could be divided by', () => {
    const none = setCell(draftOfSizes(sizes(), QUALITIES), 'ignored', '');

    expect(badKey({ ...none, movieRuntime: '0' })).toBe('movieRuntime');
    expect(badKey({ ...none, episodeRuntime: '' })).toBe('episodeRuntime');
  });
});

describe('toSizes', () => {
  it('sends a row per quality, a blank cell as no limit', () => {
    const payload = toSizes(draftOfSizes(sizes(), QUALITIES), QUALITIES);

    expect(payload.movie).toEqual([
      { quality: 'webdl-1080p', min: 2, preferred: 20, max: 40 },
      { quality: 'remux-2160p', min: 0, preferred: null, max: null },
    ]);
    expect(payload.movieRuntime).toBe(110);
  });

  it('reads a length or a floor nobody can read as the least there is', () => {
    const draft = { cells: {}, movieRuntime: 'x', episodeRuntime: '' };

    const payload = toSizes(draft, ['webdl-1080p']);

    const free = [{ quality: 'webdl-1080p', min: 0, preferred: null, max: null }];
    expect(payload).toEqual({ movie: free, episode: free, movieRuntime: 1, episodeRuntime: 1 });
  });

  it('sends a length of zero as it was typed, which is for badCell to refuse', () => {
    const draft = { cells: {}, movieRuntime: '0', episodeRuntime: '0' };

    const payload = toSizes(draft, []);

    expect(payload).toMatchObject({ movieRuntime: 0, episodeRuntime: 0 });
  });

  it('carries an edited cell through', () => {
    const edited = setCell(
      draftOfSizes(sizes(), QUALITIES),
      cellKey('episode', 'remux-2160p', 'max'),
      '120',
    );

    const row = toSizes(edited, QUALITIES).episode.find((one) => one.quality === 'remux-2160p');

    expect(row).toEqual({ quality: 'remux-2160p', min: 1, preferred: null, max: 120 });
  });
});

describe('limitBytes', () => {
  it('reads a ceiling per minute as the file a full runtime allows', () => {
    const draft = draftOfSizes(sizes(), QUALITIES);

    expect(limitBytes(draft, 'movie', 'webdl-1080p')).toBe(40 * 110 * 1_048_576);
  });

  it('has nothing to say about a quality with no ceiling', () => {
    const draft = draftOfSizes(sizes(), QUALITIES);

    expect(limitBytes(draft, 'episode', 'remux-2160p')).toBeNull();
  });

  it('has nothing to say of a ceiling of zero, or of titles under a minute', () => {
    const draft = draftOfSizes(sizes(), QUALITIES);
    const none = setCell(draft, cellKey('movie', 'webdl-1080p', 'max'), '0');

    expect(limitBytes(none, 'movie', 'webdl-1080p')).toBeNull();
    expect(limitBytes({ ...draft, movieRuntime: '0.9' }, 'movie', 'webdl-1080p')).toBeNull();
    expect(limitBytes({ ...draft, movieRuntime: '1' }, 'movie', 'webdl-1080p')).toBe(41_943_040);
  });

  it('uses the length of the episodes for an episode', () => {
    const draft = setCell(
      draftOfSizes(sizes(), QUALITIES),
      cellKey('episode', 'remux-2160p', 'max'),
      '2',
    );

    expect(limitBytes(draft, 'episode', 'remux-2160p')).toBe(2 * 45 * 1_048_576);
  });

  it('has nothing to say while the runtime cannot be read', () => {
    const draft = { ...draftOfSizes(sizes(), QUALITIES), movieRuntime: 'deux heures' };

    expect(limitBytes(draft, 'movie', 'webdl-1080p')).toBeNull();
  });
});
