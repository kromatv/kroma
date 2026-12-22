import { apiErrorBody, apiErrorText, KromaApiError } from '@kromatv/client';
import type { StoredSession } from '@kromatv/client/accounts';
import { isTokenRevoked } from '@kromatv/core';

/** Outcome of switching into a remembered account. `needsPin` asks the UI to collect
 * the profile PIN and try again with it; `retryAfter` (seconds) is
 * set when the PIN was rate-limited (429) so the UI can show a cooldown;
 * `unreachable` means the server never answered, which says nothing about the
 * token, so the UI should offer a retry rather than route to a full re-login. */
export type ActivateResult =
  | { ok: true }
  | {
      ok: false;
      needsPin: boolean;
      error?: string;
      retryAfter?: number;
      unreachable?: boolean;
    };

const COOLDOWN_SECONDS = 30;

export const UNREACHABLE: ActivateResult = { ok: false, needsPin: false, unreachable: true };

/** What a failed switch into `account` asks of the UI. The server's word wins over
 * the remembered `hasPin`, which is stale when the PIN was set on another device,
 * and a revoked token never asks for a PIN: none can rescue it. */
export function activationFailure(error: unknown, { user }: StoredSession): ActivateResult {
  if (!(error instanceof KromaApiError)) {
    return UNREACHABLE;
  }
  const { retryAfter = COOLDOWN_SECONDS, pinRequired } = apiErrorBody(error);
  const text = apiErrorText(error, '');
  if (error.status === 429) {
    return { ok: false, needsPin: true, retryAfter, error: text };
  }
  const locked = error.status === 401 && (pinRequired || user.hasPin);
  return { ok: false, needsPin: locked && !isTokenRevoked(error), error: text };
}
