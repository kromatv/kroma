import { useEffect, useEffectEvent } from 'react';
import { type HeldLink, holdLink, useHeldLink } from '#mobile/lib/links/held-link';
import { wayTo } from '#mobile/lib/links/way-to';
import type { AuthSession } from '#mobile/lib/session';
import type { MobileAccount } from '#mobile/lib/storage';
import type { SignInForm } from './use-sign-in-form.hook';

type Known = Pick<AuthSession, 'accounts' | 'servers'>;

/** The profile that following `link` calls for: the only one of this phone on
 *  its server. Null when there is a choice, or when the link asks first. */
function profileFor(link: HeldLink, { accounts, servers }: Known): MobileAccount | null {
  const [only, ...others] = accounts.filter(({ serverUrl }) => serverUrl === link.page.origin);
  const waits = wayTo(link, { signedInTo: null, servers }).kind === 'wait';
  return only && others.length === 0 && waits ? only : null;
}

/** Opens the profile a link leads to as a press on it would, its lock and its
 *  PIN included, while the screen offers the profiles of this phone. Once for
 *  each link: a person who steps back is left to choose. */
export function useLinkedProfile(
  { accounts, servers }: Known,
  { phase, busy }: Pick<SignInForm, 'phase' | 'busy'>,
  enter: (account: MobileAccount) => void,
): void {
  const link = useHeldLink();
  const profile = link && !link.offered ? profileFor(link, { accounts, servers }) : null;
  const choosing = phase.kind === 'gate' && busy === null;
  const open = useEffectEvent(enter);
  useEffect(() => {
    if (link && profile && choosing) {
      holdLink({ ...link, offered: true });
      open(profile);
    }
  }, [link, profile, choosing]);
}
