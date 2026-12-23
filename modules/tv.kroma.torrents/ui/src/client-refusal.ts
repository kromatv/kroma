import { KromaApiError } from '@kromatv/client';
import { apiErrorText } from '@kromatv/module-sdk';

const HALF_MAPPED = 'dlclients.halfMapped';

/** `cause` with the reason a client was refused as a sentence: the server
 * answers a key of this module's, which the host's dialogs cannot read. */
export function inWords(cause: unknown, t: (key: typeof HALF_MAPPED) => string): unknown {
  return cause instanceof KromaApiError && apiErrorText(cause, '') === HALF_MAPPED
    ? new KromaApiError(cause.status, cause.message, { error: t(HALF_MAPPED) })
    : cause;
}
