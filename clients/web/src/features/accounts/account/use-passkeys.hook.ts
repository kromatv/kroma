import { apiErrorText } from '@kromatv/client';
import type { PasskeyInfo } from '@kromatv/client/accounts';
import { deviceInfo } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ceremonyError } from '#web/features/accounts/account/ceremony-error';
import { isPromptClosed } from '#web/features/accounts/prompt-closed';
import { useAttempt } from '#web/features/accounts/use-attempt.hook';
import { createPasskey } from '#web/shared/lib/accounts/webauthn';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** The account's passkeys, read only where this browser can hold one. */
export function usePasskeys({ supported }: { supported: boolean }) {
  const { queries } = useWebRuntime();
  const cache = useQueryClient();
  const passkeys = queries.userQueries.passkeys();
  const { data: keys = [] } = useQuery({ ...passkeys, enabled: supported });
  const refresh = () => cache.invalidateQueries({ queryKey: passkeys.queryKey });
  return { keys, refresh };
}

export function useDeletePasskey(passkey: PasskeyInfo, onDeleted: () => void) {
  const { client } = useWebRuntime();
  const t = useT();
  const { busy, error, run } = useAttempt();
  const remove = () =>
    run(
      () => client.accounts.passkeys.delete(passkey.id).then(onDeleted),
      (reason) => apiErrorText(reason, t('admin.deleteFailed')),
    );
  return { busy, error, remove };
}

interface AddPasskeyOptions {
  onAdded: () => Promise<void>;
  onFailed: (reason: unknown) => void;
}

/** Asks the browser for a new passkey, named after this device. `onFailed` gets
 * a failure the person did not cause by closing the prompt. */
export function useAddPasskey({ onAdded, onFailed }: AddPasskeyOptions) {
  const { client } = useWebRuntime();
  const t = useT();
  const { busy, error, run } = useAttempt();

  const register = async () => {
    const { ceremonyId, options } = await client.accounts.passkeys.registerStart();
    const credential = await createPasskey(options);
    const name = deviceInfo(navigator.userAgent, t('account.unknownDevice')).label;
    await client.accounts.passkeys.registerFinish({ ceremonyId, name, credential });
    await onAdded();
  };
  const add = () =>
    run(register, (reason) => {
      if (isPromptClosed(reason)) {
        return null;
      }
      onFailed(reason);
      return ceremonyError(reason, t('account.passkeyAddFailed'));
    });

  return { busy, error, add };
}
