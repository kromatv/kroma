import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { engineChoices, failureCopy, qualityChoices } from '#web/features/playback/player-choices';
import { movie } from '#web/features/playback/controller/use-video-playback.fixture';

const t: Translate = (key: string, _vars?: Record<string, unknown>) => key;

describe('failureCopy', () => {
  it.each([
    ['denied', 'player.streamDenied', 'player.streamDeniedHint'],
    ['missing', 'player.streamMissing', 'player.streamMissingHint'],
    ['broken', 'player.cantPlay', 'player.cantPlayHint'],
  ] as const)('says what is wrong with a %s stream and what to do', (failure, error, errorHint) => {
    expect(failureCopy(t, failure)).toEqual({ error, errorHint });
  });

  it('says nothing of a stream that plays', () => {
    expect(failureCopy(t, null)).toEqual({ error: null, errorHint: null });
  });
});

describe('qualityChoices', () => {
  it('is the bare word for a file whose picture nobody read', () => {
    expect(qualityChoices(t, movie({ video: null }), 'direct')).toEqual([
      { id: 'auto', label: 'player.qualityAuto', note: undefined },
    ]);
  });
});

describe('the smaller pictures of a film', () => {
  it('come after its own', () => {
    const film = movie({
      video: { codec: 'hevc', width: 3840, height: 2160, hdr: false, bitDepth: 10 },
    });

    expect(qualityChoices(t, film, 'direct').map(({ id }) => id)).toEqual([
      'auto',
      '1080p',
      '720p',
    ]);
  });
});

describe('engineChoices', () => {
  it('names each engine a person may ask for', () => {
    expect(engineChoices(t)).toEqual([
      { id: 'auto', label: 'playbackEngine.auto' },
      { id: 'direct', label: 'playbackEngine.webview' },
      { id: 'remux', label: 'playbackEngine.remux' },
      { id: 'shaka', label: 'playbackEngine.shaka' },
    ]);
  });
});
