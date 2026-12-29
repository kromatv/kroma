import { apiErrorBody, KromaApiError } from '@kromatv/client';
import { forgetOfflinePin } from '#mobile/lib/offline/offline-pin';
import { deletePinBehindBiometrics } from '#mobile/lib/storage';
import type { SessionEntry } from './session-entry';
import { type AccountStore, sameAccount } from './stores';

/** Whether the server refused an access token itself, rather than failed to
 *  answer for it. */
export function isRefusal(error: unknown): boolean {
  return (
    error instanceof KromaApiError &&
    (error.status === 401 || apiErrorBody(error).tokenInvalid === true)
  );
}

/** Whether `refusal` asks for the profile's PIN, or turns down the one that was
 *  sent, rather than ends the credential. */
export function asksForPin(refusal: unknown, sent: string | undefined): boolean {
  const { pinRequired, tokenInvalid } = apiErrorBody(refusal);
  return pinRequired === true || (sent !== undefined && tokenInvalid !== true);
}

/** Remembers that a profile has a PIN, and drops the one its server turned down. */
export function lockBehindPin(accounts: AccountStore, { url, user, pin }: SessionEntry): void {
  accounts.persist(
    accounts.ref.current.map((account) =>
      sameAccount(account, url, user.id)
        ? { ...account, user: { ...account.user, hasPin: true } }
        : account,
    ),
  );
  if (pin !== undefined) {
    void forgetOfflinePin({ serverUrl: url, userId: user.id });
    void deletePinBehindBiometrics(url, user.id);
  }
}
