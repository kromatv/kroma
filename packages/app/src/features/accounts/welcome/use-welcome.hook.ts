import { apiErrorText } from '@kromatv/client';
import { isUsername, type User } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useSignedInClient } from '#app/shared/platform/app-platform';

export interface WelcomeProps {
  user: User;
  /** Told each change the server saved. */
  onChange: (saved: Partial<User>) => void;
  /** Leaves for the app, once the name typed is saved. */
  onDone: () => void;
}

export function useWelcome({ user, onChange, onDone }: WelcomeProps) {
  const t = useT();
  const { accounts } = useSignedInClient();
  const [typed, setTyped] = useState(user.username);
  const username = typed.trim();
  const { mutate, isPending, error } = useMutation({
    mutationFn: () => accounts.update({ username }),
    onSuccess: ({ user: saved }) => {
      onChange({ username: saved.username });
      onDone();
    },
  });

  const ready = isUsername(username);
  const go = () => {
    if (username === user.username) {
      onDone();
    } else if (ready) {
      mutate();
    }
  };

  return {
    typed,
    setTyped,
    ready,
    go,
    busy: isPending,
    error: error ? apiErrorText(error, t('account.saveFailed')) : undefined,
  };
}
