import * as FileSystem from 'expo-file-system/legacy';
import { privateFolder } from '#mobile/lib/phone-folders';
import type { MobileAccount } from '#mobile/lib/storage';

const ROOT = privateFolder('kroma-offline');

/** The server and account a phone keeps reads for. */
export interface OfflineOwner {
  serverUrl: string;
  userId: string;
}

/** Where a remembered account's kept files live. */
export function ownerOf(account: MobileAccount): OfflineOwner {
  return { serverUrl: account.serverUrl, userId: account.user.id };
}

const slug = (text: string) => text.replaceAll(/[^a-zA-Z0-9]+/g, '_');

const nameOf = (owner: OfflineOwner) => `${slug(owner.serverUrl)}-${slug(owner.userId)}`;

/** The folder that holds what the phone keeps for one account. */
export function accountFolder(owner: OfflineOwner): string {
  return `${ROOT}${nameOf(owner)}/`;
}

/** Deletes what the phone kept for every account but `remembered`. Run before
 *  anything is kept, so a write cannot race it. */
export async function sweepAccountFolders(remembered: MobileAccount[]): Promise<void> {
  const keep = new Set(remembered.map((account) => nameOf(ownerOf(account))));
  const names = await FileSystem.readDirectoryAsync(ROOT).catch((): string[] => []);
  await Promise.all(
    names
      .filter((name) => !keep.has(name))
      .map((name) =>
        FileSystem.deleteAsync(`${ROOT}${name}`, { idempotent: true }).catch(() => undefined),
      ),
  );
}
