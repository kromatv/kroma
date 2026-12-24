import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

export const SPEC_DIR = join(import.meta.dir, '..');

const ROOT_SKIP = new Set(['README.md', 'INDEX.md']);

export interface Chapter {
  path: string;
  space: string;
  lines: string[];
}

function spaceOf(path: string): string {
  const [first = '', ...below] = path.split(sep);
  return below.length > 0 ? first : first.replace(/\.md$/, '');
}

const isChapter = (path: string): boolean => path.endsWith('.md') && !ROOT_SKIP.has(path);

async function chapterPaths(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const here = entries
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(SPEC_DIR, join(dir, entry.name)))
    .filter(isChapter);
  const below = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && entry.name !== 'scripts')
      .map((entry) => chapterPaths(join(dir, entry.name))),
  );
  return [...here, ...below.flat()].sort((a, b) => a.localeCompare(b));
}

/** Every chapter under docs/spec/, without the two root artefacts. */
export async function chapters(): Promise<Chapter[]> {
  const paths = await chapterPaths(SPEC_DIR);
  return Promise.all(
    paths.map(async (path) => ({
      path,
      space: spaceOf(path),
      lines: (await readFile(join(SPEC_DIR, path), 'utf8')).split('\n'),
    })),
  );
}
