import { echoT as t } from '@kromatv/module-sdk/testing';
import { describe, expect, it } from 'vitest';
import type { Title } from './api.gen';
import { episode, film } from './cleanup.fixture';
import { amountOf, episodeName, tagOf, whichOf } from './title-text';

const rows = (...titles: Title[]) => titles.map((title) => ({ title }));

const FILMS = 'cleanup.films {"count":1}';
const EPISODES = 'content.episodeCount {"count":2}';

describe('tagOf', () => {
  it('names a file that holds several episodes by its range', () => {
    expect(tagOf({ season: 1, episode: 2, episodeEnd: 3 })).toBe('S01E02-E03');
  });

  it('is empty for a file that has no number', () => {
    expect(tagOf({})).toBe('');
  });
});

describe('episodeName', () => {
  it('follows the number with the title, when the catalog has one', () => {
    expect(episodeName(episode('Dark', 2, { episodeTitle: 'Lies' }))).toBe('S01E02 · Lies');
    expect(episodeName(episode('Dark', 2))).toBe('S01E02');
  });
});

describe('amountOf', () => {
  it('counts films and episodes apart, and names only what is there', () => {
    const heat = film('Heat');
    const dark = [episode('Dark', 1), episode('Dark', 2)];

    expect(amountOf(t, rows(heat))).toBe(FILMS);
    expect(amountOf(t, rows(...dark))).toBe(EPISODES);
    expect(amountOf(t, rows(heat, ...dark))).toBe(
      `cleanup.both ${JSON.stringify({ films: FILMS, episodes: EPISODES })}`,
    );
  });
});

describe('whichOf', () => {
  it('gives the year of a film, when it is known', () => {
    expect(whichOf(t, rows(film('Heat')))).toBe('2010');
    expect(whichOf(t, rows(film('Heat', { year: null })))).toBe('');
  });

  it('gives the name of a single episode', () => {
    expect(whichOf(t, rows(episode('Dark', 4)))).toBe('S01E04');
  });

  it('counts the episodes of a show and names their season', () => {
    const which = whichOf(t, rows(episode('Dark', 1), episode('Dark', 2)));

    expect(which).toBe(`${EPISODES} · content.season {"number":1}`);
  });

  it('counts the seasons once there are several', () => {
    const which = whichOf(t, rows(episode('Dark', 1), episode('Dark', 1, { season: null })));

    expect(which).toBe(`${EPISODES} · content.seasonCount {"count":2}`);
  });

  it('says nothing of nothing', () => {
    expect(whichOf(t, [])).toBe('');
  });
});
