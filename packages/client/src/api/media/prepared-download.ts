import { z } from 'zod';
import type { Query, RequestContext } from '../../core/http';
import type { ItemId } from './ids';

/** What a phone's download keeps: the audio codecs it decodes (`copy`), the
 * picture codecs (`video`), and the audio tracks by `index` (`audio`, every
 * track when absent). An empty codec list means "decode none", which is not the
 * same as no list. `size: 'small'` asks for the smaller download, an AV1 picture
 * with its audio in AAC, whatever `copy` and `video` say, or a picture made light
 * at once in a codec `video` names, for an account with `lightDownloads` on.
 * `mixed` says that the phone plays a file whose picture goes from one of those
 * codecs to another and back, which a server that makes one light may then use. */
export interface DownloadChoice {
  copy?: string[];
  video?: string[];
  audio?: number[];
  size?: 'small';
  mixed?: true;
}

/** The query `downloadUrl` and `prepare` carry for a choice. */
export const downloadQuery = ({ copy, video, audio, size, mixed }: DownloadChoice): Query => ({
  copy,
  video,
  audio: audio?.map(String),
  size,
  mixed,
});

/** One of the connections a download comes on: of `lanes`, the one numbered `lane`
 * from 0 on, which carries every `lanes`-th block of `stripe` bytes. */
export type DownloadLane = Readonly<Record<'lane' | 'lanes' | 'stripe', number>>;

const kept = {
  audio: z.array(z.number().int().nonnegative()).optional(),
  picture: z.string().optional(),
  weighs: z.number().int().nonnegative().optional(),
};

/** Where the file a phone's download is made into stands on the server: being
 * made, with `progress` from 0 to 1 once known, and `follow` once `downloadUrl`
 * can already send it as it is written; made, `bytes` long and served with
 * ranges by `downloadUrl`; or not made ahead, so `downloadUrl` streams it as it
 * is remuxed. `audio` lists the tracks the file keeps by `index` when it drops
 * some; a server that keeps every track, or predates the choice, omits it. A
 * server that predates following omits `follow`. A smaller download is `waiting`
 * while the server has yet to make its picture, which it does only while nobody
 * watches, and `refused` where it cannot make it. For one made light at once,
 * `picture` is the codec the server chose and `weighs` about how many bytes it
 * will be. */
export const PreparedDownload = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('preparing'),
    progress: z.number().min(0).max(1).nullable(),
    follow: z.boolean().optional(),
    ...kept,
  }),
  z.object({ status: z.literal('ready'), bytes: z.number().int().nonnegative(), ...kept }),
  z.object({ status: z.literal('stream'), ...kept }),
  z.object({
    status: z.literal('waiting'),
    progress: z.number().min(0).max(1).nullable(),
    ...kept,
  }),
  z.object({ status: z.literal('refused'), ...kept }),
]);
export type PreparedDownload = z.infer<typeof PreparedDownload>;

/** Whether the server can make a smaller download of a title worth the wait,
 * about how many `bytes` it would weigh, and about how many `minutes` of work it
 * needs while nobody watches, once the server has measured itself. `now` when it
 * is made as soon as it is asked for, and sent while it is made. */
export const SmallDownload = z.object({
  offered: z.boolean(),
  bytes: z.number().int().nonnegative().optional(),
  minutes: z.number().int().nonnegative().optional(),
  now: z.boolean().optional(),
});
export type SmallDownload = z.infer<typeof SmallDownload>;

/** The download a phone keeps, made once on the server so an interrupted
 * transfer resumes. */
export function preparedDownloadApi(ctx: RequestContext) {
  return {
    /** Ask again until it is `ready` or `stream`, or `preparing` with `follow`. */
    prepare: (id: ItemId, choice: DownloadChoice) =>
      ctx.post('/items/:id/download/prepare', PreparedDownload, {
        params: { id },
        query: downloadQuery(choice),
      }),
    /** Says that the phone has the whole file, so the server deletes the one it
     * made for it. A server that predates this keeps it for a while. */
    discard: (id: ItemId, choice: DownloadChoice) =>
      ctx.delete('/items/:id/download/prepare', {
        params: { id },
        query: downloadQuery(choice),
      }),
    small: (id: ItemId, { audio, video }: Pick<DownloadChoice, 'audio' | 'video'>) =>
      ctx.get('/items/:id/download/small', SmallDownload, {
        params: { id },
        query: downloadQuery({ audio, video }),
      }),
    giveUpSmall: (id: ItemId) => ctx.delete('/items/:id/download/small', { params: { id } }),
  };
}
