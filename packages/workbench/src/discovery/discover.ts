// A `*.story.mdx` or a `*.demo.tsx` anywhere is found. The glob itself is in the host:
// `import.meta.glob` and `require.context` resolve against the file that writes them.

import type { ComponentType } from 'react';
import { attachDemos, type DemoFile } from './demos';
import { type PropDocs, propSections } from '../story/props';
import { attachTiers, orderStories, pathsEnding } from '../story/registry';
import type { Story } from '../story/story';
import { STORY_MDX, type StoryMdxModule, storyFromMdx } from '../story/story-mdx';

/** Narrows `import.meta.glob` (a Vite compile-time transform with no runtime
 * types) to the two shapes a host needs, so a package also built by Metro
 * doesn't need `vite/client` in its tsconfig. */
interface GlobHost {
  glob(pattern: string, options: { eager: true; query: '?raw'; import: 'default' }): Sources;
  glob(pattern: string, options: { eager: true }): Modules;
}

interface Module {
  default: unknown;
}

type Modules = Record<string, Module>;
type Sources = Record<string, string>;

interface Context {
  keys(): string[];
  <T>(id: string): T;
}

/** The two file names discovery answers to: a story, and a worked demo beside
 * it. */
const DEMO = '.demo.tsx';

// The two bundlers differ only in how a module is fetched; Metro gives no source text and no prop
// docs.
type ModuleAt = <T>(path: string) => T;

function assemble(
  found: readonly string[],
  moduleAt: ModuleAt,
  sources: Sources,
  props: PropDocs,
): readonly Story[] {
  const demos: DemoFile[] = pathsEnding(found, DEMO).map((path) => ({
    path,
    component: moduleAt<{ default: ComponentType }>(path).default,
    source: sources[path],
  }));
  const paths = pathsEnding(found, STORY_MDX);
  const stories = paths.map((path) => {
    const story = storyFromMdx(moduleAt<StoryMdxModule>(path), path);
    // A story beside `button.component.tsx` is `Button`, and the parts of a compound one are the
    // keys under it.
    const documented = propSections(story.name, props);
    return { ...story, ...(documented.length ? { props: documented } : null), path };
  });
  return attachDemos(orderStories(attachTiers(stories, paths)), demos);
}

/** Assembles the registry from Vite's globs: `sources` (the `?raw` text glob)
 * gives a demo its code panel; `props` documents a component matched by name.
 * A `.story.mdx` arrives in `modules` as a module carrying its document, its
 * declaration and its lifted scenes, because that is what MDX compiles it to. */
function discoverVite(
  modules: Modules,
  sources: Sources = {},
  props: PropDocs = {},
): readonly Story[] {
  return assemble(Object.keys(modules), <T>(path: string) => modules[path] as T, sources, props);
}

/** Assembles the registry from Metro's context. A demo renders without a code
 * panel and the Props tab stays empty, since Metro can't hand a module its own
 * TEXT, rather than either carrying a stale hand-written copy. A `.story.mdx`
 * is not that case: its document AND its scenes' source travel inside the
 * compiled module, so both are whole here. */
function discoverMetro(context: Context): readonly Story[] {
  return assemble(context.keys(), context, {}, {});
}

export type { Context, GlobHost, Modules, PropDocs, Sources };
export { DEMO, discoverMetro, discoverVite, STORY_MDX };
