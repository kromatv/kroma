import type { RequestContext } from '../../core/http';
import type { SubjectId } from './ids';
import { MatchCandidates, type RematchKind } from './schemas';

/** Correcting a wrong TMDB match on one catalog element. Both calls need
 * `library.manage`. */
export function rematchApi(ctx: RequestContext) {
  return {
    /** `query` replaces the text searched for; the scores still compare with the file's own name. */
    candidates: (kind: RematchKind, id: SubjectId, query?: string) =>
      ctx.get('/rematch/:kind/:id/candidates', MatchCandidates, {
        params: { kind, id },
        query: { q: query?.trim() },
        concurrency: 'latest',
      }),

    /** `null` clears it. The new art arrives with the usual update event. */
    set: (kind: RematchKind, id: SubjectId, tmdbId: number | null) =>
      ctx.post('/rematch/:kind/:id', { params: { kind, id }, body: { tmdbId } }),
  };
}
