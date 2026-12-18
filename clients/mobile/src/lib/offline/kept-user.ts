import { User } from '@kromatv/client/accounts';
import { useEffect } from 'react';
import type { MobileAccount } from '#mobile/lib/storage';
import { accountFolder, type OfflineOwner, ownerOf } from './account-folder';
import { jsonFile } from './json-file';

const keptUser = (owner: OfflineOwner) => jsonFile(accountFolder(owner), 'user', User);

/** The profile a remembered account opens on with its server out of reach: the
 *  whole one the phone kept from its last session, else the part the account
 *  list remembers. */
export async function offlineProfile(account: MobileAccount): Promise<User> {
  return (await keptUser(ownerOf(account)).read()) ?? { ...account.user, createdAt: '' };
}

/** Keeps the signed-in profile on the phone each time the server sends it. */
export function useKeepUser(owner: OfflineOwner | null, user: User | null): void {
  useEffect(() => {
    if (owner && user) {
      keptUser(owner)
        .write(user)
        .catch(() => undefined);
    }
  }, [owner, user]);
}
