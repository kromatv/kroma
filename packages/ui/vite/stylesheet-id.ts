import { partNamed } from './stylesheet-part.ts';

// Rollup's convention for "this id belongs to a plugin, do not touch it". The
// name still ends in `.css`, which is how Vite knows to run its own CSS
// pipeline over what `load` hands back.
const RESOLVED = '\0kroma-css:';

const SUFFIX = '.css';

const queryless = (id: string) => id.split('?')[0] ?? id;

/** Whether an id is one of the served stylesheets. */
export const isServed = (id: string) => id.startsWith(RESOLVED) && queryless(id).endsWith(SUFFIX);

/** The part a served stylesheet's id holds. */
export const servedPart = (id: string) => queryless(id).slice(RESOLVED.length, -SUFFIX.length);

/** The package specifier as an id of ours, its query kept, or null for
 *  anything else. */
export function claim(source: string): string | null {
  const path = queryless(source);
  const part = partNamed(path);
  return part === null ? null : `${RESOLVED}${part}${SUFFIX}${source.slice(path.length)}`;
}

/** Whether an import asks for the stylesheet's address rather than the sheet. */
export const wantsUrl = (id: string) => /[?&]url\b/.test(id);

/** How the dev server addresses a module of its own: `/@id/` with the null byte
 *  spelled out. A <link> to it arrives with `Accept: text/css`, which is what
 *  makes Vite serve the compiled stylesheet rather than the JS that injects it. */
export const servedUrl = (base: string, id: string) =>
  `${base}@id/__x00__${queryless(id).slice(1)}`;
