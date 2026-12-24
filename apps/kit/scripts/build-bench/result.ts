import { z } from 'zod';

const save = z.object({
  what: z.string(),
  /** Milliseconds from the save to the page showing it, null when it never did. */
  took: z.number().nullable(),
  reloads: z.number(),
});

/** What a page did with one saved file. */
export type Save = z.infer<typeof save>;

/** One build and one session on the dev server, in milliseconds and bytes. */
export const run = z.object({
  build: z.number(),
  jsGzip: z.number(),
  css: z.number(),
  first: z.number(),
  again: z.number(),
  saves: z.array(save),
});

export type Run = z.infer<typeof run>;

/** Every run over one copy of the repository, as `--save` writes it. */
export const benched = z.object({ name: z.string(), runs: z.array(run) });

export type Benched = z.infer<typeof benched>;
