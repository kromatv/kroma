import { useT } from '@kromatv/ui';
import { Box, Dialog, Field } from '@kromatv/ui/kit';
import type { SyntheticEvent } from 'react';
import { NewPassword } from '#web/features/accounts/account/new-password.component';
import { usePasswordChange } from '#web/features/accounts/account/use-password-change.hook';

/** Changes the account's password: the current one to prove who is asking, the
 * new one with how strong it is, and the new one again. */
export function PasswordDialog({ onClose }: Readonly<{ onClose: () => void }>) {
  const t = useT();
  const change = usePasswordChange(onClose);
  return (
    <Dialog.Root
      open
      title={t('account.updatePassword')}
      description={t('auth.passwordHint')}
      width="sm"
      onClose={change.busy ? () => {} : onClose}
    >
      <PasswordFields change={change} />
      <Dialog.Actions
        onCancel={onClose}
        cancelLabel={t('common.cancel')}
        onConfirm={change.submit}
        confirmLabel={t('account.updatePassword')}
        busy={change.busy}
        disabled={!change.complete}
      />
    </Dialog.Root>
  );
}

function PasswordFields({ change }: Readonly<{ change: ReturnType<typeof usePasswordChange> }>) {
  const t = useT();
  const { typed, type } = change;
  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    change.submit();
  };
  return (
    <form onSubmit={onSubmit}>
      <Box gap={18}>
        <Field.Root label={t('account.currentPassword')} error={change.error}>
          <Field.Input
            type="password"
            icon="lock"
            value={typed.current}
            onValueChange={(current) => type({ current })}
            autoComplete="current-password"
            autoFocus
          />
        </Field.Root>
        <NewPassword value={typed.next} onValueChange={(next) => type({ next })} />
        <Confirmation change={change} />
      </Box>
    </form>
  );
}

function Confirmation({ change }: Readonly<{ change: ReturnType<typeof usePasswordChange> }>) {
  const t = useT();
  return (
    <Field.Root
      label={t('account.confirmPassword')}
      error={change.mismatch ? t('account.passwordMismatch') : undefined}
    >
      <Field.Input
        type="password"
        icon="key"
        value={change.typed.confirm}
        onValueChange={(confirm) => change.type({ confirm })}
        autoComplete="new-password"
      />
    </Field.Root>
  );
}
