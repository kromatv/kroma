import { apiErrorText, KromaApiError } from '@kromatv/client';
import type { Translate } from '@kromatv/i18n';

const TOO_MANY_REQUESTS = 429;
const REFUSED = /401|invalid|identifiants/i;

function isRefused(reason: unknown): boolean {
  return reason instanceof Error && REFUSED.test(reason.message);
}

/** Why a password did not sign anyone in. A lockout is told in the server's own
 * words, which say how long it lasts. */
export function passwordFailure(reason: unknown, t: Translate): string {
  if (reason instanceof KromaApiError && reason.status === TOO_MANY_REQUESTS) {
    return apiErrorText(reason, t('auth.loginLocked'));
  }
  return t(isRefused(reason) ? 'auth.invalidCredentials' : 'auth.loginFailed');
}

export function passkeyFailure(reason: unknown, t: Translate): string {
  return t(isRefused(reason) ? 'auth.invalidCredentials' : 'auth.passkeyLoginFailed');
}
