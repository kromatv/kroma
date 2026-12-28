import type { LiveActivity, PicturedActivity } from './activity';

/** An activity as it was last shown, and when. */
export type ShownMoment = PicturedActivity & { at: number };

const SLACK_SECONDS = 3;
const SLACK_SHARE = { downloads: 0.05, remote: 0 };
const SLACK_STILL = 0.01;

const fractionOf = ({ elapsed, total }: LiveActivity) => (total > 0 ? elapsed / total : 0);

const PASSING = new Set(['elapsed', 'total', 'pace']);

const wordsOf = ({ activity, picture }: PicturedActivity) =>
  JSON.stringify([activity, picture], (key, value) => (PASSING.has(key) ? undefined : value));

const saysTheSame = (a: PicturedActivity, b: PicturedActivity) => wordsOf(a) === wordsOf(b);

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
 * that iOS has moved to about where it should be. A new pace alone is not told: it
 * goes with the next time left that is. */
export function sameMoment(shown: ShownMoment, next: PicturedActivity, now: number): boolean {
  if (!saysTheSame(shown, next)) {
    return false;
  }
  return next.activity.runs
    ? keepsTime(shown, next.activity, now)
    : standsAt(shown.activity, next.activity);
}
