import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { audioLine, audioTracksIn, subtitleLine, subtitleTracksIn, videoLine } from './file-lines';
import { ENGLISH, FRENCH, HEVC, mediaFile } from './file.fixture';

const t: Translate = (key: string, _vars?: Record<string, unknown>) => key;

const PICTURE = { ...HEVC, hdr: false, bitDepth: null };

describe('videoLine', () => {
  it('writes the codec, the frame, the range and the depth', () => {
    expect(videoLine(t, HEVC)).toBe('H.265  ·  3840×2160  ·  HDR  ·  10 mediaInfo.bit');
  });

  it('leaves out the range and the depth of a picture that states neither', () => {
    expect(videoLine(t, PICTURE)).toBe('H.265  ·  3840×2160');
  });

  it('leaves out a frame known by one side only', () => {
    expect(videoLine(t, { ...PICTURE, width: null })).toBe('H.265');
    expect(videoLine(t, { ...PICTURE, height: null })).toBe('H.265');
  });
});

describe('audioLine', () => {
  it('writes the language, the codec, the channels and the title', () => {
    expect(audioLine(t, FRENCH)).toBe('lang.fr  ·  EAC3  ·  5.1  ·  VFF');
  });

  it('leaves out what the track does not say', () => {
    expect(audioLine(t, { ...ENGLISH, language: null, channels: null })).toBe('AAC');
  });
});

describe('subtitleLine', () => {
  it('writes the language and the codec', () => {
    expect(subtitleLine(t, { language: 'eng', codec: 'ass' })).toBe('lang.en  ·  ASS');
  });

  it('writes the title a file gives the track', () => {
    const track = { language: 'fre', codec: 'subrip', title: 'SDH' };

    expect(subtitleLine(t, track)).toBe('lang.fr  ·  SUBRIP  ·  SDH');
  });

  it('writes the codec alone when the language is unknown', () => {
    expect(subtitleLine(t, { language: null, codec: 'ass' })).toBe('ASS');
  });
});

describe('audioTracksIn', () => {
  it('lists the tracks of the file', () => {
    const file = mediaFile({ audio: ENGLISH, audioTracks: [FRENCH] });

    expect(audioTracksIn(file)).toEqual([FRENCH]);
  });

  it('falls back to the one track of a file recorded before the list', () => {
    const file = mediaFile({ audio: ENGLISH, audioTracks: [] });

    expect(audioTracksIn(file)).toEqual([ENGLISH]);
  });

  it('is empty for a file without sound', () => {
    expect(audioTracksIn(mediaFile({ audioTracks: [] }))).toEqual([]);
  });
});

describe('subtitleTracksIn', () => {
  it('numbers two tracks that say the same thing', () => {
    const french = { language: 'fre', codec: 'subrip' };
    const file = mediaFile({ subtitles: [french, french] });

    expect(subtitleTracksIn(file)).toEqual([
      { ...french, index: 0 },
      { ...french, index: 1 },
    ]);
  });
});
