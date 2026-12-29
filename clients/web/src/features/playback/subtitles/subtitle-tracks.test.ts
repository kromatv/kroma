import { DownloadedSub } from '@kromatv/client/subtitles';
import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import {
  downloadedIndex,
  downloadedTracks,
  generationRequest,
  playableTracks,
  selectionAfterDelete,
  subtitleLabel,
} from '#web/features/playback/subtitles/subtitle-tracks';
import type { SubtitleView } from '#web/shared/lib/connection/api';

const t: Translate = (key: string, _vars?: Record<string, unknown>) => key;

const track = (index: number, over: Partial<SubtitleView> = {}): SubtitleView => ({
  index,
  language: 'fr',
  codec: 'SRT',
  url: `sub://${index}`,
  ...over,
});

const downloaded = DownloadedSub.parse({
  id: 's1',
  label: 'French (AI)',
  language: 'fr',
  provider: 'whisper',
  url: '/subs/s1.vtt',
});

describe('downloadedTracks', () => {
  it('numbers them past every embedded track, in their order', () => {
    const tracks = downloadedTracks([downloaded, downloaded], (url) => `http://host${url}`);

    expect(tracks.map((each) => each.index)).toEqual([1000, 1001]);
    expect(tracks[0]).toMatchObject({
      url: 'http://host/subs/s1.vtt',
      label: 'French (AI)',
      subId: 's1',
      downloaded: true,
    });
  });

  it('keeps the address the server gave when nothing resolves it', () => {
    const [only] = downloadedTracks([downloaded], () => null);

    expect(only?.url).toBe('/subs/s1.vtt');
  });
});

describe('playableTracks', () => {
  it('leaves out a track with no text, and one that failed', () => {
    const tracks = [track(0), track(1, { url: undefined }), track(2)];

    const playable = playableTracks(tracks, new Set([2]));

    expect(playable.map((each) => each.index)).toEqual([0]);
    expect(playable[0]).toMatchObject({ ai: false, selectable: true });
  });

  it('marks a downloaded track as generated', () => {
    const [only] = playableTracks([track(1000, { downloaded: true })], new Set());

    expect(only?.ai).toBe(true);
  });
});

describe('selectionAfterDelete', () => {
  it.each([
    ['stays off', null, null],
    ['stays on an embedded track', 3, 3],
    ['stays on a track before the deleted one', downloadedIndex(0), downloadedIndex(0)],
    ['goes off with the deleted track', downloadedIndex(1), null],
    ['follows a track that moved down', downloadedIndex(2), downloadedIndex(1)],
  ])('%s', (_name, active, expected) => {
    expect(selectionAfterDelete(active, 1)).toBe(expected);
  });
});

describe('generationRequest', () => {
  it('transcribes in the language asked for, balanced unless told otherwise', () => {
    expect(generationRequest({ mode: 'transcribe', lang: 'fr' }, [])).toMatchObject({
      mode: 'transcribe',
      spokenLang: 'fr',
      quality: 'balanced',
    });
    expect(
      generationRequest({ mode: 'transcribe', lang: 'fr', quality: 'accurate' }, []),
    ).toMatchObject({ quality: 'accurate' });
  });

  it('writes in the first language offered when it does not know the one asked for', () => {
    const known = generationRequest({ mode: 'transcribe', lang: 'de' }, []);
    const unknown = generationRequest({ mode: 'transcribe', lang: 'xx' }, []);

    expect(known).toMatchObject({ lang: 'Deutsch', spokenLang: 'de' });
    expect(unknown).toMatchObject({ lang: 'Français', spokenLang: 'fr' });
  });

  it('translates from an embedded track by its index and a downloaded one by its id', () => {
    const tracks = [track(2), track(1000, { subId: downloaded.id })];

    const embedded = generationRequest({ mode: 'translate', lang: 'fr', sourceIndex: 2 }, tracks);
    const stored = generationRequest({ mode: 'translate', lang: 'fr', sourceIndex: 1000 }, tracks);

    expect(embedded).toMatchObject({ mode: 'translate', sourceTrack: 2 });
    expect(embedded).not.toHaveProperty('sourceSubId');
    expect(stored).toMatchObject({ mode: 'translate', sourceSubId: 's1' });
    expect(stored).not.toHaveProperty('sourceTrack');
  });

  it.each([{ url: undefined }, { pictures: 60 }])('asks for nothing from a track of %o', (over) => {
    const tracks = [track(2, over)];

    const request = generationRequest({ mode: 'translate', lang: 'fr', sourceIndex: 2 }, tracks);

    expect(request).toBeNull();
  });
});

describe('subtitleLabel', () => {
  it('names the track by its label, then its language, then as unknown', () => {
    const tracks = [
      track(0, { label: 'Commentary' }),
      track(1, { language: 'fr' }),
      track(2, { language: null }),
    ];

    expect(subtitleLabel(t, tracks, null)).toBe('player.subtitlesOff');
    expect(subtitleLabel(t, tracks, 0)).toBe('Commentary');
    expect(subtitleLabel(t, tracks, 1)).not.toBe('player.langUnknown');
    expect(subtitleLabel(t, tracks, 2)).toBe('player.langUnknown');
    expect(subtitleLabel(t, tracks, 9)).toBe('player.langUnknown');
  });
});
