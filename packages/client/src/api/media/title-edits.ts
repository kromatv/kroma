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
    /** What was written for a title, each field null where it follows the provider. */
    get: (kind: TitleKind, id: SubjectId | SeasonId) =>
      ctx.get('/edits/:kind/:id', TitleEdit, { params: { kind, id } }),

    /** Keep `edit` in place of what was written before. Resolves to the edit as
     * the server kept it: trimmed, each empty field back on the provider. */
    put: (kind: TitleKind, id: SubjectId | SeasonId, edit: TitleEdit) =>
      ctx.put('/edits/:kind/:id', TitleEdit, { params: { kind, id }, body: edit }),

    /** The people TMDB offers for `query`, a name being typed, asked in the
     * reader's language. A newer call cancels the one still in flight. Rejects
     * with a 502 when TMDB does not answer. */
    people: (query: string) =>
      ctx.get('/edits/people', TmdbPeople, {
        query: { q: query.trim() },
        concurrency: 'latest',
      }),

    /** The studios TMDB offers for `query`, as {@link people} does. */
    studios: (query: string) =>
      ctx.get('/edits/studios', TmdbStudios, {
        query: { q: query.trim() },
        concurrency: 'latest',
      }),
  };
}
