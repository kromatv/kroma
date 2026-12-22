import { useEffect, useEffectEvent, useState } from 'react';

export type TokenStatus = 'checking' | 'invalid' | 'ok' | 'done';

/** What a public token link resolved to: whether it still holds, and the
 * account it names so the page can greet the user without leaking an address. */
export type TokenCheck = { valid: boolean; username?: string | null };

/** Asks what `token` still opens, again whenever it changes. The answer for a
 * token the page no longer carries is dropped, and one that cannot be checked
 * is invalid. */
export function useTokenCheck<Token extends string>(
  token: Token | undefined,
  check: (token: Token) => Promise<TokenCheck>,
) {
  const [status, setStatus] = useState<TokenStatus>('checking');
  const [username, setUsername] = useState<string | null>(null);
  const ask = useEffectEvent(check);

  useEffect(() => {
    if (!token) {
      return undefined;
    }
    let cancelled = false;
    const settle = ({ valid, username: named }: TokenCheck) => {
      if (!cancelled) {
        setUsername(named ?? null);
        setStatus(valid ? 'ok' : 'invalid');
      }
    };
    ask(token).then(settle, () => {
      if (!cancelled) {
        setStatus('invalid');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return { status, username, setStatus };
}
