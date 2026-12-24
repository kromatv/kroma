import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import type { PinTask } from '#web/features/accounts/account/pin-task';
import { useAuth } from '#web/shared/lib/providers/auth';

interface SavePinEnding {
  onSaved: () => void;
  onRefused: (why: string) => void;
}

/** Sends the PIN `task` is about: `code` is the current one to remove, or the
 *  new one, which `current` proves the right to change. */
export function useSavePin(task: PinTask, { onSaved, onRefused }: SavePinEnding) {
  const t = useT();
  const { client, updateUser } = useAuth();
  const [busy, setBusy] = useState(false);

  const send = (code: string, current?: string) =>
    task === 'remove' ? client.accounts.clearPin(code) : client.accounts.setPin(code, current);

  const save = async (code: string, current?: string) => {
    setBusy(true);
    try {
      const { user } = await send(code, current);
      updateUser({ hasPin: user.hasPin });
      onSaved();
    } catch (error) {
      onRefused(apiErrorText(error, t('account.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  return { busy, save };
}
