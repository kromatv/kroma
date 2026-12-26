// `guides/02-making-a-theme.page.mdx` is the second page of Guides, "Making a theme". A file that
// wants something else exports it (see `PageMeta`), which works in Vite and Metro alike.

import { byText, slug } from '../story/registry';
import type { DocComponent } from '../story/story';

/** What a `.page.mdx` may export about itself, over what its own name says.
 * Every field is optional; `export const title = 'Making a theme'` is the whole
 * spelling. */
interface PageMeta {
  id?: string;
  title?: string;
  group?: string;
  /** One line under the title. */
  summary?: string;
  /** Position within the group, low first. A `NN-` prefix on the file name says
   *  the same thing without an export; a page with neither comes last. */
  order?: number;
  /** How much of the canvas the article takes. `reading` (the default) caps the
   *  column where a line of prose stops being comfortable; `wide` suits a page
   *  whose figures carry the argument; `full` is for one that is mostly a
   *  component, like a browsable grid. */
  width?: PageWidth;
}

type PageWidth = 'reading' | 'wide' | 'full';

/** A compiled `.page.mdx`: MDX's default export, plus whatever the document
 * declared about itself. */
type PageModule = PageMeta & { default: DocComponent };

interface Page {
  id: string;
  title: string;
  group: string;
  summary?: string;
  order?: number;
  groupOrder?: number;
  width?: PageWidth;
  path: string;
  content: DocComponent;
}

const PAGE = '.page.mdx';

const RESERVED_ID = 'story';

// The number orders the file, and on a folder the section.
const NUMBERED = /^(\d{1,3})[-_.](.+)$/;

function numbered(segment: string): { order?: number; name: string } {
  const at = NUMBERED.exec(segment);
  if (!at?.[1] || !at[2]) {
    return { name: segment };
  }
  return { order: Number(at[1]), name: at[2] };
}

function titleOf(name: string, untitled: string): string {
  const words = name.replace(/[-_]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : untitled;
}

const UNFILED = 'Pages';

function baseOf(file: string): string {
  const base = file.endsWith(PAGE) ? file.slice(0, -PAGE.length) : '';
  if (!base) {
    throw new Error(
      `Bad page file name "${file}". An article is one file named <name>.page.mdx, ` +
        'for instance making-a-theme.page.mdx.',
    );
  }
  return base;
}

function contentOf(file: string, module: PageModule): DocComponent {
  if (typeof module.default !== 'function') {
    throw new TypeError(`"${file}" compiled to no component. A page is an .mdx document.`);
  }
  return module.default;
}

// `story` is a word of the router, so a page with that id could not be reached.
function reachable(id: string, file: string): string {
  if (id === RESERVED_ID) {
    throw new Error(
      `"${file}" claims the id "${RESERVED_ID}", which addresses the component tree.`,
    );
  }
  return id;
}

/** One discovered page. Throws on a file this is not: a page that silently
 * appears nowhere is worse than a build that stops. */
function pageAt(path: string, module: PageModule): Page {
  const segments = path.split('/');
  const file = path.slice(path.lastIndexOf('/') + 1);
  const own = numbered(baseOf(file));
  const section = numbered(segments.at(-2) ?? '');
  const content = contentOf(file, module);
  return {
    id: reachable(module.id ?? slug(own.name), file),
    title: module.title ?? titleOf(own.name, own.name),
    group: module.group ?? titleOf(section.name, UNFILED),
    summary: module.summary,
    order: module.order ?? own.order,
    width: module.width,
    groupOrder: section.order,
    path,
    content,
  };
}

const LAST = Number.MAX_SAFE_INTEGER;

/** Reading order: sections first, then the pages inside one. */
function orderPages(pages: readonly Page[]): Page[] {
  // By the earliest number of its pages, so a section stays in one piece.
  const rank = new Map<string, number>();
  for (const page of pages) {
    rank.set(page.group, Math.min(rank.get(page.group) ?? LAST, page.groupOrder ?? LAST));
  }
  const of = (page: Page) => rank.get(page.group) as number;
  return [...pages].sort(
    (a, b) =>
      of(a) - of(b) ||
      byText(a.group, b.group) ||
      (a.order ?? LAST) - (b.order ?? LAST) ||
      byText(a.title, b.title),
  );
}

function assemble(found: readonly Page[]): readonly Page[] {
  const seen = new Set<string>();
  for (const page of found) {
    if (seen.has(page.id)) {
      throw new Error(
        `Two pages both claim the id "${page.id}" (${page.path}). A page's id is its file ` +
          'name, so two files of the same name in different folders need one to export its own.',
      );
    }
    seen.add(page.id);
  }
  return orderPages(found);
}

// Sorted first: a bundler's own order must not matter.
function pagePaths(paths: readonly string[]): string[] {
  return paths.filter((path) => path.endsWith(PAGE)).sort(byText);
}

/** The articles in Vite's glob. Give it the same `import.meta.glob` the stories
 * come from, or one of its own: anything that is not a `.page.mdx` is ignored. */
function discoverPagesVite(modules: Record<string, unknown>): readonly Page[] {
  return assemble(
    pagePaths(Object.keys(modules)).map((path) => pageAt(path, modules[path] as PageModule)),
  );
}

/** The articles in Metro's context. MDX compiles to a component on both
 * bundlers, so an article is whole on a television. */
function discoverPagesMetro(context: { keys(): string[]; <T>(id: string): T }): readonly Page[] {
  return assemble(pagePaths(context.keys()).map((path) => pageAt(path, context<PageModule>(path))));
}

export type { Page, PageMeta, PageModule, PageWidth };
export { discoverPagesMetro, discoverPagesVite, orderPages, pageAt };
