import type { AuthConfig, SignInMethods } from '@kromatv/client/accounts';
import { signInButtons } from '@kromatv/client/accounts';
import type { FlowKeys } from '@kromatv/client/sso';
import { type FlowEnd, type FlowMessage, flowMessage } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { offeredMethods } from '#web/features/accounts/offered-methods';

const CLAIMABLE = new Set<FlowMessage>(['requested', 'emailTaken', 'invitationOnly']);

/** What the page says of a flow that signed nobody in: `reason` is a reference
 * for an administrator, `said` the server's words in place of the message's
 * own, and `keys` are there while an account can still claim the identity. */
export interface SsoEnding {
  message: FlowMessage;
  reason?: string;
  said?: string;
  keys?: FlowKeys;
}

export const ELSEWHERE: SsoEnding = { message: 'elsewhere' };
export const EXPIRED: SsoEnding = { message: 'expired' };

export function endingOf({ result, keys }: Pick<FlowEnd, 'result' | 'keys'>): SsoEnding {
  const message = flowMessage(result);
  if (result.status === 'failed') {
    return { message, reason: result.reason };
  }
  return CLAIMABLE.has(message) ? { message, keys } : { message };
}

/** The names a message fills in. */
export type SsoWords = { provider: string; server: string };

/** The provider and the server by name, or in general words while the server's
 * configuration is not known. */
export function ssoWords(
  t: Translate,
  config: AuthConfig | null = null,
  providerId: string | null = null,
): SsoWords {
  const buttons = signInButtons(offeredMethods(config));
  const named = buttons.find((button) => button.id === providerId);
  return {
    provider: named?.label || t('sso.yourProvider'),
    server: config?.serverName ?? 'KROMA',
  };
}

/** The ways to sign in to the account that claims an identity: its password or
 * a passkey, never another provider. */
export function claimMethods(config: AuthConfig | null): SignInMethods {
  const passkeys = offeredMethods(config).methods.filter((method) => method.kind === 'passkey');
  return { methods: [{ id: 'password', kind: 'password' }, ...passkeys] };
}
