import { InviteToken } from '@kromatv/client/accounts';

/** An invitation to join a server: where it is, and the token that opens an
 *  account there. */
export interface Invitation {
  serverUrl: string;
  token: InviteToken;
}

const LINK = /(https?:\/\/[^\s/?#]+)\/join\?invite=([\w-]+)/i;

/** The invitation in what a person pasted: its link, alone or inside the
 *  message it came in. Null when there is none. */
export function readInvitation(pasted: string): Invitation | null {
  const [, serverUrl, token] = LINK.exec(pasted) ?? [];
  return serverUrl && token ? { serverUrl, token: InviteToken.parse(token) } : null;
}

/** The link of the invitation `token` to the server at `serverUrl`. */
export function invitationLink(serverUrl: string, token: string): string {
  return `${serverUrl}/join?invite=${token}`;
}
