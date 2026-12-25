import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import {
  introAt,
  isNearEnd,
  nextTitle,
  soundWarning,
  wideArt,
} from '#web/features/playback/player-details';
import { movie } from '#web/features/playback/controller/use-video-playback.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';

const t: Translate = (key: string, _vars?: Record<string, unknown>) => key;

const truehd = movie({
  audio: { index: 0, codec: 'truehd', channels: 8, language: null, default: true },
});

const posterFor = () => 'poster';

describe('wideArt', () => {
  it('falls back to the poster of a title with no wide picture', () => {
    expect(wideArt({ backdropFor: () => 'backdrop', posterFor }, mediaItem())).toBe('backdrop');
    expect(wideArt({ backdropFor: () => null, posterFor }, mediaItem())).toBe('poster');
  });
});

describe('soundWarning', () => {
  it('warns of a sound the browser cannot decode in a file played as it is', () => {
    expect(soundWarning(t, truehd, 'direct')).toMatch(/audio/i);
  });

  it('says nothing once the server converts it, or when the browser can', () => {
    expect(soundWarning(t, truehd, 'remux')).toBeNull();
    expect(soundWarning(t, movie({ audio: null }), 'direct')).toBeNull();
  });
});

describe('introAt', () => {
  const markers = movie({
    markers: [
      { kind: 'credits', startMs: 90_000, endMs: 100_000 },
      { kind: 'intro', startMs: 10_000, endMs: 40_000 },
    ],
  }).markers;

  it.each([
    [9.9, false],
    [10, true],
    [39.9, true],
    [40, false],
  ])('at %s s says whether it plays: %s', (sec, playing) => {
    expect(introAt(markers, sec)).toEqual({ endSec: 40, playing });
  });

  it('has none for a title without an intro', () => {
    expect(introAt([], 12)).toBeNull();
    expect(introAt(null, 12)).toBeNull();
  });
});

describe('isNearEnd', () => {
  const { markers } = movie({ markers: [{ kind: 'credits', startMs: 900_000, endMs: 1_000_000 }] });

  it.each([
    ['half a minute before the credits', { marked: markers, cur: 870 }, true],
    ['earlier than that', { marked: markers, cur: 869 }, false],
    ['half a minute before the end of a title without credits', { marked: null, cur: 970 }, true],
    ['earlier in a title without credits', { marked: [], cur: 969 }, false],
  ])('gets what plays next ready %s: %#', (_name, { marked, cur }, near) => {
    expect(isNearEnd(marked, { cur, dur: 1000 })).toBe(near);
  });

  it('waits until the length of the title is known', () => {
    expect(isNearEnd(null, { cur: 0, dur: 0 })).toBe(false);
  });
});

describe('nextTitle', () => {
  it('offers an episode by its own title and its number, the first ones included', () => {
    const pilot = mediaItem({ title: 'The Show', episodeTitle: 'Pilot', season: 0, episode: 0 });

    expect(nextTitle(pilot, 'art')).toEqual({
      title: 'Pilot',
      subtitle: 'S0 E0',
      posterUrl: 'art',
    });
  });

  it('leaves the number out when half of it is missing', () => {
    expect(nextTitle(mediaItem({ season: 1 }), null)).toEqual({
      title: 'Dune',
      subtitle: undefined,
      posterUrl: null,
    });
    expect(nextTitle(mediaItem({ episode: 1 }), null).subtitle).toBeUndefined();
  });
});
