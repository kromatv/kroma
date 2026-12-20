import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import fsp from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { overrideSource } from './source-override';

describe('overrideSource', () => {
  let dir = '';
  let mutated = '';
  let other = '';

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kroma-override-'));
    mutated = join(dir, 'mutated.ts');
    other = join(dir, 'other.ts');
    writeFileSync(mutated, 'on disk');
    writeFileSync(other, 'untouched');
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('serves the mutant for its file and the disk for every other file', async () => {
    const override = overrideSource();
    override.set(mutated, 'mutant');

    const read = [await fsp.readFile(mutated, 'utf-8'), await fsp.readFile(other, 'utf-8')];
    override.restore();

    expect(read).toEqual(['mutant', 'untouched']);
  });

  it('serves the disk again once the mutant is cleared, and after a restore', async () => {
    const override = overrideSource();
    override.set(mutated, 'mutant');
    override.set(mutated, null);

    const cleared = await fsp.readFile(mutated, 'utf-8');
    override.set(mutated, 'mutant');
    override.restore();

    expect([cleared, await fsp.readFile(mutated, 'utf-8')]).toEqual(['on disk', 'on disk']);
  });
});
