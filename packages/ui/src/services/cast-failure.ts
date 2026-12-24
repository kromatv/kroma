import { apiErrorBody, KromaApiError } from '@kromatv/client';
import type { CastFailure } from './cast-context';

/** What to tell a person about an order that failed: the television went away,
 *  the title did, or the server had a bad moment. */
export function castFailureOf(error: unknown): CastFailure {
  if (!(error instanceof KromaApiError) || error.status !== 404) {
    return 'cast.failed';
  }
  return apiErrorBody(error).code === 'error.itemNotFound' ? 'cast.titleGone' : 'cast.gone';
}
