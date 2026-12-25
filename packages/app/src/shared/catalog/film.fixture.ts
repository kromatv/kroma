import type { MediaItem } from '@kromatv/client/media';
import { mediaItem, metadata } from '@kromatv/client/test';

/** A film called `title`, its art at `/api/images/<id>.webp`, with `over` laid
 *  over it as the server would send it. */
export function film(id: string, title: string, over: Record<string, unknown> = {}): MediaItem {
  const art = metadata({ title, backdropUrl: `/api/images/${id}.webp` });
  return mediaItem(id, { title, metadata: art, ...over });
}
