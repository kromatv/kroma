import { useT } from '@kromatv/ui';
import { Callout, Dialog, Field, Text } from '@kromatv/ui/kit';
import { useAccountDeletion } from './use-account-deletion.hook';

export interface DeleteAccountDialogProps {
  /** Runs once the account is gone from the server: signs it out here. */
  onDeleted: () => void;
  onClose: () => void;
}

type Deletion = ReturnType<typeof useAccountDeletion>;

function Proof({ deletion }: Readonly<{ deletion: Deletion }>) {
  const t = useT();
  const { stopped, needsPassword, password, setPassword, error, submit } = deletion;
  if (stopped) {
    return (
      <Callout.Root icon="info-circle">
        <Callout.Title>{t(stopped)}</Callout.Title>
      </Callout.Root>
    );
  }
  if (!needsPassword) {
    return error ? <Text color="danger">{error}</Text> : null;
  }
  return (
    <Field.Root label={t('account.password')} error={error}>
      <Field.Input
        type="password"
        icon="lock"
        value={password}
        onValueChange={setPassword}
        onSubmit={submit}
        autoComplete="current-password"
        autoFocus
      />
    </Field.Root>
  );
}

/** Deletes the account signed in, after saying what goes and asking for its
 *  password where it has one. The only person able to run the server is told
 *  to hand it over first. */
export function DeleteAccountDialog({ onDeleted, onClose }: Readonly<DeleteAccountDialogProps>) {
  const t = useT();
  const deletion = useAccountDeletion(onDeleted);
  const { stopped, ready, busy, submit } = deletion;
  return (
    <Dialog.Root
      open
      title={t('account.deleteTitle')}
      description={t('account.deleteText')}
      width="sm"
      onClose={busy ? () => {} : onClose}
    >
      <Proof deletion={deletion} />
      <Dialog.Actions
        onCancel={onClose}
        cancelLabel={t('common.cancel')}
        onConfirm={stopped ? undefined : submit}
        confirmLabel={t('account.delete')}
        destructive
        busy={busy}
        disabled={!ready}
      />
    </Dialog.Root>
  );
}
