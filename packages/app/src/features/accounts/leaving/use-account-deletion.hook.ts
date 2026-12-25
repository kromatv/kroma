import { apiErrorText } from '@kromatv/client';
import type { AccountDeletion } from '@kromatv/client/accounts';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSignedInClient } from '#app/shared/platform/app-platform';

interface Asked {
  data?: AccountDeletion;
  isError: boolean;
}

function stopOf({ data, isError }: Asked): MessageKey | undefined {
  if (isError) {
    return 'form.submitFailed';
  }
  return data?.onlyAdmin ? 'account.deleteOnlyAdmin' : undefined;
}

/** The deletion of the account signed in: what the server asks for it, what
 *  stops it, the password as it is typed, and the press that deletes.
 *  `onDeleted` runs once the server kept nothing of the account. */
export function useAccountDeletion(onDeleted: () => void) {
  const t = useT();
  const client = useSignedInClient();
  const [password, setPassword] = useState('');
  const question = useQuery({
    ...client.query.accounts.deletion(),
    staleTime: 0,
  });
  const { data: asked } = question;
  const { mutate, isPending, error } = useMutation({
    mutationFn: () => client.accounts.deleteMe(password),
    onSuccess: onDeleted,
  });
  const ready = asked !== undefined && (!asked.needsPassword || password !== '');

  return {
    needsPassword: asked?.needsPassword === true,
    stopped: stopOf(question),
    password,
    setPassword,
    ready,
    busy: isPending,
    error: error ? apiErrorText(error, t('form.submitFailed')) : undefined,
    submit: () => {
      if (ready && !isPending) {
        mutate();
      }
    },
  };
}
