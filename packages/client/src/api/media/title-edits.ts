import type { RequestContext } from '../../core/http';
import type { SeasonId, SubjectId } from './ids';
import { TitleEdit, type TitleKind } from './schemas';
import { TmdbPeople, TmdbStudios } from './title-edit-suggestions';

/** What a person who manages the library writes by hand about a film, a show
 * or a season, in place of the provider's text in every language. Every call
 * needs `library.manage`; the change arrives via the usual item/show update
 * event, a season's via its show's. */
export function titleEditsApi(ctx: RequestContext) {
  return {
    /** A field is null where it follows the provider. */
    get: (kind: TitleKind, id: SubjectId | SeasonId) =>
      ctx.get('/edits/:kind/:id', TitleEdit, { params: { kind, id } }),

    /** Resolves with the edit as kept: trimmed, an empty field back on the provider. */
    put: (kind: TitleKind, id: SubjectId | SeasonId, edit: TitleEdit) =>
      ctx.put('/edits/:kind/:id', TitleEdit, { params: { kind, id }, body: edit }),

    /** A newer call cancels the one in flight. Rejects with a 502 when TMDB does not answer. */
    people: (query: string) =>
      ctx.get('/edits/people', TmdbPeople, {
        query: { q: query.trim() },
        concurrency: 'latest',
      }),

    /** As {@link people}. */
    studios: (query: string) =>
      ctx.get('/edits/studios', TmdbStudios, {
        query: { q: query.trim() },
        concurrency: 'latest',
      }),
  };
}
