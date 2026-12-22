import { StepFailure } from '@kromatv/admin';
import { useT } from '@kromatv/ui';
import { classes, GuidedFlow, styles, useStyles } from '@kromatv/ui/kit';
import { type SyntheticEvent, useState } from 'react';
import { AccountFields } from '#web/features/setup/owner/account-fields.component';
import {
  EMPTY_ACCOUNT,
  isAccountValid,
  type OwnerAccount,
} from '#web/features/setup/owner/owner-account';
import { useOwnerAccount } from '#web/features/setup/owner/use-owner-account.hook';
import { StepFooter } from '#web/features/setup/step-footer.component';
import { StepHeader } from '#web/features/setup/step-header.component';

const sDefinition = styles({
  form: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 },
});

function useOwnerForm(onCreated: () => void) {
  const [account, setAccount] = useState(EMPTY_ACCOUNT);
  const { busy, error, create } = useOwnerAccount(onCreated);
  const ready = isAccountValid(account);
  const change = (changed: Partial<OwnerAccount>) => setAccount({ ...account, ...changed });
  const submit = () => {
    if (ready && !busy) {
      void create(account);
    }
  };
  return { account, change, ready, busy, error, submit };
}

/** Asks a visitor for the account that will own the server, and makes it. */
export function OwnerForm({
  onBack,
  onCreated,
}: Readonly<{ onBack: () => void; onCreated: () => void }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const { account, change, ready, busy, error, submit } = useOwnerForm(onCreated);
  const send = (event: SyntheticEvent) => {
    event.preventDefault();
    submit();
  };
  return (
    <form className={classes(s.form)} onSubmit={send}>
      <StepHeader title={t('setup.ownerTitle')} subtitle={t('setup.ownerSub')} />
      <GuidedFlow.Panel>
        <AccountFields account={account} onChange={change} onSubmit={submit} />
        <StepFailure error={error} />
      </GuidedFlow.Panel>
      <StepFooter onBack={onBack}>
        <GuidedFlow.Next
          label={busy ? t('setup.ownerCreating') : t('setup.ownerCreate')}
          loading={busy}
          disabled={!ready}
          onPress={submit}
        />
      </StepFooter>
    </form>
  );
}
