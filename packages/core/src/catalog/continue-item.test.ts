import { ItemId, type MediaItem, ShowId } from '@kromatv/client/media';
import { mediaItem, metadata, resumeAt } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n/i18n';
import {
  continueLabel,
  leftToWatch,
  resumeLine,
  watchedFraction,
  watchNextEntries,
} from './continue-item';

const film = (over: Partial<MediaItem> = {}) => mediaItem('itm_1', { title: 'heat.1995', ...over });

const episode = (over: Partial<MediaItem> = {}) =>
  film({ kind: 'episode', title: 'Pilot', showTitle: 'Severance', season: 1, episode: 2, ...over });

const resume = (positionMs: number, durationMs: number | null, item = film()) =>
  resumeAt(item, positionMs, durationMs);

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

describe('what is left of a title', () => {
  const t = createTranslator('en');

  it('is counted from where the viewer stopped, and never less than nothing', () => {
    expect(leftToWatch(resume(1_800_000, 7_200_000))).toBe(5_400_000);
    expect(leftToWatch(resume(1_800_000, null, film({ durationMs: 3_600_000 })))).toBe(1_800_000);
    expect(leftToWatch(resume(9_000_000, 7_200_000))).toBe(0);
    expect(leftToWatch(resume(1_800_000, null))).toBe(0);
  });

  it('is said after the episode, once it is started', () => {
    expect(resumeLine(t, resume(900_000, 3_600_000, episode()))).toBe('S01E02 · 45min left');
    expect(resumeLine(t, resume(0, 3_600_000, episode()))).toBe('S01E02 · 1h00');
    expect(resumeLine(t, resume(900_000, null))).toBe('');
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
    expect(continueLabel(film({ metadata: metadata({ title: 'Heat' }) }))).toEqual({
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
