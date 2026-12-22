import { describe, expect, it } from 'vitest';
import { rankingLines, type ScoreLine, weighingFormats } from './score-lines';

const line = (code: string, note: string, delta: number): ScoreLine => ({
  rule: 'format',
  code,
  note,
  delta,
  params: {},
});

describe('weighingFormats', () => {
  it('puts the heaviest first, a loss as heavy as a gain', () => {
    const lines = [
      line('format', 'x265', 5),
      line('format', 'CAM', -500),
      line('format', 'VFF', 80),
    ];

    expect(weighingFormats(lines).map((one) => one.note)).toEqual(['CAM', 'VFF', 'x265']);
  });

  it('leaves out a format worth nothing and what is no format', () => {
    const lines = [line('format', 'WEB', 0), line('quality', '1080p', 3)];

    expect(weighingFormats(lines)).toEqual([]);
  });

  it('reads the rule of a server that sends no code', () => {
    expect(weighingFormats([line('', 'VFF', 80)])).toHaveLength(1);
  });
});

describe('rankingLines', () => {
  it('keeps what is no format, in the order the server gave', () => {
    const quality = line('quality', '1080p', 3);
    const revision = line('revision', 'proper', 0);

    expect(rankingLines([quality, line('format', 'VFF', 80), revision])).toEqual([
      quality,
      revision,
    ]);
  });
});
