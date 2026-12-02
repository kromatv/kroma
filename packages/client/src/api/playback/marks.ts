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
    /** Item ids the user has marked (or finished) as watched. Clients hydrate
     * this into a set once and badge cards from it. */
    watched: () => ctx.get('/watched', ItemId.array()),

    /** Mark an item as watched by hand (also clears its resume position). */
    markWatched: (itemId: ItemId) => ctx.put('/watched/:itemId', { params: { itemId } }),

    /** Clear an item's watched flag. */
    unmarkWatched: (itemId: ItemId) => ctx.delete('/watched/:itemId', { params: { itemId } }),

    /** Item AND show ids in the user's "Ma liste", newest first. */
    myList: () => ctx.get('/my-list', TitleIds),

    /** Add a title to the user's list. */
    addToList: (id: SubjectId) => ctx.put('/my-list/:id', { params: { id } }),

    /** Remove a title from the user's list. */
    removeFromList: (id: SubjectId) => ctx.delete('/my-list/:id', { params: { id } }),

    /** Item AND show ids the user said they are not interested in, newest first. */
    notInterested: () => ctx.get('/not-interested', TitleIds),

    /** Say the user is not interested in a title: no recommendation offers it again. */
    markNotInterested: (id: SubjectId) => ctx.put('/not-interested/:id', { params: { id } }),

    /** Take back that the user is not interested in a title. */
    unmarkNotInterested: (id: SubjectId) => ctx.delete('/not-interested/:id', { params: { id } }),

    /** What the user said of each title, newest first. */
    reactions: () => ctx.get('/reactions', Reactions),

    /** Say the user finds a title not for them, likes it or loves it, in place of
     *  anything they said of it before. */
    react: (id: SubjectId, reaction: Reaction) =>
      ctx.put('/reactions/:id/:reaction', { params: { id, reaction } }),

    /** Forget what the user said of a title. */
    unreact: (id: SubjectId) => ctx.delete('/reactions/:id', { params: { id } }),
  };
}
