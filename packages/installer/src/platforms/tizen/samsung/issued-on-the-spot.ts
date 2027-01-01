import type { LogLine } from '../../../shared/run';
import type { SigningProfile } from '../profiles';
import { obtainCertificates } from './obtain';
import { readSamsungProfile } from './profile';

/**
 * Asks Samsung for the certificates of a set while the install waits, and
 * answers the profile they make. Null, with nothing asked, for a set that did
 * not say its DUID and where no terminal is there to sign in from.
 */
export async function issuedOnTheSpot(
  duid: string | null,
  log: LogLine,
): Promise<SigningProfile | null> {
  if (!duid || !process.stdin.isTTY) {
    return null;
  }
  log('this set has no certificate from Samsung yet');
  await obtainCertificates({ duid, log });
  return readSamsungProfile();
}
