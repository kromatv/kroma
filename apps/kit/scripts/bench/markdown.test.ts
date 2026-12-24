import { describe, expect, it } from 'vitest';
import { changeReport, costReport } from './markdown';
import type { BuildResult, Measured } from './result';

const WEIGHT = { js: 4096, jsGzip: 2048, css: 1024 };

type Scenes = Measured['runs'][number]['scenes'];

const on = (surface: string, scenes: Scenes, failed = {}): Measured => ({
  surface,
  runs: [{ yardstick: 1, scenes, failed }],
});

const result = (over: Partial<BuildResult>): BuildResult => ({
  name: 'main',
  weight: WEIGHT,
  measured: [],
  ...over,
});

describe('costReport', () => {
  it('lists what costs the most first, with the total and the weight', () => {
    const report = costReport(
      result({
        measured: [
          on('phone', [
            { id: 'card', mount: 1, update: 0.5 },
            { id: 'row', mount: 0.5, update: 1.5 },
            { id: 'player', mount: 4, update: 1.5 },
          ]),
        ],
      }),
    );

    expect(report).toBe(`# Kit performance, main

JavaScript 2.0 kB gzipped, CSS 1.0 kB.

## phone

Every component once: 5.50 ms to appear, 3.50 ms to render again.

| Component | Appears | Renders again |
| --- | ---: | ---: |
| player | 4.00 ms | 1.50 ms |
| row | 0.50 ms | 1.50 ms |
| card | 1.00 ms | 0.50 ms |
`);
  });

  it('says why a component was not measured', () => {
    const report = costReport(result({ measured: [on('tv', [], { player: 'no video' })] }));

    expect(report).toContain('Not measured:\n\n- player: no video\n');
  });

  it('has no weight for an app that was already installed', () => {
    expect(costReport(result({ weight: null }))).toBe('# Kit performance, main\n');
  });
});

const card = (mount: number) => [on('desktop', [{ id: 'card', mount, update: 0 }])];

const television = (badge: number, player: number) => [
  on('tv', [
    { id: 'badge', mount: badge, update: 0 },
    { id: 'player', mount: player, update: 0 },
    { id: 'card', mount: 1, update: 0 },
  ]),
];

const runs = (...mounts: number[]) =>
  result({
    measured: [{ surface: 'tv', runs: mounts.flatMap((mount) => card(mount)[0]?.runs ?? []) }],
  });

describe('changeReport', () => {
  it('sets two builds side by side', () => {
    const report = changeReport(
      result({ measured: card(2) }),
      result({
        name: 'the working tree',
        weight: { js: 2048, jsGzip: 2048, css: 1536 },
        measured: card(1),
      }),
    );

    expect(report).toBe(`# Kit performance, main to the working tree

| Build | Before | After | Change |
| --- | ---: | ---: | ---: |
| JavaScript | 4.0 kB | 2.0 kB | -50.0% |
| JavaScript, gzipped | 2.0 kB | 2.0 kB | 0.0% |
| CSS | 1.0 kB | 1.5 kB | +50.0% |

## desktop

| Every component once | Before | After | Change |
| --- | ---: | ---: | ---: |
| Appears | 2.00 ms | 1.00 ms | -50.0% |
| Renders again | 0.00 ms | 0.00 ms | 0.0% |

| Component appears | Before | After | Change |
| --- | ---: | ---: | ---: |
| card | 2.00 ms | 1.00 ms | -50.0% |
`);
  });

  it('lists the largest move first, and nothing that stayed', () => {
    const report = changeReport(
      result({ measured: television(1, 5) }),
      result({ measured: television(3, 6) }),
    );

    expect(report).toContain('| badge | 1.00 ms | 3.00 ms | +200.0% |\n| player |');
    expect(report).not.toContain('| card |');
  });

  it('counts a component that is new from nothing', () => {
    const report = changeReport(
      result({ measured: [on('tv', [])] }),
      result({ measured: television(1, 5) }),
    );

    expect(report).toContain('| badge | 0.00 ms | 1.00 ms |');
  });

  it('lists no move that the runs of one build show as well', () => {
    const report = changeReport(runs(1, 1, 5), runs(4, 4, 4));

    expect(report).toContain('No component moved');
  });

  it('says so when no component moved', () => {
    const same = result({ measured: card(1) });

    expect(changeReport(same, same)).toContain('No component moved');
  });

  it('leaves out a surface only one of them ran on, and a weight only one has', () => {
    const report = changeReport(result({ weight: null }), result({ measured: card(1) }));

    expect(report).toBe('# Kit performance, main to main\n');
  });
});
