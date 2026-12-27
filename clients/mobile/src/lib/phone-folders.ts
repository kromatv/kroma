import { Directory, Paths } from 'expo-file-system';
import { documentDirectory } from 'expo-file-system/legacy';

const DOCUMENTS = '/Documents/';

const documents = `${documentDirectory}`;

/** The folder an iPhone lists file by file, in Settings and in Files, where the
 *  person deletes what they like. Null on a phone that lists none. */
export const listedFolder = documents.endsWith(DOCUMENTS) ? documents : null;

const unlisted = listedFolder
  ? `${listedFolder.slice(0, -DOCUMENTS.length)}/Library/Application%20Support/`
  : documents;

function gather(from: Directory, to: Directory): void {
  if (!from.exists) {
    return;
  }
  if (!to.exists) {
    new Directory(unlisted).create({ intermediates: true, idempotent: true });
    from.moveSync(to);
    return;
  }
  for (const child of from.list()) {
    if (!Paths.info(Paths.join(to, child.name)).exists) {
      child.moveSync(to);
    }
  }
  from.delete();
}

/** The app's own folder `name`, out of what the phone lists. What an earlier
 *  build left under that name in Documents is brought in first; while it cannot
 *  be, the folder is still the one it is in. */
export function privateFolder(name: string): string {
  const kept = `${unlisted}${name}/`;
  if (!listedFolder) {
    return kept;
  }
  const to = new Directory(kept);
  try {
    gather(new Directory(listedFolder, name), to);
  } catch {
    return to.exists ? kept : `${listedFolder}${name}/`;
  }
  return kept;
}
