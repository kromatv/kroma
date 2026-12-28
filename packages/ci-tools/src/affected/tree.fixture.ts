import type { Tree } from './tree';

/** A repository held in memory: each file and what it says. */
export const treeOf = (sources: Readonly<Record<string, string>>): Tree => ({
  files: Object.keys(sources),
  read: (file) => {
    const source = sources[file];
    if (source === undefined) {
      throw new Error(`no such file: ${file}`);
    }
    return source;
  },
});

export const manifest = (fields: Readonly<Record<string, unknown>>) => JSON.stringify(fields);
