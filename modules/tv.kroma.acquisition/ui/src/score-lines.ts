import type { ScoredReleaseView } from '@kromatv/client/requests';

export type ScoreLine = ScoredReleaseView['breakdown'][number];

const isFormat = (line: ScoreLine) => (line.code || line.rule) === 'format';

/** The formats that weigh on a release, the heaviest first either way. */
export function weighingFormats(breakdown: readonly ScoreLine[]): ScoreLine[] {
  return breakdown
    .filter((line) => isFormat(line) && line.delta !== 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

/** What ranked a release besides its formats. */
export function rankingLines(breakdown: readonly ScoreLine[]): ScoreLine[] {
  return breakdown.filter((line) => !isFormat(line));
}
