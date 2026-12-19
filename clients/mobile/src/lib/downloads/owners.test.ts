import { MediaItem } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import {
  afterRemoval,
  claimUnowned,
  type DownloadAccount,
  isOwnedBy,
  leftBehind,
  withOwner,
} from './owners';
import type { DownloadEntry } from './store';

const ADULT: DownloadAccount = { serverUrl: 'https://attic', userId: 'u1', kids: false };
const OTHER: DownloadAccount = { serverUrl: 'https://attic', userId: 'u2', kids: false };
const KID: DownloadAccount = { serverUrl: 'https://attic', userId: 'u3', kids: true };

function entry(itemId: string, owners?: DownloadAccount[]): DownloadEntry {
  return {
    itemId,
    item: MediaItem.parse({
      id: itemId,
      title: itemId,
      kind: 'movie',
      year: null,
      library: 'lib',
      video: null,
      addedAt: '2026-01-01T00:00:00Z',
      metadata: null,
      showId: null,
      showTitle: null,
      season: null,
      episode: null,
      episodeEnd: null,
      episodeTitle: null,
      container: 'mkv',
      durationMs: null,
      relPath: null,
      audio: null,
      audioTracks: [],
      subtitles: [],
      files: [],
    }),
    ...(owners ? { owners: owners.map(({ serverUrl, userId }) => ({ serverUrl, userId })) } : {}),
    fileUri: `file:///docs/${itemId}.mp4`,
    posterUrl: null,
    backdropUrl: null,
    sizeBytes: 1024,
    downloadedAt: '2026-01-01T00:00:00Z',
  };
}

describe('afterRemoval', () => {
  it('keeps the file for the accounts that still own it', () => {
    const shared = entry('a', [ADULT, OTHER]);

    const removal = afterRemoval([shared, entry('b', [ADULT])], 'a', ADULT);

    expect(removal.orphan).toBeNull();
    expect(removal.next.map((e) => e.itemId)).toEqual(['b', 'a']);
    expect(isOwnedBy(removal.next[1], ADULT)).toBe(false);
    expect(isOwnedBy(removal.next[1], OTHER)).toBe(true);
  });

  it('hands back the file to delete once its last owner removes it', () => {
    const mine = entry('a', [ADULT]);

    const removal = afterRemoval([mine], 'a', ADULT);

    expect(removal).toEqual({ next: [], orphan: mine });
  });

  it('deletes the file when no account is signed in', () => {
    const shared = entry('a', [ADULT, OTHER]);

    expect(afterRemoval([shared], 'a', null)).toEqual({ next: [], orphan: shared });
  });

  it('changes nothing for a title that is not downloaded', () => {
    const mine = entry('a', [ADULT]);

    expect(afterRemoval([mine], 'missing', ADULT)).toEqual({ next: [mine], orphan: null });
  });
});

describe('claimUnowned', () => {
  it('gives the downloads from before owners to the first adult account', () => {
    const claimed = claimUnowned([entry('a'), entry('b', [OTHER])], ADULT);

    expect(claimed?.map((e) => isOwnedBy(e, ADULT))).toEqual([true, false]);
    expect(claimed?.[1].owners).toEqual([{ serverUrl: 'https://attic', userId: 'u2' }]);
  });

  it('leaves them alone for a Kids session, a signed-out phone, or when every one has owners', () => {
    expect(claimUnowned([entry('a')], KID)).toBeNull();
    expect(claimUnowned([entry('a')], null)).toBeNull();
    expect(claimUnowned([entry('a', [OTHER])], ADULT)).toBeNull();
  });
});

describe('withOwner', () => {
  it('adds an account once', () => {
    const mine = withOwner(entry('a', [OTHER]), ADULT);

    expect(withOwner(mine, ADULT)).toBe(mine);
    expect(mine.owners).toHaveLength(2);
  });
});

describe('leftBehind', () => {
  it('lists the downloads no remembered account owns', () => {
    const entries = [
      entry('gone', [OTHER]),
      entry('mine', [ADULT]),
      entry('shared', [ADULT, OTHER]),
    ];

    const left = leftBehind(entries, [ADULT]);

    expect(left.map((e) => e.itemId)).toEqual(['gone']);
  });

  it('leaves out a download made before downloads had owners', () => {
    const left = leftBehind([entry('old')], []);

    expect(left).toEqual([]);
  });
});
