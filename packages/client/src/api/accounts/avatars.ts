import { z } from 'zod';

/** A drawn picture an account can wear, and where its still image is. */
export const AccountAvatar = z.object({ id: z.string(), url: z.string() });
export type AccountAvatar = z.infer<typeof AccountAvatar>;

/** Avatars that go together. The `id` names the row to the interface, which
 * holds its title: a server may send one this client has no title for. */
export const AvatarRow = z.object({ id: z.string(), avatars: AccountAvatar.array() });
export type AvatarRow = z.infer<typeof AvatarRow>;

/** Every avatar the server draws (`GET /avatars`). */
export const AvatarCatalogue = z.object({ rows: AvatarRow.array() });
export type AvatarCatalogue = z.infer<typeof AvatarCatalogue>;

const DRAWN = /(\/api\/avatars\/[\w-]+)\.webp(\?.*)?$/;

/** The same avatar moving, for the address of one the server draws, at any
 * size. Null for a photo, which has no such picture. */
export function movingAvatar(url: string | null | undefined): string | null {
  return url && DRAWN.test(url) ? url.replace(DRAWN, '$1.avif') : null;
}
