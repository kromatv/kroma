import { DeleteAccountDialog } from '@kromatv/app';
import { DeleteLine } from '@kromatv/module-sdk';
import { useState } from 'react';
import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { useSession } from '#mobile/lib/session';

/** Deletes the account signed in, then takes it and what it downloaded off
 *  this phone. */
export function DeleteAccount() {
  const t = useT();
  const { signOut } = useSession();
  const { entries, remove } = useDownloads();
  const [asking, setAsking] = useState(false);

  const leave = async () => {
    await Promise.allSettled(entries.map(({ itemId }) => remove(itemId)));
    signOut();
  };

  return (
    <>
      <DeleteLine label={t('account.delete')} onPress={() => setAsking(true)} />
      {asking ? (
        <DeleteAccountDialog onDeleted={() => void leave()} onClose={() => setAsking(false)} />
      ) : null}
    </>
  );
}
