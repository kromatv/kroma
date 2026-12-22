import { b64url } from '@kromatv/relay-grant';
import { hashOf } from '../licence-key';

const TOKEN_BYTES = 32;

/** A link that lets one passkey in, once, and the statement that makes it work. */
export interface Invitation {
  link: string;
  sql: string;
}

/** Makes an invitation to the operator's page of the service at `site`. Its token is in the
 *  part of the address a browser never sends. */
export async function newInvitation(site: string, expiresAt: number): Promise<Invitation> {
  const token = b64url(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)));
  return {
    link: `${site}/operator/door/join#${token}`,
    sql: `INSERT INTO invitations (hash, expires_at) VALUES ('${await hashOf(token)}', ${expiresAt})`,
  };
}
