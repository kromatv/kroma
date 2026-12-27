import { InviteToken } from '@kromatv/client/accounts';
import { serverPage } from '#mobile/lib/links/server-page';

/** An invitation to join a server: where it is, and the token that opens an
 *  account there. */
export interface Invitation {
  serverUrl: string;
  token: InviteToken;
}

const ADDRESS = /https?:\/\/\S+/gi;
const TOKEN = /^[\w-]+/;

/** The invitation a server's `page` is, null for any other of its pages. */
export function invitationAt(page: URL): Invitation | null {
  const invite = page.pathname === '/join' ? page.searchParams.get('invite') : null;
  const [token] = TOKEN.exec(invite ?? '') ?? [];
  return token ? { serverUrl: page.origin, token: InviteToken.parse(token) } : null;
}

/** The invitation in what a person pasted: its link, to the server or to the
 *  app, alone or inside the message it came in. Null when there is none. */
export function readInvitation(pasted: string): Invitation | null {
  for (const address of pasted.match(ADDRESS) ?? []) {
    const page = serverPage(address);
    const invitation = page && invitationAt(page);
    if (invitation) {
      return invitation;
    }
  }
  return null;
}

/** The link of the invitation `token` to the server at `serverUrl`. */
export function invitationLink(serverUrl: string, token: string): string {
  return `${serverUrl}/join?invite=${token}`;
}
