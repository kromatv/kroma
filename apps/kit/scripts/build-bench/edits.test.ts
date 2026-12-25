import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WORKING_TREE } from '../bench/builds';
import { EDITS } from './edits';

describe('the files that are saved', () => {
  it.each(EDITS)('$file still says what the command replaces', ({ file, from, to, shown }) => {
    const source = readFileSync(join(WORKING_TREE.repo, file), 'utf8');

    expect(source.split(from).length).toBeGreaterThan(1);
    expect(to(21)).toContain('21');
    expect(shown(21)).toContain('21');
  });
});
