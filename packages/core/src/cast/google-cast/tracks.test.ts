import { describe, expect, it } from 'vitest';
import { castItem, keyOnly } from './testing';
import { audioChoices, castableSubtitles, startingAudioIndex, subtitleChoices } from './tracks';

const TRACKS = castItem({
  audioTracks: [
    { index: 1, codec: 'aac', channels: 2, language: 'eng', default: false },
    { index: 2, codec: 'ac3', channels: 6, language: 'fre', title: 'VFF', default: true },
  ],
  subtitles: [
    { language: 'eng', codec: 'hdmv_pgs_subtitle' },
    { language: 'fre', codec: 'subrip' },
    { language: null, codec: 'ass', title: 'Signs' },
    { language: null, codec: 'webvtt' },
  ],
});

describe('castableSubtitles', () => {
  it('leaves picture subtitles out and keeps the catalog index', () => {
    expect(castableSubtitles(TRACKS).map((s) => s.index)).toEqual([1, 2, 3]);
  });
});

describe('startingAudioIndex', () => {
  it('starts on the default track', () => {
    expect(startingAudioIndex(TRACKS)).toBe(2);
  });

  it('starts on the first track when none is the default', () => {
    const item = castItem({
      audioTracks: [{ index: 4, codec: 'aac', channels: 2, language: null, default: false }],
    });

    expect(startingAudioIndex(item)).toBe(4);
  });

  it('starts on index 0 for a title with no audio track', () => {
    expect(startingAudioIndex(castItem({ audioTracks: [] }))).toBe(0);
  });
});

describe('audioChoices', () => {
  it('numbers each track by its catalog index', () => {
    expect(audioChoices(TRACKS, keyOnly)).toEqual([
      { index: 1, label: 'lang.en · 2.0 · AAC' },
      { index: 2, label: 'VFF · 5.1 · AC3' },
    ]);
  });

  it('numbers a track the file says nothing of by its place in the list', () => {
    const unnamed = { codec: '', channels: null, language: null, default: false };
    const item = castItem({
      audioTracks: [
        { ...unnamed, index: 4 },
        { ...unnamed, index: 7 },
      ],
    });

    expect(audioChoices(item, keyOnly)).toEqual([
      { index: 4, label: '#1' },
      { index: 7, label: '#2' },
    ]);
  });
});

describe('subtitleChoices', () => {
  it('names each text subtitle by its language, then its title, then as unknown', () => {
    expect(subtitleChoices(TRACKS, keyOnly)).toEqual([
      { index: 1, label: 'lang.fr' },
      { index: 2, label: 'Signs' },
      { index: 3, label: 'player.langUnknown' },
    ]);
  });
});
