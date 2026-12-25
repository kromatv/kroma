import { stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
// With its extension: Node itself loads this module and does not guess one.
import { readPropDocs } from './props-read.ts';
import { scanSources, statLine } from '../cache/source-fingerprint.ts';
import { cachedVirtualModule } from '../cache/virtual-cache.ts';

export type { PropDoc, PropDocs } from './props-read.ts';
export { readPropDocs };

// An update of a dependency can change the type of an inherited prop.
async function lockfileOf(root: string): Promise<string> {
  for (let dir = root; ;) {
    const candidate = join(dir, 'bun.lock');
    const s = await stat(candidate).catch(() => null);
    if (s) {
      return candidate;
    }
    const up = dirname(dir);
    if (up === dir) {
      return candidate;
    }
    dir = up;
  }
}

async function fingerprint(
  tsconfig: string,
  include: (fileName: string) => boolean,
): Promise<string> {
  const root = dirname(tsconfig);
  const sources = await scanSources(join(root, 'src'), include);
  const lines = await Promise.all([tsconfig, await lockfileOf(root), ...sources].map(statLine));
  return lines.join('\n');
}

export interface PropDocsOptions {
  tsconfig: string;
  // Defaults to everything but tests and stories.
  include?: (fileName: string) => boolean;
  // Defaults to what `include` accepts.
  watch?: (fileName: string) => boolean;
}

const DEFAULT_INCLUDE = (fileName: string): boolean =>
  fileName.includes('/packages/ui/src/') &&
  /\.tsx?$/.test(fileName) &&
  !/\.(stories|demo|test|fixtures)\.tsx$/.test(fileName);

/**
 * Serves `virtual:kroma-props`: every component's props, read by the checker.
 *
 * Cached on disk against a fingerprint of the scanned sources: opening the
 * checker costs seconds, and most builds change no component.
 */
export function propDocs(options: PropDocsOptions): import('vite').Plugin {
  const include = options.include ?? DEFAULT_INCLUDE;
  return cachedVirtualModule({
    id: 'props-docs',
    virtual: 'virtual:kroma-props',
    binding: 'PROPS',
    version: 3,
    fingerprint: () => fingerprint(options.tsconfig, include),
    read: () => readPropDocs(options.tsconfig, include),
    watch: options.watch ?? include,
  });
}
