import { isPassword } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { useSave } from '#web/features/accounts/account/ui';
import { useAuth } from '#web/shared/lib/providers/auth';

const BLANK = { current: '', next: '', confirm: '' };

type Typed = typeof BLANK;

const isComplete = ({ current, next, confirm }: Typed) =>
  current !== '' && isPassword(next) && next === confirm;

/** What the password dialog holds while it is filled in, and how it is sent.
 * `onDone` runs once the server took the new password. */
export function usePasswordChange(onDone: () => void) {
  const t = useT();
  const { client } = useAuth();
  const [typed, setTyped] = useState(BLANK);
  const save = useSave();
  const busy = save.status === 'saving';
  const complete = isComplete(typed);

  const submit = () => {
    if (!complete || busy) {
      return;
    }
    void save.run(async () => {
      await client.accounts.changePassword(typed.current, typed.next);
      onDone();
    }, t('account.saveFailed'));
  };

  return {
    typed,
    type: (part: Partial<Typed>) => setTyped((before) => ({ ...before, ...part })),
    mismatch: typed.confirm !== '' && typed.next !== typed.confirm,
    complete,
    busy,
    error: save.error ?? undefined,
    submit,
  };
}
