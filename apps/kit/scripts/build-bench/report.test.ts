import { describe, expect, it } from 'vitest';
import { changeReport, costReport } from './report';
import type { Benched, Run } from './result';

const run = (over: Partial<Run> = {}): Run => ({
  build: 20_000,
  jsGzip: 2048,
  css: 1024,
  first: 30_000,
  again: 2000,
  saves: [{ what: 'a colour', took: 400, reloads: 0 }],
  ...over,
});

const benched = (name: string, ...runs: Run[]): Benched => ({ name, runs });

describe('costReport', () => {
  it('gives the middle of the runs', () => {
    const report = costReport(
      benched('here', run({ build: 50_000 }), run(), run({ build: 19_000 })),
    );

    expect(report).toContain('# Web client, here');
    expect(report).toContain('| Production build | 20.00 s |');
    expect(report).toContain('| JavaScript, gzipped | 2.0 kB |');
    expect(report).toContain('| Save a colour | 0.40 s |');
    expect(report).not.toContain('reloads');
  });
});

describe('changeReport', () => {
  it('sets two copies side by side, and says where a save reloads the page', () => {
    const before = benched('main', run({ saves: [{ what: 'a colour', took: 4000, reloads: 5 }] }));

    const report = changeReport(before, benched('here', run({ build: 10_000 })));

    expect(report).toContain('| Production build | 20.00 s | 10.00 s | -50.0% |');
    expect(report).toContain('| Save a colour | 4.00 s | 0.40 s | -90.0% |');
    expect(report).toContain('The page reloads in main on saving a colour.');
    expect(report).not.toContain('reloads in here');
  });

  it('says so when a page never showed what was saved', () => {
    const before = benched('main', run({ saves: [{ what: 'a colour', took: null, reloads: 0 }] }));

    const report = changeReport(before, benched('here', run()));

    expect(report).toContain('| Save a colour | never | 0.40 s |  |');
  });
});
