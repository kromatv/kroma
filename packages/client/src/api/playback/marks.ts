import { z } from 'zod';
import type { RequestContext } from '../../core/client';
import { ItemId, ShowId, type SubjectId } from '../media';

const TitleIds = z.array(z.union([ItemId, ShowId]));

/** What a user says of a title by hand: watched, on their list, or not for them. */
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
  };
}
