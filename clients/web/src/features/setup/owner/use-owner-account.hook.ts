import { apiErrorText } from '@kromatv/client';
import type { MessageKey } from '@kromatv/i18n';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import type { OwnerAccount, OwnerProfile } from '#web/features/setup/owner/owner-account';
import { useAuth } from '#web/shared/lib/providers/auth';

/** Makes the account that owns the server, or saves a change to it. `onDone`
 * runs once the server agreed, and `error` says why it did not. */
export function useOwnerAccount(onDone: () => void) {
  const t = useT();
  const { client, register, updateUser } = useAuth();
  const { busy, error, run } = useAsyncAction();
  const failedWith = (message: MessageKey) => (cause: unknown) => apiErrorText(cause, t(message));

  const create = ({ username, email, password }: OwnerAccount) =>
    run(async () => {
      await register(email.trim(), username.trim(), password);
      onDone();
    }, failedWith('setup.ownerFailed'));

  const save = ({ username, email }: OwnerProfile) =>
    run(async () => {
      const { user } = await client.accounts.update({
        username: username.trim(),
        email: email.trim(),
      });
      updateUser(user);
      onDone();
    }, failedWith('setup.ownerSaveFailed'));

  return { busy, error, create, save };
}
