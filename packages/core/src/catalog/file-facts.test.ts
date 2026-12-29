import { AudioTrack, SubtitleTrack, VideoTrack } from '@kromatv/client/media';
import { mediaItem } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n/i18n';
import { fileFacts } from './file-facts';

const t = createTranslator('en');

const video = (over: Partial<VideoTrack>) =>
  VideoTrack.parse({
    codec: 'hevc',
    width: 3840,
    height: 1600,
    hdr: false,
    bitDepth: 10,
    ...over,
  });

const sound = (language: string | null, channels = 2) =>
  AudioTrack.parse({ index: 0, codec: 'truehd', channels, language, default: false });

const heard = (...languages: (string | null)[]) => languages.map((language) => sound(language));

const read = (...languages: (string | null)[]) =>
  languages.map((language) => SubtitleTrack.parse({ language, codec: 'subrip' }));

const film = (over: Parameters<typeof mediaItem>[1] = {}) => mediaItem('heat', over);

describe('what the file of a title offers', () => {
  it('is its picture, its sound and its languages, by name', () => {
    const item = film({
      video: video({ hdr: true, hdrFormat: 'dolbyVision' }),
      audio: sound('en', 8),
      audioTracks: heard('en', 'fr', 'eng'),
      subtitles: read('en'),
    });

    expect(fileFacts(t, item)).toEqual([
      { label: 'Picture', value: '4K, Dolby Vision' },
      { label: 'Sound', value: '7.1 surround' },
      { label: 'Languages', value: 'English, French' },
      { label: 'Subtitles', value: 'English' },
    ]);
  });

  it('counts the languages past the fourth', () => {
    const subtitles = read('en', 'fr', 'de', 'es', 'it', 'ja');

    expect(fileFacts(t, film({ subtitles }))).toEqual([
      { label: 'Subtitles', value: 'English, French, German, Spanish and 2 more' },
    ]);
  });

  it('leaves out what the file does not say', () => {
    const silent = film({ audioTracks: heard(null), video: video({ width: null }) });

    expect(fileFacts(t, film())).toEqual([]);
    expect(fileFacts(t, silent)).toEqual([]);
  });

  it.each([
    [1, 'Mono'],
    [2, 'Stereo'],
    [3, '3.0'],
    [6, '5.1 surround'],
  ])('names a sound of %i channels %s', (channels, value) => {
    expect(fileFacts(t, film({ audio: sound('en', channels) }))).toEqual([
      { label: 'Sound', value },
    ]);
  });

  it.each([
    [1920, 800, 'Full HD'],
    [1280, 720, 'HD'],
    [720, 576, '576p'],
    [720, null, '720p'],
  ])('names a picture %i wide and %s tall %s', (width, height, value) => {
    expect(fileFacts(t, film({ video: video({ width, height }) }))).toEqual([
      { label: 'Picture', value },
    ]);
  });
});
