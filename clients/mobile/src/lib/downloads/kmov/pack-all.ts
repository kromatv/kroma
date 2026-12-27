import { isFilmFile } from '../film-shelf';
import type { DownloadEntry } from '../store';
import { pack } from './pack';

const ignore = () => undefined;

function createPacker() {
  const asked = new WeakSet<DownloadEntry>();
  let turn: Promise<void> = Promise.resolve();
  return (entries: readonly DownloadEntry[]): Promise<void> => {
    for (const entry of entries.filter((e) => isFilmFile(e) && !asked.has(e))) {
      asked.add(entry);
      turn = turn.then(() => pack(entry)).catch(ignore);
    }
    return turn;
  };
}

/** Completes the `.kmov` of each of `entries`, one file at a time: two writers at
 *  the end of one file would spoil what each writes. An entry it was given before
 *  is passed over until it changes. */
export const packAll = createPacker();
