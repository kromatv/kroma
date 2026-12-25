// Builds the list from the paths and from what the build read out of the files
// (`virtual:kroma-story-code`), and fetches a module when it is opened. A build that read nothing
// falls back to the file's name.

import type { ComponentType } from 'react';
import { attachDemos, type DemoFile, demoOwner } from './demos';
import { DEMO } from './discover';
import type { StoryEntry } from './entry';
import { type PropDocs, propSections } from '../story/props';
import { nameFromPath, orderStories, pathsEnding, slug, tierFor } from '../story/registry';
import type { Story } from '../story/story';
import { codeAt, type StoryCode, type StoryCodes } from './story-code';
import { STORY_MDX, type StoryMdxModule, storyFromMdx } from '../story/story-mdx';

/** `import.meta.glob(pattern)` with no `eager`: one loader per matched file. */
type Loaders = Record<string, () => Promise<unknown>>;

/** The same glob through `?raw`, which is how a demo gets its code panel. */
type SourceLoaders = Record<string, () => Promise<string>>;

/** What a host hands the lazy index. Only `modules` is required; a workbench
 * missing any of the rest degrades exactly as Metro's does - no code panel, no
 * Props tab, sections read off the file names. */
interface LazyRegistry {
  /** `import.meta.glob('#ui/**\/*.{story.mdx,demo.tsx}')`. */
  modules: Loaders;
  /** The demos again, through `?raw`. */
  sources?: SourceLoaders;
  /** `virtual:kroma-story-code`: every story's declared name and group. This is
   *  the index. */
  codes?: StoryCodes;
  /** `virtual:kroma-props`, fetched with the first story rather than at start-up
   *  - it is the largest single thing the build emits and no list needs it. */
  props?: () => Promise<PropDocs>;
}

interface Row extends Pick<Story, 'id' | 'name' | 'group' | 'aka' | 'tier'> {
  path: string;
  demos: readonly string[];
}

// Sorts after every named section.
const UNFILED = 'Other';

function ownedBy(paths: readonly string[], owner: (path: string) => string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const path of paths) {
    const id = owner(path);
    const list = out.get(id);
    if (list) {
      list.push(path);
    } else {
      out.set(id, [path]);
    }
  }
  return out;
}

function loaderAt(modules: Loaders, path: string): () => Promise<unknown> {
  const at = modules[path];
  if (!at) {
    throw new Error(`No module was globbed at "${path}".`);
  }
  return at;
}

async function moduleAt<T>(modules: Loaders, path: string): Promise<T> {
  return (await loaderAt(modules, path)()) as T;
}

async function demoFile(registry: LazyRegistry, path: string): Promise<DemoFile> {
  const [module, source] = await Promise.all([
    moduleAt<{ default: ComponentType }>(registry.modules, path),
    registry.sources?.[path]?.(),
  ]);
  return { path, component: module.default, source };
}

// The row says who the story is, the module everything else.
async function compile(row: Row, registry: LazyRegistry): Promise<Story> {
  const [module, props, demos] = await Promise.all([
    moduleAt<StoryMdxModule>(registry.modules, row.path),
    registry.props?.() ?? Promise.resolve<PropDocs>({}),
    Promise.all(row.demos.map((path) => demoFile(registry, path))),
  ]);
  const story = storyFromMdx(module, row.path);
  const documented = propSections(story.name, props);
  const base = {
    ...story,
    ...(documented.length ? { props: documented } : null),
    id: row.id,
    tier: row.tier,
    path: row.path,
  };
  const [ready] = attachDemos([base], demos);
  return ready ?? base;
}

// The promise is kept, so a module is fetched once. A failure is not, so the next visit tries
// again.
function entryOf(row: Row, registry: LazyRegistry): StoryEntry {
  let pending: Promise<Story> | undefined;
  let done: Story | undefined;
  const listeners = new Set<() => void>();
  const announce = () => {
    for (const listener of listeners) {
      listener();
    }
  };
  return {
    id: row.id,
    name: row.name,
    group: row.group,
    aka: row.aka,
    tier: row.tier,
    path: row.path,
    ready: () => done,
    subscribe: (onChange: () => void) => {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    load: () => {
      pending ??= compile(row, registry).then(
        (story) => {
          done = story;
          announce();
          return story;
        },
        (error: unknown) => {
          pending = undefined;
          announce();
          throw error;
        },
      );
      return pending;
    },
  };
}

function rowAt(path: string, code: StoryCode | undefined): Omit<Row, 'demos'> {
  const name = code?.name ?? nameFromPath(path, STORY_MDX);
  const group = code?.group ?? UNFILED;
  return { id: slug(name), name, group, aka: code?.aka, tier: tierFor(path), path };
}

/**
 * The library as an index, with each story's module behind a `load()`.
 *
 * Everything a sidebar, a command palette and a source link ask for is here
 * from the first frame; opening a component is what fetches it. Ordered exactly
 * as `discoverVite` orders a registry, so the tree reads the same either way.
 */
function indexVite(registry: LazyRegistry): readonly StoryEntry[] {
  const paths = Object.keys(registry.modules);
  const codes = registry.codes ?? {};
  const rows = pathsEnding(paths, STORY_MDX).map((path) => rowAt(path, codeAt(codes, path)));
  const known = new Set(rows.map((row) => row.id));
  const demos = ownedBy(pathsEnding(paths, DEMO), (path) => demoOwner(path, known));
  return orderStories(rows).map((row) =>
    entryOf({ ...row, demos: demos.get(row.id) ?? [] }, registry),
  );
}

export type { LazyRegistry, Loaders, SourceLoaders };
export { indexVite };
