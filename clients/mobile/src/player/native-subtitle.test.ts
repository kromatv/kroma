import { describe, expect, it } from 'vitest';
import { carriedSubtitle, nativeTrack, pipSubtitle, streamedSubtitle } from './native-subtitle';

const subtitles = [
  { language: 'eng', codec: 'subrip' },
  { language: 'fre', codec: 'hdmv_pgs_subtitle' },
  { language: 'fre', codec: 'ass' },
  { language: 'fr', codec: 'subrip', title: 'Forced', forced: true },
];

const carried = [
  { id: '0', language: 'en' },
  { id: '1', language: 'fr' },
  { id: '2', language: 'fr' },
];

describe('carriedSubtitle', () => {
  it('counts only the text subtitles a downloaded file carries', () => {
    expect(carriedSubtitle(subtitles, 3)).toEqual({ position: 2, of: 3, language: 'fr' });
  });

  it('carries no picture subtitle and nothing when subtitles are off', () => {
    expect(carriedSubtitle(subtitles, 1)).toBeNull();
    expect(carriedSubtitle(subtitles, null)).toBeNull();
  });

  it('carries no subtitle made on the device after the download', () => {
    expect(carriedSubtitle(subtitles, 1000)).toBeNull();
  });
});

describe('nativeTrack', () => {
  it('takes the track at the same position when the file lists every one', () => {
    expect(nativeTrack(carried, { position: 2, of: 3, language: 'fre' })).toBe(carried[2]);
  });

  it('falls back to the first track in the same language when the count differs', () => {
    expect(nativeTrack(carried.slice(1), { position: 2, of: 3, language: 'fre' })).toBe(carried[1]);
  });

  it('shows nothing from a file made before downloads carried subtitles', () => {
    expect(nativeTrack([], { position: 0, of: 2, language: 'eng' })).toBeNull();
  });

  it('takes the one rendition of a streamed title', () => {
    expect(nativeTrack([carried[0]], streamedSubtitle('0'))).toBe(carried[0]);
    expect(nativeTrack([carried[0]], streamedSubtitle(null))).toBeNull();
  });
});

describe('pipSubtitle', () => {
  it('reads the track a downloaded file carries', () => {
    expect(pipSubtitle({ subtitles, localUri: 'file:///heat.mp4' }, 0, null)).toEqual({
      position: 0,
      of: 3,
      language: 'eng',
    });
  });

  it('reads the stream rendition of a title played online', () => {
    expect(pipSubtitle({ subtitles }, 0, '0')).toEqual({ position: 0, of: 1, language: null });
    expect(pipSubtitle({ subtitles }, null, null)).toBeNull();
  });
});
