import { RoomId } from '@kromatv/client/together';
import type { DeepLink } from '#tv/shared/preview';

/** What the television opens by address: a title, or the room of people
 *  watching one together. */
export type AppLink = DeepLink | { type: 'room'; id: RoomId };

/** What a link of the web's address space names, or null for a page the
 *  television does not open. */
export function linkOf(href: string): AppLink | null {
  const [, page, id] = /^\/(movies|shows|together)\/([^/?#]+)/.exec(href) ?? [];
  if (!page || !id) {
    return null;
  }
  if (page === 'together') {
    const room = RoomId.safeParse(id);
    return room.success ? { type: 'room', id: room.data } : null;
  }
  return { type: page === 'shows' ? 'show' : 'movie', id };
}
