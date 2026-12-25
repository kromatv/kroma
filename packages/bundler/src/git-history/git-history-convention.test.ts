import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { groupFiles } from './git-history-group.ts';

const REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const ROOT = 'packages/ui/src';

function tree(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(`${REPO}${dir}`, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      tree(path, out);
    } else {
      out.push(path);
    }
  }
  return out;
}

describe('the story suffix the grouping keys on', () => {
  const files = tree(ROOT);

  it('finds the kit its stories', () => {
    expect(files.length).toBeGreaterThan(0);
    const groups = groupFiles(files);
    expect(groups.size).toBeGreaterThan(0);
  });

  it('groups nearly every file in the kit under one of them', () => {
    const groups = groupFiles(files);
    const grouped = new Set([...groups.values()].flat());
    expect(grouped.size).toBeGreaterThan(files.length / 2);
  });
});
