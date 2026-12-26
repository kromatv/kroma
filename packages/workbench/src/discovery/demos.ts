// A demo is one file beside its component, `<story>.<demo>.demo.tsx`: its name gives the story and
// the tab, the comment above the default export the prose, and the file the sample. Metro cannot
// read a file as text, so a television shows no code.

import { type ComponentType, createElement } from 'react';
import type { DemoDef, Story } from '../story/story';

interface DemoFile {
  path: string;
  component: ComponentType;
  source?: string;
}

interface DiscoveredDemo extends DemoDef {
  story: string;
}

// A dot between the two, as both are kebab-case.
function demoKey(path: string): { story: string; slug: string } {
  const file = path.slice(path.lastIndexOf('/') + 1);
  const parts = file.split('.');
  const [story, slug, marker, ext] = parts;
  if (parts.length !== 4 || marker !== 'demo' || ext !== 'tsx' || !story || !slug) {
    throw new Error(
      `Bad demo file name "${file}". A demo is one file named <story>.<demo>.demo.tsx, ` +
        'for instance button.detail-actions.demo.tsx.',
    );
  }
  return { story, slug };
}

// Sentence case, as these are tabs. `@name` overrides it.
function titleFrom(slug: string): string {
  const words = slug.replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// `(?!\*\/)` pins the match to the last comment: a lazy one would start at the first `/**` in the
// file and swallow everything between.
const DOC_ABOVE_EXPORT = /\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*export default/;

// The tag and its gap only, so the value is never matched twice.
const TAG_LINE = /^@(\w+)[^\S\n]*/;

interface DemoMeta {
  docs?: string;
  name?: string;
}

const LINE_START = /^\s*\*/;

function docLines(block: string): string[] {
  return block.split('\n').map((line) => line.replace(LINE_START, '').trim());
}

// Sliced: `\s*(.*)` lets both take the same spaces, which backtracks on a long line.
function nameIn(line: string): string {
  const tag = TAG_LINE.exec(line);
  return tag?.[1] === 'name' ? line.slice(tag[0].length).trim() : '';
}

// `@name` renames the tab. Any other tag is ignored.
function metaFrom(source: string | undefined): DemoMeta {
  const block = source?.match(DOC_ABOVE_EXPORT)?.[1];
  const lines = docLines(block ?? '');
  const prose = lines.filter((line) => !TAG_LINE.test(line));
  const docs = prose.join(' ').replace(/\s+/g, ' ').trim();
  const name = lines.reduce((last, line) => nameIn(line) || last, '');
  return { ...(docs ? { docs } : null), ...(name ? { name } : null) };
}

// Everything but the comment shown above it: a sample that differs from its file is what this
// prevents.
function codeFrom(source: string | undefined): string | undefined {
  if (!source) {
    return undefined;
  }
  const code = source.replace(DOC_ABOVE_EXPORT, 'export default').trim();
  return code || undefined;
}

function demoFrom(file: DemoFile): DiscoveredDemo {
  const { story, slug } = demoKey(file.path);
  const meta = metaFrom(file.source);
  const code = codeFrom(file.source);
  return {
    story,
    name: meta.name ?? titleFrom(slug),
    ...(meta.docs ? { docs: meta.docs } : null),
    ...(code ? { code } : null),
    // Mounted, not called: a demo has hooks of its own.
    render: () => createElement(file.component),
  };
}

/** The id of the story a demo file belongs to. A file naming a story that does
 * not exist is a typo in a file name - loud, because the alternative is an
 * example that silently never appears anywhere. */
function demoOwner(path: string, known: ReadonlySet<string>): string {
  const { story } = demoKey(path);
  if (!known.has(story)) {
    throw new Error(
      `Demo file for an unknown story "${story}". The first segment of a demo's ` +
        "file name has to be a story's id (its name, kebab-cased).",
    );
  }
  return story;
}

// Sorted by path, so a `?view=demo:1` link means the same in both bundlers.
function withDemos(files: readonly DemoFile[]): (story: Story) => Story {
  const byStory = new Map<string, DemoDef[]>();
  for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    const { story, ...demo } = demoFrom(file);
    const list = byStory.get(story);
    if (list) {
      list.push(demo);
    } else {
      byStory.set(story, [demo]);
    }
  }
  return (story) => {
    const demos = byStory.get(story.id);
    return demos ? { ...story, demos } : story;
  };
}

function attachDemos(stories: readonly Story[], files: readonly DemoFile[]): Story[] {
  const known = new Set(stories.map((entry) => entry.id));
  for (const file of files) {
    demoOwner(file.path, known);
  }
  return stories.map(withDemos(files));
}

export type { DemoFile, DiscoveredDemo };
export { attachDemos, codeFrom, demoFrom, demoKey, demoOwner, metaFrom, titleFrom, withDemos };
