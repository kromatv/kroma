import type { Season } from '@kromatv/client/media';
import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { episodeToPlay, playLabel, showLine } from '#tv/features/catalog/detail/show-lines';
import { mediaItem } from '#tv/shared/media.fixtures';

const t = createTranslator('en');

const PILOT = mediaItem({ id: 'e1', season: 1, episode: 1 });
const SECOND = mediaItem({ id: 'e2', season: 1, episode: 2 });
const SEASON: Season = { number: 1, episodes: [PILOT, SECOND] };

describe('the line under a series’ name', () => {
  it('names its year, its seasons and its episodes', () => {
    expect(showLine(t, { year: 2023, seasonCount: 2, episodeCount: 20 })).toBe(
      '2023 · 2 seasons · 20 episodes',
    );
  });

  it('leaves out a year nobody knows', () => {
    expect(showLine(t, { year: null, seasonCount: 1, episodeCount: 1 })).toBe(
      '1 season · 1 episode',
    );
  });
});

describe('the episode a series plays', () => {
  it('is the one the server continues with', () => {
    const upNext = { item: SECOND, resume: true };

    expect(episodeToPlay(upNext, SEASON)).toBe(upNext);
  });

  it('is the first of the season on screen, from its start, without one', () => {
    expect(episodeToPlay(null, SEASON)).toEqual({ item: PILOT, resume: false });
  });

  it.each([
    ['no season is on screen', null],
    ['its season has no episode', { number: 1, episodes: [] }],
  ])('is none while %s', (_when, season) => {
    expect(episodeToPlay(null, season)).toBeNull();
  });
});

describe('the name of the play button', () => {
  it('says which episode starts, and whether it goes on from where it was left', () => {
    expect(playLabel(t, { item: SECOND, resume: false })).toBe('Play S1E2');
    expect(playLabel(t, { item: SECOND, resume: true })).toBe('Resume S1E2');
  });

  it('counts an episode with no number as the zeroth', () => {
    const special = mediaItem({ id: 'e9', season: null, episode: null });

    expect(playLabel(t, { item: special, resume: false })).toBe('Play S0E0');
  });

  it('only says to play until the episode is known', () => {
    expect(playLabel(t, null)).toBe('Play');
  });
});
