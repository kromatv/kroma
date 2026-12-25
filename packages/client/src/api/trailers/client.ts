import type { RequestContext } from '../../core/client';
import type { TmdbKind } from '../discovery';
import { TrailerList, TrailerPreparation } from './schemas';

/** A title's trailers, by its TMDB id, whether or not the library holds it. */
export default function trailersApi(ctx: RequestContext) {
  return {
    /** Best first for this viewer. */
    list: (kind: TmdbKind, tmdbId: number) =>
      ctx.get('/trailers/:kind/:tmdbId', TrailerList, { params: { kind, tmdbId } }),

    /** Poll until it answers `ready`. */
    prepare: (kind: TmdbKind, tmdbId: number, video: string) =>
      ctx.post('/trailers/:kind/:tmdbId/:video/prepare', TrailerPreparation, {
        params: { kind, tmdbId, video },
      }),

    /** An MP4 served with `Range`. Carries the media ticket, as the element cannot send a header. */
    streamUrl: (kind: TmdbKind, tmdbId: number, video: string) =>
      ctx.url('/trailers/:kind/:tmdbId/:video/stream', {
        params: { kind, tmdbId, video },
        query: { t: ctx.mediaTicket() },
      }),
  };
}

declare module '../../core/client' {
  interface Domains {
    trailers: ReturnType<typeof trailersApi>;
  }
}
