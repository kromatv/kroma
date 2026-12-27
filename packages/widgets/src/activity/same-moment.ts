import type { LiveActivity, PicturedActivity } from './activity';

/** An activity as it was last shown, and when. */
export type ShownMoment = PicturedActivity & { at: number };

const SLACK_SECONDS = 3;
const SLACK_SHARE = { downloads: 0.05, remote: 0 };
const SLACK_STILL = 0.01;

const fractionOf = ({ elapsed, total }: LiveActivity) => (total > 0 ? elapsed / total : 0);

function saysTheSame(a: PicturedActivity, b: PicturedActivity): boolean {
  const { elapsed: _elapsed, total: _total, ...said } = a.activity;
  const { elapsed: _newElapsed, total: _newTotal, ...next } = b.activity;
  return JSON.stringify([said, a.picture]) === JSON.stringify([next, b.picture]);
}

function keepsTime(shown: ShownMoment, next: LiveActivity, now: number): boolean {
  const left = next.total - next.elapsed;
  const shownLeft = shown.activity.total - shown.activity.elapsed - (now - shown.at) / 1000;
  return Math.abs(left - shownLeft) <= Math.max(SLACK_SECONDS, left * SLACK_SHARE[next.kind]);
}

function standsAt(shown: LiveActivity, next: LiveActivity): boolean {
  return next.kind === 'remote'
    ? Math.abs(shown.elapsed - next.elapsed) <= SLACK_SECONDS
    : Math.abs(fractionOf(shown) - fractionOf(next)) < SLACK_STILL;
}

/** Whether what is on screen still tells `next` at `now`: the same words, and a bar
 * that iOS has moved to about where it should be. */
export function sameMoment(shown: ShownMoment, next: PicturedActivity, now: number): boolean {
  if (!saysTheSame(shown, next)) {
    return false;
  }
  return next.activity.runs
    ? keepsTime(shown, next.activity, now)
    : standsAt(shown.activity, next.activity);
}
