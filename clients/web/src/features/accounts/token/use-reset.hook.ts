import { isPassword } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { useTokenLink } from '#web/features/accounts/token/use-token-link.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

const CODE_LENGTH = 8;

export interface ResetLink {
  token?: string;
  code?: string;
}

/** A password being reset: the one-time code, which a link copied by hand may
 * carry, and the new password, sent once both are long enough. */
export function useReset({ token, code: given = '' }: ResetLink) {
  const t = useT();
  const { client } = useAuth();
  const [code, setCode] = useState(given);
  const [password, setPassword] = useState('');
  const link = useTokenLink(token, (asked) => client.accounts.checkReset(asked));

  const typed = code.trim();
  const ready = typed.length === CODE_LENGTH && isPassword(password);
  const submit = () => {
    if (ready) {
      void link.run(
        (redeemed) => client.accounts.redeemReset(redeemed, typed, password),
        t('auth.resetFailed'),
      );
    }
  };

  return { link, code, setCode, password, setPassword, ready, submit };
}
