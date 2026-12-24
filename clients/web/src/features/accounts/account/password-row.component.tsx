// The server has no mail service, so there is no email-based reset flow: this
// self-service change is how an account rotates its own password.

import { useT } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';
import { useState } from 'react';
import { PasswordDialog } from '#web/features/accounts/account/password-dialog.component';
import { PrefRow } from '#web/features/accounts/account/ui';

/** The account's password, changed in a dialog that asks for the current one. */
export function PasswordRow() {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <>
      <PrefRow
        icon="key"
        label={t('account.password')}
        desc={t('account.passwordSub')}
        control={
          <Button
            variant="glass"
            size="sm"
            label={t('account.updatePassword')}
            onPress={() => setOpen(true)}
          />
        }
      />
      {open ? <PasswordDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}
