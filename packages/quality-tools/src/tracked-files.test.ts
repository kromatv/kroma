import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repository, write } from './git.fixture';
import { measuredSources, trackedFiles } from './tracked-files';

describe('trackedFiles', () => {
  it('lists the files git tracks that are still on disk', async () => {
    const root = await repository({ 'a.ts': '', 'gone.ts': '', 'sub/b.rs': '', x: '' });
    rmSync(join(root, 'gone.ts'));
    write(root, { 'untracked.ts': '' });

    expect(await trackedFiles(root)).toEqual(['a.ts', 'sub/b.rs', 'x']);
  });
});

describe('measuredSources', () => {
  it('narrows the tracked sources to the given paths, and refuses a path that holds none', async () => {
    const root = await repository({
      'packages/a/src/a.ts': '',
      'packages/a/src/a.test.ts': '',
      'README.md': '',
    });

    expect(await measuredSources(root, ['packages/a'])).toEqual(['packages/a/src/a.ts']);
    await expect(measuredSources(root, ['docs'])).rejects.toThrow(/no measured source file/);
  });
});
