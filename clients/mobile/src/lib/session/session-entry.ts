import type { AuthResult, User } from '@kromatv/client/accounts';
import type { Credential } from './refresh';

/** A session about to open: the server, the credential it spends, the bearer
 *  it starts with when the server gave one, and the profile. */
export interface SessionEntry extends Credential {
  url: string;
  token?: string;
  user: User;
  mediaTicket?: string;
}

/** The session a sign-in on `url` returned. */
export function entryOf(url: string, result: AuthResult): SessionEntry {
  return {
    url,
    accessToken: result.accessToken,
    token: result.token,
    user: result.user,
    mediaTicket: result.mediaTicket,
  };
}
