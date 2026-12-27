import { appLink } from '@kromatv/site-meta';

/** The address a person opens to redeem an invitation: the page the server made
 * for it, else the join page of the server at `origin`. It opens in the KROMA
 * app for whoever has it, except a page without https: that one is on a home
 * network, which may have no internet. */
export function invitationLink(
  invite: { url: string | null; token: string },
  origin: string,
): string {
  const page = invite.url ?? `${origin}/join?invite=${invite.token}`;
  return page.startsWith('https://') ? appLink(page) : page;
}
