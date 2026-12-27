import { appLink } from '@kromatv/site-meta';

/** The address a person opens to redeem an invitation, in the KROMA app when
 * they have it: the page the server made for it, else the join page of the
 * server at `origin`. */
export function invitationLink(
  invite: { url: string | null; token: string },
  origin: string,
): string {
  return appLink(invite.url ?? `${origin}/join?invite=${invite.token}`);
}
