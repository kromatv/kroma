import type { CastFailure } from '@kromatv/ui';

/** Whether a failed cast is worth a toast: a Google Cast chooser the person
 *  closed themselves is not. */
export function isTold(
  failure: CastFailure | null,
): failure is Exclude<CastFailure, 'cast.notChosen'> {
  return failure !== null && failure !== 'cast.notChosen';
}
