import { apiErrorText } from '@kromatv/client';
import { type SignInButton, signInButtons } from '@kromatv/client/accounts';
import type { IdentityInfo } from '@kromatv/client/sso';
import { flowMessage } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { offeredMethods } from '#web/features/accounts/offered-methods';
import { ssoWords } from '#web/features/accounts/sso/sso-ending';
import { takeOutcome } from '#web/shared/lib/accounts/sso-flow';
import { useAuthFlows } from '#web/shared/lib/accounts/use-auth-flows.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const BACK_HERE = '/account?section=security';

function failedLink(t: Translate): string | null {
  const outcome = takeOutcome('link');
  if (!outcome || outcome.result.status === 'linked') {
    return null;
  }
  return t(`sso.${flowMessage(outcome.result)}.body`, ssoWords(t));
}

function useLinking(setError: (message: string | null) => void) {
  const t = useT();
  const flows = useAuthFlows();
  const [linking, setLinking] = useState<string | null>(null);
  const link = async (provider: SignInButton) => {
    setLinking(provider.id);
    setError(null);
    try {
      await flows.link(provider.id, { returnTo: BACK_HERE });
    } catch (reason) {
      setError(apiErrorText(reason, t('account.identityLinkFailed', { provider: provider.label })));
    } finally {
      setLinking(null);
    }
  };
  return { linking, link };
}

/** Removes a provider identity from the account, then reads them again. */
export function useUnlink(setError: (message: string | null) => void) {
  const { client, queries } = useWebRuntime();
  const t = useT();
  const cache = useQueryClient();
  const [removing, setRemoving] = useState(false);
  const unlink = async (identity: IdentityInfo) => {
    setRemoving(true);
    try {
      await client.sso.unlink(identity.id);
      setError(null);
      void cache.invalidateQueries({ queryKey: queries.userQueries.identities().queryKey });
    } catch (reason) {
      setError(apiErrorText(reason, t('account.identityUnlinkFailed')));
    } finally {
      setRemoving(false);
    }
  };
  return { removing, unlink };
}

/** The providers this account signs in through (`linked`), the ones it could
 * (`free`), and the last thing that went wrong, starting with a link the person
 * has just come back from. */
export function useIdentities() {
  const { client, queries } = useWebRuntime();
  const t = useT();
  const { data: linked = [] } = useQuery(queries.userQueries.identities());
  const { data: config } = useQuery(client.query.accounts.config());
  const [error, setError] = useState(() => failedLink(t));
  const { linking, link } = useLinking(setError);
  const providers = signInButtons(offeredMethods(config));
  const free = providers.filter(({ id }) => !linked.some(({ providerId }) => providerId === id));
  return { linked, free, error, setError, linking, link };
}
