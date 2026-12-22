import { apiErrorBody, KromaApiError } from '@kromatv/client';

const UNSAID_WAIT_SECONDS = 30;

/** How many seconds a PIN call refused for too many tries asks to wait, or
 * `null` when it failed for another reason. */
export function pinLockout(cause: unknown): number | null {
  if (!(cause instanceof KromaApiError) || cause.status !== 429) {
    return null;
  }
  return apiErrorBody(cause).retryAfter ?? UNSAID_WAIT_SECONDS;
}
