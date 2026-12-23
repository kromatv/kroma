import { readFile, rename, writeFile } from 'node:fs/promises';
import { Feed } from '../src/feed';
import type { Keeper } from '../src/watch';

const absent = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

/** The feed as a file, replaced whole so that a stop in the middle leaves the one before. */
export function fileKeeper(path: string): Keeper {
  return {
    async read() {
      try {
        return Feed.parse(JSON.parse(await readFile(path, 'utf8')));
      } catch (error_) {
        if (absent(error_)) {
          return null;
        }
        throw error_;
      }
    },
    async write(feed) {
      await writeFile(`${path}.new`, JSON.stringify(feed));
      await rename(`${path}.new`, path);
    },
  };
}
