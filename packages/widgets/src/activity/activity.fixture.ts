import type { LiveActivity, PicturedActivity } from './activity';

/** What may differ from one moment of an activity to the next. */
export type ActivityChange = Partial<Omit<LiveActivity, 'kind' | 'labels'>> & { pace?: string };

/** A film on a TV a quarter of the way, with 5400 seconds left, changed by `change`. */
export function onTv(change: ActivityChange = {}): PicturedActivity {
  const { activity, picture } = pictured({ elapsed: 1800, total: 7200, ...change });
  const labels = { pause: 'Pause', resume: 'Play', back: 'Back', forward: 'Forward', stop: 'Stop' };
  return { activity: { ...activity, kind: 'remote', labels }, picture };
}

/** A download a quarter of the way, with 300 seconds left, changed by `change`. */
export function pictured(change: ActivityChange = {}): PicturedActivity {
  return {
    activity: {
      kind: 'downloads',
      href: 'kroma://downloads',
      labels: { pause: 'Pause', resume: 'Resume', timeLeft: '{time} left', late: 'Late' },
      language: 'en',
      pace: '4 MB/s',
      title: 'Dune',
      detail: '2021',
      elapsed: 100,
      total: 400,
      runs: true,
      resting: false,
      ...change,
    },
    picture: { url: 'https://nas/dune.jpg', file: 'dune' },
  };
}
