import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readStoryMdxCode, type StoryCodes } from './story-code-read';

function open(files: Record<string, string>): string {
  const repo = mkdtempSync(join(tmpdir(), 'kroma-story-code-'));
  mkdirSync(join(repo, 'src'), { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(join(repo, 'src', name), text);
  }
  return repo;
}

async function read(files: Record<string, string>): Promise<StoryCodes> {
  const at = open(files);
  return readStoryMdxCode(
    at,
    Object.keys(files).map((name) => join(at, 'src', name)),
  );
}

const DECLARED = [
  "import { defineStory } from '@kromatv/workbench/story';",
  '',
  "export const story = defineStory({ name: 'ListRow', group: 'Layout', args: { a: 1 } });",
  '',
  'The row.',
  '',
].join('\n');

describe('readStoryMdxCode', () => {
  it('reads the name and group off the declaration, keyed repo-relative', async () => {
    const codes = await read({ 'list-row.story.mdx': DECLARED });
    expect(codes['src/list-row.story.mdx']).toEqual({ name: 'ListRow', group: 'Layout' });
  });

  it.each([
    [
      'a declaration written without the helper',
      "export const story = { group: 'Media' };",
      { group: 'Media' },
    ],
    [
      'the other names a story answers to beside its name',
      "export const story = defineStory({ name: 'Drawer', aka: ['Sheet'] });",
      { name: 'Drawer', aka: ['Sheet'] },
    ],
    [
      'no other names it could only know by running the module',
      "export const story = defineStory({ group: 'Overlays', aka: [SHEET] });",
      { group: 'Overlays' },
    ],
    [
      'a story declared after what it is made of',
      "export const SIZES = [1];\n\nexport const [a] = SIZES, story = { ...base, group: 'Input' };",
      { group: 'Input' },
    ],
  ])('reads %s', async (_what, declared, identity) => {
    const codes = await read({ 'one.story.mdx': `${declared}\n\nProse.\n` });

    expect(codes).toEqual({ 'src/one.story.mdx': identity });
  });

  it.each([
    ['a file it cannot compile', '<Unclosed\n'],
    ['a document with no declaration', 'Just prose.\n'],
    ['a story made elsewhere', 'export const story = make;\n'],
    ['a story that names itself nowhere', 'export const story = defineStory({ args: {} });\n'],
  ])('ships nothing for %s, rather than failing the build', async (_what, text) => {
    expect(await read({ 'silent.story.mdx': text })).toEqual({});
  });
});
