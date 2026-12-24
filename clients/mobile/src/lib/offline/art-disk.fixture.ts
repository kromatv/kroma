import type { ArtDisk, KeptArt } from './art-vault';
import type { LogFile } from './log-file';

const lineOf = (entry: KeptArt['entries'][number]) => `\n${JSON.stringify(entry)}`;

/** The folder of every fake vault. */
export const ART_FOLDER = 'file:///docs/kroma-art/';

function fakeIndex(kept: KeptArt['entries']) {
  const index: { text: string | null; added: string[]; file: LogFile } = {
    text: kept.length > 0 ? kept.map(lineOf).join('') : null,
    added: [],
    file: {
      read: () => Promise.resolve(index.text),
      append: (text) => {
        index.text = (index.text ?? '') + text;
        index.added.push(text);
        return Promise.resolve();
      },
      replace: (text) => {
        index.text = text;
        return Promise.resolve();
      },
    },
  };
  return index;
}

/** A phone for a vault, in memory: `files` by path with their bytes, the
 *  image cache's `cache` by address, the text of the `index` and what was added
 *  to it, and what an earlier version `left`. It starts with a file for each
 *  picture `kept` names. */
export function fakeDisk(kept: KeptArt['entries'] = [], left: KeptArt | null = null) {
  const named = [...kept, ...(left?.entries ?? [])];
  const files = new Map(named.map(({ file, bytes }) => [`${ART_FOLDER}${file}`, bytes]));
  const cache = new Map<string, string>();
  const index = fakeIndex(kept);
  const disk: ArtDisk = {
    folder: ART_FOLDER,
    index: index.file,
    oldIndex: { read: () => Promise.resolve(left), write: () => Promise.resolve() },
    cachedFile: (url) => Promise.resolve(cache.get(url) ?? null),
    copy: (_from, to) => {
      files.set(to, 40_000);
      return Promise.resolve(40_000);
    },
    remove: (file) => {
      files.delete(file);
      return Promise.resolve();
    },
    list: () => Promise.resolve([...files.keys()].map((path) => path.slice(ART_FOLDER.length))),
  };
  return { disk, files, cache, index };
}
