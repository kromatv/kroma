import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { measureDuplicates } from './dry-command';
import { captureTool } from './tool';

const tree = vi.hoisted(() => ({ root: '' }));

vi.mock('./tool', () => ({ captureTool: vi.fn() }));
vi.mock('./root', () => ({
  get root() {
    return tree.root;
  },
}));

const scanner = vi.mocked(captureTool);

const found = (left: string, right: string) =>
  `{:score 0.9 :language "typescript"
    :left {:file "${left}" :start-line 1 :end-line 9}
    :right {:file "${right}" :start-line 1 :end-line 9}}`;

const example = (path: string) => `packages/cli/examples/${path}.ts`;

function answer(edn: string) {
  scanner.mockImplementation((at) => {
    writeFileSync(join(at.metrics, 'dry.edn'), edn);
    return Promise.resolve({ exitCode: 0, stdout: '', stderr: '' });
  });
}

beforeEach(() => {
  tree.root = mkdtempSync(join(tmpdir(), 'kroma-dry-command-'));
  mkdirSync(join(tree.root, '.metrics'));
});

afterEach(() => {
  rmSync(tree.root, { recursive: true, force: true });
  scanner.mockReset();
});

describe('measureDuplicates', () => {
  it('hands the scanner the files to compare and sets test pairs apart', async () => {
    const [production, test] = [found('a.ts', 'b.ts'), found('a.ts', 'c.stories.tsx')];
    answer(`{:candidates [${production} ${test}]}`);

    const split = await measureDuplicates(['a.ts', 'b.ts', 'c.stories.tsx']);

    expect(scanner.mock.calls[0]?.slice(1)).toEqual([
      'fast_dry',
      ['--edn', '--threshold', '0.8', 'a.ts', 'b.ts', 'c.stories.tsx'],
    ]);
    expect(split.production.map(({ right }) => right.file)).toEqual(['b.ts']);
    expect(split.test.map(({ right }) => right.file)).toEqual(['c.stories.tsx']);
  });

  it('compares a module kroma create copies out with itself only', async () => {
    const [diary, page, week] = [example('diary/a'), example('diary/b'), example('week/a')];
    answer(
      `{:candidates [${found(diary, page)} ${found(diary, week)} ${found('lights.ts', diary)}]}`,
    );

    const split = await measureDuplicates([diary, page, week, 'lights.ts']);

    expect(split.production.map(({ right }) => right.file)).toEqual([page]);
  });

  it('finds nothing among no files, without a scanner that would read the whole tree', async () => {
    const split = await measureDuplicates([]);

    expect(split).toEqual({ production: [], test: [] });
    expect(scanner).not.toHaveBeenCalled();
  });

  it('says why the scanner stopped', async () => {
    scanner.mockResolvedValue({ exitCode: 2, stdout: '', stderr: 'no such file\n' });

    await expect(measureDuplicates(['a.ts'])).rejects.toThrow('dryer exited 2: no such file');
  });
});
