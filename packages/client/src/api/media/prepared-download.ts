import { z } from 'zod';
import type { RequestContext } from '../../core/http';
import type { ItemId } from './ids';

/** Where the file a phone's download is made into stands on the server: being
 * made, with `progress` from 0 to 1 once known; made, `bytes` long and served
 * with ranges by `downloadUrl`; or not made ahead, so `downloadUrl` streams it
 * as it is remuxed. */
export const PreparedDownload = z.discriminatedUnion('status', [
  z.object({ status: z.literal('preparing'), progress: z.number().min(0).max(1).nullable() }),
  z.object({ status: z.literal('ready'), bytes: z.number().int().nonnegative() }),
  z.object({ status: z.literal('stream') }),
]);
export type PreparedDownload = z.infer<typeof PreparedDownload>;

/** The download a phone keeps, made once on the server so an interrupted
 * transfer resumes. */
export function preparedDownloadApi(ctx: RequestContext) {
  return {
    /** Starts making the file `downloadUrl` serves for the same codecs, or says
     * how far it got. Ask again until it is `ready` or `stream`. */
    prepare: (id: ItemId, copyCodecs?: string[], videoCodecs?: string[]) =>
      ctx.post('/items/:id/download/prepare', PreparedDownload, {
        params: { id },
        query: { copy: copyCodecs, video: videoCodecs },
      }),
  };
}
