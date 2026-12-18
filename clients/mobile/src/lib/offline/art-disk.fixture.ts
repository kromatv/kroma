import type { ArtDisk, KeptArt } from './art-vault';

/** The folder of every fake vault. */
export const ART_FOLDER = 'file:///docs/kroma-art/';

/** A phone for a vault, in memory: `files` by path with their bytes, the
 *  image cache's `cache` by address, and the `index` last written. */
export function fakeDisk(kept: KeptArt | null = null) {
  const files = new Map<string, number>();
  const cache = new Map<string, string>();
  const index = { kept, writes: 0 };
  const disk: ArtDisk = {
    folder: ART_FOLDER,
    index: {
      read: () => Promise.resolve(index.kept),
      write: (value) => {
        index.kept = value;
        index.writes += 1;
        return Promise.resolve();
      },
    },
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
