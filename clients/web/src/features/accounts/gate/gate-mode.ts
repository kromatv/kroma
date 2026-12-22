import type { AuthConfig, StoredSession } from '@kromatv/client/accounts';
import type { PickStep } from '#web/features/accounts/use-profile-pick.hook';
import { safeRedirect } from '#web/shared/lib/navigation/safe-redirect';

const PRODUCT = 'KROMA';

/** What the gate shows: the profiles, or one step on the way into one. */
export type GateMode = { kind: 'pick' } | { kind: 'forgot'; identifier: string } | PickStep;

/** What the gate opens on: the profiles when there are some to show, else the
 * sign-in form. */
export function entryMode(
  config: Pick<AuthConfig, 'publicUserList'>,
  accounts: readonly StoredSession[],
): GateMode {
  if (config.publicUserList || accounts.length > 0) {
    return { kind: 'pick' };
  }
  return { kind: 'login', user: null };
}

/** The name a server's owner gave it, or `null` when it kept the product's. */
export function givenName({ serverName }: Pick<AuthConfig, 'serverName'>): string | null {
  return serverName && serverName !== PRODUCT ? serverName : null;
}

/** Where to put a person back once a provider has signed them in: the page the
 * gate covers, or the one the sign-in address asks for. */
export function pathToReturnTo({
  pathname,
  search,
  hash,
}: Pick<Location, 'pathname' | 'search' | 'hash'>): string {
  const asked = new URLSearchParams(search).get('redirect');
  return safeRedirect(pathname === '/login' ? asked : `${pathname}${search}${hash}`) ?? '/';
}
