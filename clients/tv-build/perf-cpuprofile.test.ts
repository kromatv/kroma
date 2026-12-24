import { describe, expect, it } from 'vitest';
import { bottomUp, type CpuProfile, type CpuProfileNode } from './perf-cpuprofile';

const node = (id: number, functionName: string, script = ''): CpuProfileNode => ({
  id,
  callFrame: { functionName, url: script && `https://tv.test/assets/${script}`, lineNumber: 41 },
});

const profile = (over: Partial<CpuProfile> = {}): CpuProfile => ({
  nodes: [node(1, 'layout', 'app.js'), node(2, 'paint')],
  startTime: 1_000_000,
  endTime: 1_100_000,
  samples: [1, 2, 1],
  timeDeltas: [10_000, 20_000, 40_000],
  ...over,
});

describe('bottomUp', () => {
  it('credits each sample to the function it hit, the slowest first', () => {
    expect(bottomUp(profile())).toEqual([
      { label: 'layout  app.js:42', ms: 50, pct: 50 },
      { label: 'paint', ms: 20, pct: 20 },
    ]);
  });

  it('puts the slowest function first when it was sampled last', () => {
    const rows = bottomUp(profile({ samples: [2, 1], timeDeltas: [1_000, 9_000] }));

    expect(rows.map(({ label }) => label)).toEqual(['layout  app.js:42', 'paint']);
  });

  it('reads one function called from two places as one line', () => {
    const nodes = [node(1, 'render', 'a.js'), node(2, 'render', 'a.js')];

    expect(bottomUp(profile({ nodes }))).toEqual([{ label: 'render  a.js:42', ms: 70, pct: 70 }]);
  });

  it('names a function that has no name', () => {
    const rows = bottomUp(profile({ nodes: [node(1, '')], samples: [1], timeDeltas: [5_000] }));

    expect(rows).toEqual([{ label: '(anonymous)', ms: 5, pct: 5 }]);
  });

  it('counts only the samples taken inside a window, and shares out that window alone', () => {
    const window = { start: 1_030_000, end: 1_070_000 };

    expect(bottomUp(profile(), window)).toEqual([
      { label: 'layout  app.js:42', ms: 40, pct: 66.7 },
      { label: 'paint', ms: 20, pct: 33.3 },
    ]);
  });

  it('leaves out a sample past the end of the window', () => {
    const rows = bottomUp(profile(), { start: 1_000_000, end: 1_030_000 });

    expect(rows.map(({ ms }) => ms)).toEqual([20, 10]);
  });

  it('shares out at least one millisecond of an almost empty window', () => {
    const rows = bottomUp(profile({ samples: [1], timeDeltas: [500] }), {
      start: 1_000_000,
      end: 1_100_000,
    });

    expect(rows).toEqual([{ label: 'layout  app.js:42', ms: 1, pct: 50 }]);
  });

  it('counts a clock that went backwards as no time', () => {
    const rows = bottomUp(profile({ samples: [1, 2], timeDeltas: [-4_000, 8_000] }));

    expect(rows).toEqual([
      { label: 'paint', ms: 8, pct: 8 },
      { label: 'layout  app.js:42', ms: 0, pct: 0 },
    ]);
  });

  it('skips a sample of a node the profile does not list', () => {
    expect(bottomUp(profile({ samples: [9, 2], timeDeltas: [50_000, 20_000] }))).toEqual([
      { label: 'paint', ms: 20, pct: 20 },
    ]);
  });

  it('takes a sample with no recorded gap as no time', () => {
    expect(bottomUp(profile({ samples: [2], timeDeltas: [] }))).toEqual([
      { label: 'paint', ms: 0, pct: 0 },
    ]);
  });

  it('has nothing to say about a run that took no sample', () => {
    const { nodes, startTime, endTime } = profile();

    expect(bottomUp({ nodes, startTime, endTime })).toEqual([]);
  });

  it('shares out at least a microsecond of a run that lasted none', () => {
    const rows = bottomUp(profile({ endTime: 1_000_000, samples: [2], timeDeltas: [1] }));

    expect(rows).toEqual([{ label: 'paint', ms: 0, pct: 100 }]);
  });
});
