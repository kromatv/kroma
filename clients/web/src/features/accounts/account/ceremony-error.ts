import { apiErrorText } from '@kromatv/client';

/** What to say when a passkey could not be made. The browser's failures carry
 * their reason in their name (`SecurityError` for an address that cannot hold a
 * passkey, such as a bare IP), so it follows `fallback`. */
export function ceremonyError(reason: unknown, fallback: string): string {
  return reason instanceof DOMException
    ? `${fallback} (${reason.name})`
    : apiErrorText(reason, fallback);
}
