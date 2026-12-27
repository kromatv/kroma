import type { LiveActivity, PicturedActivity } from './activity';

/** A download a quarter of the way, with 300 seconds left, changed by `change`. */
export function pictured(change: Partial<LiveActivity> = {}): PicturedActivity {
  return {
    activity: {
      kind: 'downloads',
      href: 'kroma://downloads',
      labels: { pause: 'Pause', resume: 'Resume', timeLeft: '{time} left', late: 'Late' },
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
