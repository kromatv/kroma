import { messageOf } from '../../shared/message-of';
import type { LogLine } from '../../shared/run';
import type { InstallContext, PlatformOptions } from '../platform';
import { keyFile } from './certificate/signing-key';
import { RefusedChain } from './install-failure';
import type { SigningProfile } from './profiles';
import { issuedOnTheSpot } from './samsung/issued-on-the-spot';
import { coversSet, readSamsungProfile } from './samsung/profile';

/**
 * Installs as the profile chosen, then once with Samsung's own certificates
 * for the set when it refuses that profile's chain, as it does a Tizen Studio
 * profile made for another set: the ones kept here, or new ones asked for on
 * the spot. Answers the `profile` option to remember for the set, and the
 * refusal when there is nothing else to sign with or nobody signed in.
 */
export async function samsungWhenRefused(
  { log }: Pick<InstallContext, 'log'>,
  chosen: SigningProfile,
  install: (profile: SigningProfile) => Promise<PlatformOptions>,
): Promise<PlatformOptions> {
  try {
    return await install(chosen);
  } catch (error_) {
    const issued =
      error_ instanceof RefusedChain ? await issuedInstead(chosen, error_.duid, log) : null;
    if (!issued) {
      throw error_;
    }
    return { profile: undefined, ...(await install(issued)) };
  }
}

async function issuedInstead(
  refused: SigningProfile,
  duid: string | null,
  log: LogLine,
): Promise<SigningProfile | null> {
  if (!duid || !coversSet(duid)) {
    log(
      `the set refused profile ${refused.name}: it takes only a certificate Samsung issued for it`,
    );
    return issuedOnTheSpot(duid, log).catch((error: unknown) => {
      log(messageOf(error));
      return null;
    });
  }
  const kept = readSamsungProfile();
  return kept && keyFile(kept.author) !== keyFile(refused.author) ? kept : null;
}
