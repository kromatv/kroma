import { dirname, join } from 'node:path';
// With its extension: Node itself loads this module and does not guess one.
import { scanSources, statLine } from '../cache/source-fingerprint.ts';
import { readStoryMdxCode } from './story-code-read.ts';
import { cachedVirtualModule } from '../cache/virtual-cache.ts';

export type { StoryCode, StoryCodes } from './story-code-read.ts';
export { readStoryMdxCode };

export interface StoryCodeOptions {
  tsconfig: string;
  // The checkout the keys are relative to.
  repo: string;
  // Defaults to the kit's own.
  include?: (fileName: string) => boolean;
  // Defaults to what `include` accepts.
  watch?: (fileName: string) => boolean;
}

const DEFAULT_INCLUDE = (fileName: string): boolean =>
  fileName.includes('/packages/ui/src/') && fileName.endsWith('.story.mdx');

/**
 * Serves `virtual:kroma-story-code`: what each story declares about itself -
 * its name, its group and the other names it answers to - keyed by
 * repository-relative path.
 *
 * They are the half a workbench needs BEFORE it loads anything: authored in the
 * story file rather than implied by where it sits, so a list of every component
 * costs one small map here instead of executing all of them. The scenes and
 * their source are not read here - the compiler embeds those in each story's
 * own module (see story-scenes.mjs).
 *
 * Cached on disk against the story files' paths, sizes and mtimes. A story that
 * cannot be read ships nothing rather than failing the build, which is also
 * what every Metro build sees.
 */
export function storyCode(options: StoryCodeOptions): import('vite').Plugin {
  const include = options.include ?? DEFAULT_INCLUDE;
  const files = () => scanSources(join(dirname(options.tsconfig), 'src'), include).catch(() => []);
  return cachedVirtualModule({
    id: 'story-code',
    virtual: 'virtual:kroma-story-code',
    binding: 'STORY_CODE',
    version: 6,
    fingerprint: async () => (await Promise.all((await files()).map(statLine))).join('\n'),
    read: async () => readStoryMdxCode(options.repo, await files()),
    watch: options.watch ?? include,
  });
}
