import type { MessageKey } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { episodeOf } from '#mobile/lib/downloads/media-item.fixture';
import { remoteMoment } from './remote-moment';
import { filmPlaying, television } from './television.fixture';

const t = (key: MessageKey, vars: Record<string, string | number> = {}) =>
  [key.split('.').at(-1), ...Object.values(vars)].join(' ');

const HALF_AN_HOUR = 1_800_000;

describe('the remote on the Lock Screen', () => {
  it('says the film, the TV it plays on, and where it is', () => {
    const salon = television({ nowPlaying: filmPlaying() });

    expect(remoteMoment(salon, HALF_AN_HOUR, t)).toEqual({
      kind: 'remote',
      href: 'kroma://cast',
      labels: { pause: 'pause', resume: 'play', back: 'back10', forward: 'fwd10', stop: 'stop' },
      title: 'Dune',
      detail: 'playingOn Salon',
      elapsed: 1800,
      total: 6000,
      runs: true,
      resting: false,
    });
  });

  it('names the show, the episode and the TV', () => {
    const nowPlaying = { ...filmPlaying(), item: episodeOf('office') };

    const moment = remoteMoment(television({ nowPlaying }), 0, t);

    expect(moment?.title).toBe(nowPlaying.item.showTitle);
    expect(moment?.detail).toMatch(/^S\d\dE\d\d\u00a0· Salon$/);
  });

  it('stands still on a film that is paused, or whose length nobody knows', () => {
    const paused = television({ nowPlaying: filmPlaying({ state: 'paused' }) });
    const endless = television({ nowPlaying: { ...filmPlaying(), durationMs: null } });

    expect(remoteMoment(paused, 0, t)).toMatchObject({ runs: false, resting: true });
    expect(remoteMoment(endless, 0, t)).toMatchObject({ runs: false, resting: false, total: 0 });
  });

  it('goes on while the TV waits for the film to come in', () => {
    const waiting = television({ nowPlaying: filmPlaying({ state: 'buffering' }) });

    expect(remoteMoment(waiting, 0, t)).toMatchObject({ runs: true, resting: false });
  });

  it('is nothing for a TV that plays nothing', () => {
    expect(remoteMoment(television(), 0, t)).toBeNull();
  });
});
