import { ContinueItem, ItemId, MediaItem, Metadata, ShowId } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { continueLabel, watchedFraction, watchNextEntries } from './continue-item';

const titled = (title: string) =>
  Metadata.parse({
    provider: 'tmdb',
    tmdbId: 1,
    title,
    overview: null,
    genres: [],
    tmdbUrl: 'https://tmdb.test/1',
  });

const film = (over: Partial<MediaItem> = {}) =>
  MediaItem.parse({
    id: 'itm_1',
    title: 'heat.1995',
    year: null,
    library: 'lib',
    video: null,
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
    kind: 'movie',
    container: 'mkv',
    durationMs: null,
    relPath: null,
    audio: null,
    audioTracks: [],
    subtitles: [],
    showId: null,
    showTitle: null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    files: [],
    ...over,
  });

const episode = (over: Partial<MediaItem> = {}) =>
  film({ kind: 'episode', title: 'Pilot', showTitle: 'Severance', season: 1, episode: 2, ...over });

const resume = (positionMs: number, durationMs: number | null, item = film()) =>
  ContinueItem.parse({ item, positionMs, durationMs, updatedAt: '2026-01-01T00:00:00Z' });

describe('how much of a title the viewer has watched', () => {
  it('divides the position by the duration saved with it', () => {
    expect(watchedFraction(resume(1_800_000, 7_200_000))).toBe(0.25);
  });

  it("falls back to the title's own duration when the position has none", () => {
    expect(watchedFraction(resume(3_600_000, null, film({ durationMs: 7_200_000 })))).toBe(0.5);
  });

  it('is nothing when no duration is known', () => {
    expect(watchedFraction(resume(3_600_000, null))).toBe(0);
  });

  it('stops at the end when the position runs past it', () => {
    expect(watchedFraction(resume(9_000_000, 7_200_000))).toBe(1);
  });
});

describe('the label a title to resume is shown under', () => {
  it("names an episode by its show, with the episode's tag under it", () => {
    expect(continueLabel(episode())).toEqual({ title: 'Severance', detail: 'S01E02' });
  });

  it("names an episode the show is unknown for by the episode's own title", () => {
    expect(continueLabel(episode({ showTitle: null }))).toEqual({
      title: 'Pilot',
      detail: 'S01E02',
    });
  });

  it("names a film by the catalogue's title, with nothing under it", () => {
    expect(continueLabel(film({ metadata: titled('Heat') }))).toEqual({
      title: 'Heat',
      detail: null,
    });
  });

  it("names a film the catalogue does not know by its file's title", () => {
    expect(continueLabel(film())).toEqual({ title: 'heat.1995', detail: null });
  });
});

describe('the entries a resume row outside the app may carry', () => {
  it('keeps a film started past two minutes and one started past 3%', () => {
    const long = resume(130_000, 9_000_000, film({ id: ItemId.parse('itm_long') }));
    const short = resume(60_000, 1_200_000, film({ id: ItemId.parse('itm_short') }));

    const kept = watchNextEntries([long, short]);

    expect(kept.map((entry) => entry.item.id)).toEqual(['itm_long', 'itm_short']);
  });

  it('counts a film as started at two minutes, and at 3%', () => {
    const atTwoMinutes = resume(120_000, 9_000_000, film({ id: ItemId.parse('itm_long') }));
    const atThreePercent = resume(30_000, 1_000_000, film({ id: ItemId.parse('itm_short') }));

    expect(watchNextEntries([atTwoMinutes, atThreePercent])).toHaveLength(2);
  });

  it('leaves out a film and an episode the viewer has barely started', () => {
    const glanced = [
      resume(1, 4_000_000),
      resume(60_000, null),
      resume(5_000, 4_000_000),
      resume(90_000, 1_200_000, episode({ showId: ShowId.parse('sh_1') })),
    ];

    expect(watchNextEntries(glanced)).toEqual([]);
  });

  it('keeps the next episode of a show at position zero', () => {
    const next = resume(0, 3_000_000, episode({ showId: ShowId.parse('sh_1') }));

    expect(watchNextEntries([next])).toEqual([next]);
  });

  it('carries a show once, as its first entry', () => {
    const newest = resume(
      300_000,
      null,
      episode({ id: ItemId.parse('ep_2'), showId: ShowId.parse('sh_1') }),
    );
    const older = resume(
      400_000,
      null,
      episode({ id: ItemId.parse('ep_1'), showId: ShowId.parse('sh_1') }),
    );

    const kept = watchNextEntries([newest, older]);

    expect(kept.map((entry) => entry.item.id)).toEqual(['ep_2']);
  });

  it('lets a later entry stand for a show whose first entry was barely started', () => {
    const glanced = resume(
      10_000,
      null,
      episode({ id: ItemId.parse('ep_3'), showId: ShowId.parse('sh_1') }),
    );
    const watched = resume(
      600_000,
      null,
      episode({ id: ItemId.parse('ep_2'), showId: ShowId.parse('sh_1') }),
    );

    const kept = watchNextEntries([glanced, watched]);

    expect(kept.map((entry) => entry.item.id)).toEqual(['ep_2']);
  });
});
