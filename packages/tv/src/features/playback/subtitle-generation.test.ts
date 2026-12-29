import { SubtitleId } from '@kromatv/client/subtitles';
import { describe, expect, it } from 'vitest';
import { generationOf } from '#tv/features/playback/subtitle-generation';

const TRACKS = [
  { index: 0, url: '/0.vtt' },
  { index: 1, url: null },
  { index: 2, url: '/2/60/{nth}', pictures: 60 },
  { index: 1000, url: '/g1.vtt', subId: SubtitleId.parse('g1') },
];

describe('asking for the words spoken in a film', () => {
  it('names the language, the way the server writes it, and how careful to be', () => {
    const request = generationOf({ mode: 'transcribe', lang: 'en', quality: 'fast' }, TRACKS);

    expect(request).toEqual({
      mode: 'transcribe',
      lang: 'English',
      spokenLang: 'en',
      quality: 'fast',
    });
  });

  it.each([undefined, 'xx'])('falls back to French and a balanced model for %s', (lang) => {
    const request = generationOf({ mode: 'transcribe', lang }, TRACKS);

    expect(request).toMatchObject({ lang: 'Français', spokenLang: 'fr', quality: 'balanced' });
  });
});

describe('asking for a translation', () => {
  it.each([
    ['a track of the film by its place', 0, { sourceTrack: 0 }],
    ['one made here by its id', 1000, { sourceSubId: 'g1' }],
  ])('names %s', (_, sourceIndex, source) => {
    const request = generationOf({ mode: 'translate', lang: 'es', sourceIndex }, TRACKS);

    expect(request).toEqual({ mode: 'translate', lang: 'Español', ...source });
  });

  it.each([
    ['a track that is not there', 7],
    ['a track nothing here draws', 1],
    ['a track of pictures', 2],
    ['no track', undefined],
  ])('is not possible from %s', (_, sourceIndex) => {
    expect(generationOf({ mode: 'translate', lang: 'es', sourceIndex }, TRACKS)).toBeNull();
  });
});
