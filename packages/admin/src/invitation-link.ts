/** The address a person opens to redeem an invitation: the one the server made
 * for it, else the join page of the server at `origin`. */
export function invitationLink(
  invite: { url: string | null; token: string },
  origin: string,
): string {
  return invite.url ?? `${origin}/join?invite=${invite.token}`;
}
