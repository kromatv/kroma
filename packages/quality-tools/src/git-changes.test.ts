import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { addedFile } from './changes';
import { gitIn, repository, write } from './git.fixture';
import { changedFiles, checkOutBase, mergeBase } from './git-changes';

const made: string[] = [];

async function repo(
  files: Readonly<Record<string, string>>,
): Promise<{ root: string; base: string }> {
  const root = await repository(files);
  made.push(root);
  return { root, base: (await gitIn(root, 'rev-parse', 'HEAD')).trim() };
}

afterEach(() => {
  for (const dir of made.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('mergeBase', () => {
  it('finds the commit a branch left its base at', async () => {
    const { root, base } = await repo({ 'a.ts': 'one\n' });
    write(root, { 'a.ts': 'two\n' });
    await gitIn(root, 'commit', '-q', '-am', 'next');

    expect(await mergeBase(root, base)).toBe(base);
  });

  it('names the ref it shares no commit with', async () => {
    const { root } = await repo({ 'a.ts': 'one\n' });

    await expect(mergeBase(root, 'missing')).rejects.toThrow(/no common commit with missing/);
  });
});

describe('changedFiles', () => {
  it('lists what the tree modifies, moves and adds, with the lines it changed', async () => {
    const { root, base } = await repo({
      'a.ts': 'one\ntwo\nthree\n',
      'b.ts': 'moved\n',
      'gone.ts': '1\n',
    });
    write(root, { 'a.ts': 'one\nTWO\nthree\n', 'staged.ts': 'new\n', z: 'untracked\n' });
    await gitIn(root, 'mv', 'b.ts', 'c.ts');
    await gitIn(root, 'rm', '-q', 'gone.ts');
    await gitIn(root, 'add', 'staged.ts');

    expect(await changedFiles(root, base)).toEqual([
      { file: 'a.ts', added: false, lines: [{ start: 2, end: 2 }] },
      { file: 'c.ts', added: false, lines: [], renamedFrom: 'b.ts' },
      { file: 'staged.ts', added: true, lines: [{ start: 1, end: 1 }] },
      addedFile('z'),
    ]);
  });
});

describe('checkOutBase', () => {
  it('writes the base version of each changed file at the path it has now', async () => {
    const { root, base } = await repo({ 'a.ts': 'one\n', 'b.ts': 'moved\n' });
    write(root, { 'a.ts': 'two\n' });
    const into = mkdtempSync(join(tmpdir(), 'kroma-quality-into-'));
    made.push(into);
    const changes = [
      { file: 'a.ts', added: false, lines: [] },
      { file: 'sub/c.ts', added: false, lines: [], renamedFrom: 'b.ts' },
    ];

    await checkOutBase({ root, base, into }, changes);

    expect(['a.ts', 'sub/c.ts'].map((file) => readFileSync(join(into, file), 'utf8'))).toEqual([
      'one\n',
      'moved\n',
    ]);
    expect(readFileSync(join(root, 'a.ts'), 'utf8')).toBe('two\n');
    expect(await gitIn(root, 'status', '--porcelain')).toBe(' M a.ts\n');
  });

  it('writes nothing when no file changed', async () => {
    const { root, base } = await repo({ 'a.ts': 'one\n' });
    const into = mkdtempSync(join(tmpdir(), 'kroma-quality-into-'));
    made.push(into);

    await checkOutBase({ root, base, into }, []);

    expect(readdirSync(into)).toEqual([]);
  });
});
