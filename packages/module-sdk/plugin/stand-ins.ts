import type { Plugin } from 'vite';

/** What a source file becomes, from what it was. */
export type StandIn = (source: string) => string;

/**
 * Builds with another version of some source files, named by the end of their
 * path. A name no built file ends with fails the build: the file moved, and the
 * build would carry the original again without a word.
 */
export function standIns(files: Readonly<Record<string, StandIn>>): Plugin {
  const unused = new Set(Object.keys(files));
  return {
    name: 'kroma:stand-ins',
    enforce: 'pre',
    transform(code, id) {
      const name = Object.keys(files).find((end) => id.endsWith(end));
      const replace = name === undefined ? undefined : files[name];
      if (name === undefined || !replace) {
        return null;
      }
      unused.delete(name);
      return { code: replace(code), map: null };
    },
    buildEnd(error) {
      if (!error && unused.size > 0) {
        this.error(`no source file ends with ${[...unused].join(', ')}`);
      }
    },
  };
}
