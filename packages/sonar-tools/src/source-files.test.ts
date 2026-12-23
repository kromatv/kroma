import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sourceFiles } from './source-files';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'source-files-'));
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('sourceFiles', () => {
  it('walks what a person wrote and skips what was hidden, installed or built', () => {
    const files = [
      'a.ts',
      'src/deep/b.ts',
      '.github/ci.yml',
      '.env',
      '.git/HEAD',
      'x/node_modules/y/index.js',
      'x/dist/out.js',
      'x/target/debug',
    ];
    for (const file of files) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), '');
    }

    const found = sourceFiles(dir).map((path) => relative(dir, path));

    expect(found.sort()).toEqual(['.github/ci.yml', 'a.ts', 'src/deep/b.ts']);
  });
});
