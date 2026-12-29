import { ICON_MAX_BYTES } from '@kromatv/registry';
import { z } from 'zod';

/** `GET /api/desk`: the module whose icon the page draws, the icon as it stands
 *  and the server `kroma dev` installs each save on. With no `id` there is no
 *  module, and no file holds the icon until it is downloaded. */
export const Desk = z.object({
  id: z.string().nullable(),
  name: z.string(),
  tagline: z.string(),
  svg: z.string().nullable(),
  server: z.string().nullable(),
});
export type Desk = z.infer<typeof Desk>;

/** `PUT /api/icon`: what the icon becomes. */
export const SavedIcon = z.object({ svg: z.string().nonempty().max(ICON_MAX_BYTES) });
export type SavedIcon = z.infer<typeof SavedIcon>;
