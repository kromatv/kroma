import { describe, expect, it } from 'vitest';
import {
  lengthOf,
  middleOf,
  type OnScreenData,
  onScreenAt,
  onScreenParts,
  saysAnything,
  songFacts,
  songLine,
} from './on-screen';

const grant = { id: '2638', name: 'Cary Grant', seen: [{ startMs: 0, endMs: 10_000 }] };
const hepburn = {
  id: '1932',
  name: 'Audrey Hepburn',
  seen: [
    { startMs: 5_000, endMs: 10_000 },
    { startMs: 60_000, endMs: 90_000 },
  ],
};
const waltz = { title: 'Waltz', startMs: 0, endMs: 30_000 };
const theme = { title: 'Theme', artist: 'Mancini', startMs: 20_000, endMs: 40_000 };
const film: OnScreenData = { cast: [grant, hepburn], songs: [waltz, theme] };

describe('onScreenAt', () => {
  it.each([
    [0, ['Cary Grant'], 'Waltz'],
    [5_000, ['Cary Grant', 'Audrey Hepburn'], 'Waltz'],
    [10_000, [], 'Waltz'],
    [25_000, [], 'Theme'],
    [60_000, ['Audrey Hepburn'], undefined],
    [90_000, [], undefined],
  ])('tells who is seen and what is heard at %i ms', (ms, names, song) => {
    const now = onScreenAt(film, ms);

    expect(now.cast.map(({ name }) => name)).toEqual(names);
    expect(now.song?.title).toBe(song);
  });
});

const read = (ms: number) =>
  onScreenParts(film, ms).map(({ title, cast, songs }) =>
    [title, cast.map(({ name }) => name), songs.map((heard) => heard.title)].flat(),
  );

describe('onScreenParts', () => {
  it('puts this moment first, then the rest of the cast and the other songs', () => {
    expect(read(0)).toEqual([
      ['player.onScreenNow', 'Cary Grant', 'Waltz'],
      ['player.onScreenOthers', 'Audrey Hepburn'],
      ['player.onScreenSongs', 'Theme'],
    ]);
  });

  it('keeps this moment when it has nobody and leaves out an empty part', () => {
    const silent: OnScreenData = { cast: [grant], songs: [] };

    const parts = onScreenParts(silent, 60_000);

    expect(parts.map(({ title }) => title)).toEqual([
      'player.onScreenNow',
      'player.onScreenOthers',
    ]);
  });
});

describe('a scene', () => {
  it('takes its picture from its middle', () => {
    expect(middleOf({ startMs: 60_000, endMs: 90_000 })).toBe(75);
  });

  it('is said to last a minute when it is shorter', () => {
    expect(lengthOf({ startMs: 0, endMs: 9_000 })).toBe(60_000);
    expect(lengthOf({ startMs: 0, endMs: 90_000 })).toBe(90_000);
  });
});

describe('saysAnything', () => {
  it('is false before the answer and for a film nothing was found in', () => {
    expect(saysAnything(undefined)).toBe(false);
    expect(saysAnything({ cast: [], songs: [] })).toBe(false);
  });

  it('is true with a cast or with songs alone', () => {
    expect(saysAnything({ cast: [grant], songs: [] })).toBe(true);
    expect(saysAnything({ cast: [], songs: [waltz] })).toBe(true);
  });
});

describe('songLine', () => {
  it('puts the artist after the title when there is one', () => {
    expect(songLine(theme)).toBe('Theme · Mancini');
    expect(songLine(waltz)).toBe('Waltz');
  });
});

describe('songFacts', () => {
  it('gives the artist, when there is one, and the time the song starts at', () => {
    expect(songFacts(theme)).toBe('Mancini · 0:20');
    expect(songFacts(waltz)).toBe('0:00');
  });
});
