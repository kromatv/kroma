import * as FileSystem from 'expo-file-system/legacy';
import { KeptQueries } from './kept-queries';

const ROOT = `${FileSystem.documentDirectory}kroma-offline/`;

/** The server and account a phone keeps reads for. */
export interface OfflineOwner {
  serverUrl: string;
  userId: string;
}

/** One account's kept reads on the phone. `read` answers null for a file that
 *  is missing, unreadable, or written by a build that kept another shape. */
export interface QueryVault {
  read(): Promise<KeptQueries | null>;
  write(kept: KeptQueries): Promise<void>;
}

const slug = (text: string) => text.replaceAll(/[^a-zA-Z0-9]+/g, '_');

/** The folder that holds what the phone keeps for one account. */
export function accountFolder(owner: OfflineOwner): string {
  return `${ROOT}${slug(owner.serverUrl)}-${slug(owner.userId)}/`;
}

async function readKept(file: string): Promise<KeptQueries | null> {
  try {
    const parsed = KeptQueries.safeParse(JSON.parse(await FileSystem.readAsStringAsync(file)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The file one account's reads are kept in. A write lands whole or not at all:
 *  it goes to a draft beside the file, then takes its place. */
export function queryVault(owner: OfflineOwner): QueryVault {
  const folder = accountFolder(owner);
  const file = `${folder}queries.json`;
  const draft = `${folder}queries.draft.json`;
  return {
    read: () => readKept(file),
    async write(kept) {
      await FileSystem.makeDirectoryAsync(folder, { intermediates: true }).catch(() => undefined);
      await FileSystem.writeAsStringAsync(draft, JSON.stringify(kept));
      await FileSystem.moveAsync({ from: draft, to: file });
    },
  };
}
