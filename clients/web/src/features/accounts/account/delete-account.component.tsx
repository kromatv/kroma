import { DeleteAccountDialog } from '@kromatv/app';
import { DeleteLine } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';

/** Deletes the account signed in, then signs this browser out of it. */
export function DeleteAccount() {
  const t = useT();
  const { logout } = useAuth();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <DeleteLine label={t('account.delete')} onPress={() => setAsking(true)} />
      {asking ? (
        <DeleteAccountDialog onDeleted={() => void logout()} onClose={() => setAsking(false)} />
      ) : null}
    </>
  );
}
