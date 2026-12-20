import { describe, expect, it } from 'vitest';
import {
  anyInTurn,
  changedLines,
  checkSurvivors,
  coverageFlag,
  type MutationRun,
  mutableChanges,
  mutationRuns,
  mutatorArguments,
  runsOver,
  survivedBy,
} from './mutate';

const TRACKED = [
  'modules/tv.kroma.torrents/server/Cargo.toml',
  'modules/tv.kroma.torrents/server/src/dtos.rs',
  'modules/tv.kroma.torrents/server/src/tests.rs',
  'modules/tv.kroma.torrents/ui/src/page.tsx',
  'packages/core/src/hevc.fixtures.ts',
  'packages/core/src/hevc.test.ts',
  'packages/core/src/hevc.ts',
  'server/crates/kroma-domain/src/reports.rs',
];

describe('runsOver', () => {
  it('gives each language one run, with room for a busy machine and for a Rust build', () => {
    expect(runsOver(['packages/core/src/hevc.ts', 'server/src/main.rs', 'README.md'])).toEqual([
      { language: 'typescript', files: ['packages/core/src/hevc.ts'], timeoutFactor: 10 },
      { language: 'rust', files: ['server/src/main.rs'], timeoutFactor: 3 },
    ]);
  });

  it('gives no run when nothing is TypeScript or Rust', () => {
    expect(runsOver(['README.md'])).toEqual([]);
  });
});

describe('mutationRuns', () => {
  it('mutates the source files under the paths, never a test or a fixture', () => {
    const runs = mutationRuns(['./packages/core/', 'modules/tv.kroma.torrents'], TRACKED);

    expect(runs.map((run) => run.files)).toEqual([
      ['modules/tv.kroma.torrents/ui/src/page.tsx', 'packages/core/src/hevc.ts'],
      ['modules/tv.kroma.torrents/server/src/dtos.rs'],
    ]);
  });

  it('refuses a path with nothing to mutate', () => {
    expect(() => mutationRuns(['packages/ui/'], TRACKED)).toThrow(
      /no measured source file under packages\/ui/,
    );
  });
});

describe('changedLines', () => {
  it('lists every line a modified file changed, and leaves an added file to be mutated whole', () => {
    const changes = [
      {
        file: 'a.ts',
        added: false,
        lines: [
          { start: 3, end: 5 },
          { start: 9, end: 9 },
        ],
      },
      { file: 'b.ts', added: true, lines: [{ start: 1, end: Number.MAX_SAFE_INTEGER }] },
      { file: 'c.ts', added: false, lines: [] },
    ];

    expect(changedLines(changes)).toEqual({ 'a.ts': [3, 4, 5, 9], 'c.ts': [] });
  });
});

describe('mutatorArguments', () => {
  it('puts the options first, the caller options after them, and the files last', () => {
    const run: MutationRun = {
      language: 'typescript',
      files: ['packages/core/src/hevc.ts'],
      timeoutFactor: 10,
    };

    expect(mutatorArguments(run, '--use-existing-coverage', ['--mutate-all'])).toEqual([
      '--use-existing-coverage',
      '--timeout-factor',
      '10',
      '--mutate-all',
      'packages/core/src/hevc.ts',
    ]);
  });
});

describe('survivedBy', () => {
  it('reads 0 as every mutant killed and 3 as a survivor', () => {
    expect(survivedBy(0, { language: 'rust' })).toBe(false);
    expect(survivedBy(3, { language: 'rust' })).toBe(true);
  });

  it('throws on any other exit, naming the language', () => {
    expect(() => survivedBy(2, { language: 'typescript' })).toThrow(
      'mutator exited 2 on typescript',
    );
  });
});

describe('coverageFlag', () => {
  const run: MutationRun = { language: 'typescript', files: ['a.ts', 'b.ts'], timeoutFactor: 10 };

  it('uses the existing report when it holds one of the files', () => {
    expect(coverageFlag(run, (file) => file === 'b.ts')).toBe('--use-existing-coverage');
  });

  it('runs every site when the report holds none of them', () => {
    expect(coverageFlag(run, () => false)).toBe('--no-coverage');
  });
});

describe('anyInTurn', () => {
  it('runs every item one after the other, even after one returned true', async () => {
    const events: string[] = [];
    const each = async (item: number) => {
      events.push(`start ${item}`);
      await new Promise((resolve) => {
        setTimeout(resolve, 3 - item);
      });
      events.push(`end ${item}`);
      return item === 1;
    };

    const any = await anyInTurn([1, 2], each);

    expect(any).toBe(true);
    expect(events).toEqual(['start 1', 'end 1', 'start 2', 'end 2']);
  });

  it('is false when nothing returned true, or when there was nothing to run', async () => {
    await expect(anyInTurn([1, 2], () => Promise.resolve(false))).resolves.toBe(false);
    await expect(anyInTurn([], () => Promise.resolve(true))).resolves.toBe(false);
  });

  it('keeps a true from an earlier item when a later one is false', async () => {
    await expect(anyInTurn([true, false], (item) => Promise.resolve(item))).resolves.toBe(true);
  });
});

describe('checkSurvivors', () => {
  it('fails a run over the changed lines that left a mutant alive', () => {
    expect(() => checkSurvivors({ changed: true, survived: true })).toThrow(
      'a mutant of a changed line survived',
    );
  });

  it('only reports otherwise', () => {
    expect(() => checkSurvivors({ changed: false, survived: true })).not.toThrow();
    expect(() => checkSurvivors({ changed: true, survived: false })).not.toThrow();
  });
});

const change = (file: string) => ({ file, added: false, lines: [{ start: 1, end: 2 }] });

describe('mutableChanges', () => {
  it('keeps the measured source files and drops tests, test support and other files', () => {
    const changes = [
      change('packages/core/src/hevc.ts'),
      change('packages/core/src/hevc.test.ts'),
      change('packages/core/src/hevc.fixtures.ts'),
      change('packages/ui/src/components/atoms/button/button.demo.tsx'),
      change('README.md'),
      change('server/src/main.rs'),
    ];

    expect(mutableChanges(changes).map((kept) => kept.file)).toEqual([
      'packages/core/src/hevc.ts',
      'server/src/main.rs',
    ]);
  });
});
