import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';
import { root } from '../../root';
import { SDK } from '../manifest';
import { type Author, createModule, installRunner, tarballIn } from '../smoke-author';
import { breaksBetween } from './breaks';
import { NOTES, notesIn, unexplained } from './notes';
import type { Break } from './refusals';
import { hotfixLine, newestOf, releasesOnNpm } from './releases';
import { report } from './report';

const RELEASED = 'released-sdk';

async function breaksSince(released: string, out: string): Promise<Break[]> {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-sdk-breaks-'));
  const author: Author = { dir, tarball: tarballIn(out), rust: false };
  try {
    await installRunner(author);
    const project = await createModule(author, 'tv.kroma.breaks', ['--kind', 'ui']);
    await $`bun add ${RELEASED}@npm:${SDK}@${released}`.cwd(project);
    const installed = (name: string) => join(project, 'node_modules', name);
    return await breaksBetween({ released: installed(RELEASED), now: installed(SDK) }, project);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export interface BreaksOptions {
  /** Where the SDK was staged. */
  out: string;
  /** The branch the change goes to. */
  ref: string;
}

/** Compares the staged SDK with the last one on npm, and refuses what a page
 *  would lose unless a note says how to adapt. A hotfix may break nothing. */
export async function breaks({ out, ref }: BreaksOptions): Promise<void> {
  const line = hotfixLine(ref);
  const released = newestOf(await releasesOnNpm(fetch), line);
  const found = await breaksSince(released, out);
  const notes = notesIn(readFileSync(join(root, NOTES), 'utf8'));
  const refused = line === undefined ? unexplained(found, notes, released) : found;
  if (refused.length > 0) {
    const what =
      line === undefined
        ? `break pages made for ${SDK} ${released}. Keep them, or name them in ${NOTES}`
        : `break pages made for ${SDK} ${released}, which a hotfix may not do`;
    throw new Error(`sdk breaks: these ${what}:\n${report(refused)}`);
  }
  console.log(`sdk breaks: ${found.length} since ${released}, all explained in ${NOTES}`);
}
