import { apiErrorText } from '@kromatv/client';
import { type PinCall, sendPin } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';

interface SavePinEnding {
  onSaved: () => void;
  onRefused: (why: string) => void;
}

/** Saves the PIN the person typed, or takes the one in place off. */
export function useSavePin({ onSaved, onRefused }: SavePinEnding) {
  const t = useT();
  const { client, updateUser } = useAuth();
  const [busy, setBusy] = useState(false);

  const save = async (call: PinCall) => {
    setBusy(true);
    try {
      const { user } = await sendPin(client.accounts, call);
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
