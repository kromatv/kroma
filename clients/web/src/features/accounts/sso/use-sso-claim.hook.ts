import { apiErrorText } from '@kromatv/client';
import type { FlowKeys } from '@kromatv/client/sso';
import { useT } from '@kromatv/ui';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { SsoEnding, SsoWords } from '#web/features/accounts/sso/sso-ending';
import { useAttempt } from '#web/features/accounts/use-attempt.hook';
import { tabFlowStore } from '#web/shared/lib/accounts/sso-flow';
import { useAuthFlows } from '#web/shared/lib/accounts/use-auth-flows.hook';

interface SsoClaimOptions {
  words: SsoWords;
  onEnding: (ending: SsoEnding) => void;
}

/** Links the identity a flow left waiting to an account, once the person has
 * signed in to it. A refused sign-in can be tried again; a link that fails
 * ends the flow, with the person signed in. */
export function useSsoClaim({ words, onEnding }: SsoClaimOptions) {
  const t = useT();
  const flows = useAuthFlows();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { busy, error, clear, run } = useAttempt();

  const link = async (keys: FlowKeys) => {
    try {
      await flows.claim(keys);
      void navigate({ to: '/', replace: true });
    } catch (reason) {
      tabFlowStore.clear();
      const said = apiErrorText(reason, t('sso.claimFailed.body', words));
      onEnding({ message: 'claimFailed', said });
    }
  };
  const linkAfter = (signIn: () => Promise<void>, keys: FlowKeys) =>
    run(
      async () => {
        await signIn();
        await link(keys);
      },
      (reason) => apiErrorText(reason, t('auth.loginFailed')),
    );
  const close = () => {
    clear();
    setOpen(false);
  };

  return { open, busy, error, start: () => setOpen(true), close, linkAfter };
}
