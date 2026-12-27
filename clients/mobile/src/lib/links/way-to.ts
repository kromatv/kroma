import { type Invitation, invitationAt } from '#mobile/lib/invitation';
import type { ServerEntry } from '#mobile/lib/storage';
import type { HeldLink } from './held-link';

/** Where the phone stands when a link is to be followed: the server it is
 *  signed in to, and those it has been to. */
export interface Whereabouts {
  signedInTo: string | null;
  servers: readonly ServerEntry[];
}

/** What to do with a link: open its page, or the invitation it is, `ask` the
 *  person first, or `wait` until they are signed in. */
export type LinkWay =
  | { kind: 'page'; path: string }
  | { kind: 'join'; invitation: Invitation }
  | { kind: 'ask' | 'wait' };

/** Nobody can tell who wrote a link: a server this phone has never been to is
 *  asked about before anything is sent there. */
export function wayTo({ page, approved }: HeldLink, { signedInTo, servers }: Whereabouts): LinkWay {
  const known = servers.some(({ url }) => url === page.origin);
  const invitation = invitationAt(page);
  if (invitation) {
    return known ? { kind: 'join', invitation } : { kind: 'ask' };
  }
  if (signedInTo === page.origin) {
    return { kind: 'page', path: `${page.pathname}${page.search}` };
  }
  return { kind: approved || (known && !signedInTo) ? 'wait' : 'ask' };
}
