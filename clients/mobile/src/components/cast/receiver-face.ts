import type { CastReceiver } from '@kromatv/client/cast';
import type { IconName } from '@kromatv/ui/kit';

const GOOGLE_CAST = 'googlecast';

/** The glyph a receiver wears: the Cast mark for a Google Cast device, a
 *  television for a set running KROMA. */
export function receiverIcon(receiver: Pick<CastReceiver, 'platform'>): IconName {
  return receiver.platform === GOOGLE_CAST ? 'cast' : 'device-tv';
}

/** Whose a receiver is, for the line under its name: the account a KROMA
 *  television is signed in to, or "Google Cast" for a device that runs nothing
 *  of KROMA's and so has no account. */
export function receiverOwner(
  receiver: Pick<CastReceiver, 'platform' | 'username'>,
  t: (key: 'cast.googleCast') => string,
): string {
  return receiver.platform === GOOGLE_CAST ? t('cast.googleCast') : receiver.username;
}
