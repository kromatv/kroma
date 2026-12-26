import { describe, expect, it } from 'vitest';
import { keptAudio, smallestAudio, withKeptAudio } from './audio-choice';
import { defaultDub, dub, movie } from './media-item.fixture';

const multi = movie([defaultDub(0, 'eng'), dub(1, 'fre'), dub(2, 'ger'), dub(3, 'fra')]);

describe('keptAudio', () => {
  it('keeps every track in the language asked for', () => {
    expect(keptAudio(multi, 'fr')).toEqual([1, 3]);
  });

  it.each([
    ['no language', null],
    ['a language the title lacks', 'ja'],
  ])('keeps every track for %s', (_, language) => {
    expect(keptAudio(multi, language)).toBeNull();
  });

  it('keeps every track when they are all in the language asked for', () => {
    expect(keptAudio(movie([dub(0, 'fre'), dub(1, 'fra')]), 'fr')).toBeNull();
  });
});

describe('smallestAudio', () => {
  it('keeps the tracks in the language asked for', () => {
    expect(smallestAudio(multi, 'fr')).toEqual([1, 3]);
  });

  it.each([
    ['no language', null],
    ['a language the title lacks', 'ja'],
  ])('keeps the track the title plays first for %s', (_, language) => {
    const later = movie([dub(0, 'eng'), defaultDub(1, 'fre')]);

    expect(smallestAudio(later, language)).toEqual([1]);
    expect(smallestAudio(movie([dub(0, 'eng'), dub(1, 'fre')]), language)).toEqual([0]);
  });

  it('has nothing to drop from a title with no audio', () => {
    expect(smallestAudio(movie([]), 'fr')).toBeNull();
  });
});

describe('withKeptAudio', () => {
  it('leaves a title whose every track is kept as it is', () => {
    expect(withKeptAudio(multi, null)).toBe(multi);
  });

  it('numbers the kept tracks in file order, the way the offline player picks them', () => {
    const kept = withKeptAudio(multi, [3, 1]);

    expect(kept.audioTracks.map((track) => [track.index, track.language])).toEqual([
      [0, 'fre'],
      [1, 'fra'],
    ]);
    expect(kept.audio?.language).toBe('fre');
  });

  it('keeps the default track as the title audio when it survives', () => {
    expect(withKeptAudio(multi, [0, 2]).audio?.language).toBe('eng');
  });

  it('has no title audio when none of its tracks is kept', () => {
    expect(withKeptAudio(multi, [9]).audio).toBeNull();
  });
});
