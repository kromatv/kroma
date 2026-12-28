import { makeFolder } from '#mobile/lib/offline/whole-file';
import { listedFolder, privateFolder } from '#mobile/lib/phone-folders';

const FOLDER = 'kroma-downloads';

/** Where a download is written, with what goes beside its video. */
export const DIR = privateFolder(FOLDER);

/** The name at the end of `uri`, as `uri` spells it. */
export const nameOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

export function mediaPath(itemId: string, ext: string): string {
  return `${DIR}${itemId}.${ext}`;
}

/** The file `uri` names, under this launch's folders. iOS moves the app's
 *  container to a new folder on every update, so a path an earlier build stored
 *  points at a folder that is gone. */
export function currentPath(uri: string): string {
  const folder = listedFolder && !uri.includes(`/${FOLDER}/`) ? listedFolder : DIR;
  return `${folder}${nameOf(uri)}`;
}

export function ensureDir(): Promise<void> {
  return makeFolder(DIR);
}

/** Brings in what a transfer started by an earlier build has just written where
 *  that build kept its downloads. */
export function gatherDownloads(): void {
  if (!listedFolder || !DIR.startsWith(listedFolder)) {
    privateFolder(FOLDER);
  }
}
