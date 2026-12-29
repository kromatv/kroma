import { z } from 'zod';

/** How the admin arranged the home: the kinds of row in `order` stand in that
 * order, and a kind in `hidden` has no row. With no `order` the server lays the
 * rows in the one it learns from what is watched. */
export const HomeArrangement = z.object({
  order: z.array(z.string()).default([]),
  hidden: z.array(z.string()).default([]),
});
export type HomeArrangement = z.infer<typeof HomeArrangement>;

/** `GET /api/admin/home/rows`: the arrangement, and in `kinds` every kind of
 * row there is, in the order a home nobody arranged is written in. */
export const HomeRows = HomeArrangement.extend({ kinds: z.array(z.string()) });
export type HomeRows = z.infer<typeof HomeRows>;
