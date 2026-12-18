import { z } from 'zod';
import type { Query, RequestContext } from '../../core/http';
import type { ItemId } from './ids';

/** What a phone's download keeps: the audio codecs it decodes (`copy`), the
 * picture codecs (`video`), and the audio tracks by `index` (`audio`, every
 * track when absent). An empty codec list means "decode none", which is not the
 * same as no list. */
export interface DownloadChoice {
  copy?: string[];
  video?: string[];
  audio?: number[];
}

/** The query `downloadUrl` and `prepare` carry for a choice. */
export const downloadQuery = ({ copy, video, audio }: DownloadChoice): Query => ({
  copy,
  video,
  audio: audio?.map(String),
});

const kept = { audio: z.array(z.number().int().nonnegative()).optional() };

/** Where the file a phone's download is made into stands on the server: being
 * made, with `progress` from 0 to 1 once known, and `follow` once `downloadUrl`
 * can already send it as it is written; made, `bytes` long and served with
 * ranges by `downloadUrl`; or not made ahead, so `downloadUrl` streams it as it
 * is remuxed. `audio` lists the tracks the file keeps by `index` when it drops
 * some; a server that keeps every track, or predates the choice, omits it. A
 * server that predates following omits `follow`. */
export const PreparedDownload = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('preparing'),
    progress: z.number().min(0).max(1).nullable(),
    follow: z.boolean().optional(),
    ...kept,
  }),
  z.object({ status: z.literal('ready'), bytes: z.number().int().nonnegative(), ...kept }),
  z.object({ status: z.literal('stream'), ...kept }),
]);
export type PreparedDownload = z.infer<typeof PreparedDownload>;

/** The download a phone keeps, made once on the server so an interrupted
 * transfer resumes. */
export function preparedDownloadApi(ctx: RequestContext) {
  return {
    /** Starts making the file `downloadUrl` serves for the same choice, or says
     * how far it got. Ask again until it is `ready` or `stream`, or `preparing`
     * with `follow`. */
    prepare: (id: ItemId, choice: DownloadChoice = {}) =>
      ctx.post('/items/:id/download/prepare', PreparedDownload, {
        params: { id },
        query: downloadQuery(choice),
      }),
  };
}
