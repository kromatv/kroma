import { useNavigate } from '@tanstack/react-router';
import { type TokenCheck, useTokenCheck } from '#web/features/accounts/token/use-token-check.hook';
import { useAttempt } from '#web/features/accounts/use-attempt.hook';
import { useLater } from '#web/shared/lib/use-later.hook';

const DONE_DELAY_MS = 2500;

/** Drives a public token-link page: resolves `token` through `check`, reports
 * which face to show, and `run` carries the redeem of a token the link has
 * through busy/error and on to the sign-in screen. */
export function useTokenLink(
  token: string | undefined,
  check: (token: string) => Promise<TokenCheck>,
) {
  const navigate = useNavigate();
  const later = useLater();
  const { status, username, setStatus } = useTokenCheck(token, check);
  const { busy, error, run: attempt } = useAttempt();

  const run = async (redeem: (token: string) => Promise<void>, failure: string) => {
    if (!token) {
      return;
    }
    await attempt(
      async () => {
        await redeem(token);
        setStatus('done');
        later(() => void navigate({ to: '/login' }), DONE_DELAY_MS);
      },
      () => failure,
    );
  };

  return { status: token ? status : 'invalid', username, busy, error, run };
}
