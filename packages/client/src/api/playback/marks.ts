import { z } from 'zod';
import type { RequestContext } from '../../core/client';
import { ItemId, ShowId, type SubjectId } from '../media';
import { Reaction } from './schemas';

const TitleId = z.union([ItemId, ShowId]);
const TitleIds = z.array(TitleId);
const Reactions = z.array(z.object({ id: TitleId, reaction: Reaction }));

/** What a user says of a title by hand: watched, on their list, not for them,
 *  liked or loved. */
export function marksApi(ctx: RequestContext) {
  return {
    watched: () => ctx.get('/watched', ItemId.array()),

    /** Also clears where it was left. */
    markWatched: (itemId: ItemId) => ctx.put('/watched/:itemId', { params: { itemId } }),

    unmarkWatched: (itemId: ItemId) => ctx.delete('/watched/:itemId', { params: { itemId } }),

    /** Titles and shows, newest first. */
    myList: () => ctx.get('/my-list', TitleIds),

    addToList: (id: SubjectId) => ctx.put('/my-list/:id', { params: { id } }),

    removeFromList: (id: SubjectId) => ctx.delete('/my-list/:id', { params: { id } }),

    reactions: () => ctx.get('/reactions', Reactions),

    /** Replaces what the user said before. */
    react: (id: SubjectId, reaction: Reaction) =>
      ctx.put('/reactions/:id/:reaction', { params: { id, reaction } }),

    unreact: (id: SubjectId) => ctx.delete('/reactions/:id', { params: { id } }),
  };
}
