import type { MessageKey } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import { doneMoment, downloadsMoment, type Run } from './downloads-moment';

const t = (key: MessageKey, vars: Record<string, string | number> = {}) =>
  [key.split('.').at(-1), ...Object.values(vars)].join(' ');

const HEAT = movie([]);
const DUNDIES = episodeOf('office');

const run = (change: Partial<Run> = {}): Run => ({
  current: { item: HEAT, progress: 0.25, mode: 'downloading' },
  whole: { done: 25, total: 100, seconds: 300 },
  titles: 1,
  telling: { t, bytes: String, rate: 5 },
  language: 'fr',
  ...change,
});

describe('the downloads as their Live Activity tells them', () => {
  it('are the film on its way, over a bar that ends when it is here', () => {
    expect(downloadsMoment(run())).toEqual({
      kind: 'downloads',
      href: 'kroma://downloads',
      labels: {
        pause: 'pause',
        resume: 'resume',
        timeLeft: 'timeLeft {time}',
        late: 'measuring',
      },
      language: 'fr',
      pace: 'speed 5',
      title: 'Heat',
      detail: '100',
      elapsed: 100,
      total: 400,
      runs: true,
      resting: false,
    });
  });

  it('name the episode and its size', () => {
    const current = { item: DUNDIES, progress: 0.25, mode: 'downloading' as const };

    const { title, detail } = downloadsMoment(run({ current }));

    expect([title, detail]).toEqual(['The Office', 'S02E01\u00a0· 100']);
  });

  it('count the titles once there are several, and name the one on its way', () => {
    const current = { item: DUNDIES, progress: 0.25, mode: 'downloading' as const };

    const { title, detail } = downloadsMoment(run({ current, titles: 3 }));

    expect([title, detail]).toEqual(['titleCount 3', 'The Office\u00a0· S02E01']);
  });

  it('stand still while paused, and say so', () => {
    const current = { item: HEAT, progress: 0.25, mode: 'paused' as const };

    const moment = downloadsMoment(
      run({ current, whole: { done: 25, total: 100, seconds: null } }),
    );

    expect(moment).toMatchObject({
      detail: 'paused',
      elapsed: 0.25,
      total: 1,
      runs: false,
      resting: true,
    });
  });

  it('do not count down while the server prepares the file', () => {
    const current = { item: HEAT, progress: 0.5, mode: 'preparing' as const };

    const moment = downloadsMoment(run({ current }));

    expect(moment).toMatchObject({ detail: 'preparing\u00a0· 50%', runs: false, resting: false });
  });

  it.each([
    ['before the speed is known', null, 'measuring'],
    ['while nothing arrives', 0, 'stalled'],
  ])('say why there is no time left %s', (_when, rate, detail) => {
    const telling = { t, bytes: String, rate };

    const moment = downloadsMoment(
      run({ telling, whole: { done: 0, total: null, seconds: null } }),
    );

    expect(moment).toMatchObject({ detail, elapsed: 0, total: 1, runs: false });
  });

  it('fill the bar once everything has come and the last file is being closed', () => {
    const moment = downloadsMoment(run({ whole: { done: 100, total: 100, seconds: 0 } }));

    expect(moment).toMatchObject({ elapsed: 1, total: 1, runs: false });
  });

  it('are done with a full bar', () => {
    const moment = doneMoment(downloadsMoment(run({ titles: 3 })), 'Downloaded');

    expect(moment).toMatchObject({
      title: 'titleCount 3',
      detail: 'Downloaded',
      elapsed: 1,
      total: 1,
      runs: false,
      resting: false,
    });
  });
});
