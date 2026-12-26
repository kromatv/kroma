import type { RequestContext } from '../../core/http';
import type { SeasonId, SubjectId } from './ids';
import { ArtOffers, ArtShown, ChosenArt, type ArtKind, type ArtRole } from './schemas';

/** One picture of a title: the film, episode (`item`), show or season `id`, and
 * its `role`. */
export interface ArtSlot {
  kind: ArtKind;
  id: SubjectId | SeasonId;
  role: ArtRole;
}

/** The pictures an admin chooses for a film, an episode, a show or a season,
 * which come before the pictures beside its files and fetched art. Every call
 * needs `library.manage`; the new art arrives via the usual item/show update
 * event, a season's via its show's. */
export function chosenArtApi(ctx: RequestContext) {
  return {
    /** A picture is null when none was chosen. */
    get: (kind: ArtKind, id: SubjectId | SeasonId) =>
      ctx.get('/art/:kind/:id', ChosenArt, { params: { kind, id } }),

    /** Empty for a title KROMA did not recognize. Fails when TMDB did not answer. */
    offers: (kind: ArtKind, id: SubjectId | SeasonId) =>
      ctx.get('/art/:kind/:id/offers', ArtOffers, { params: { kind, id } }),

    choose: ({ kind, id, role }: ArtSlot, file: Blob) =>
      ctx.upload('/art/:kind/:id/:role', file, ArtShown, { params: { kind, id, role } }),

    /** `url` must be public. The server fetches it once and keeps it. */
    chooseLink: ({ kind, id, role }: ArtSlot, url: string) =>
      ctx.post('/art/:kind/:id/:role/link', ArtShown, {
        params: { kind, id, role },
        body: { url },
      }),

    /** `file` is one of `offers`. */
    chooseOffered: ({ kind, id, role }: ArtSlot, file: string) =>
      ctx.post('/art/:kind/:id/:role/offer', ArtShown, {
        params: { kind, id, role },
        body: { file },
      }),

    /** Back to the picture beside the title's files, or to the fetched one. */
    reset: ({ kind, id, role }: ArtSlot) =>
      ctx.delete('/art/:kind/:id/:role', { params: { kind, id, role } }),
  };
}
