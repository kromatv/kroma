import { z } from 'zod';

/** A song the server recognised in the sound of a title, and when it is heard. */
export const SongHeard = z.object({
  title: z.string(),
  artist: z.string().nullish(),
  startMs: z.number(),
  endMs: z.number(),
});
export type SongHeard = z.infer<typeof SongHeard>;

/** What can be said of the scenes of a title. A part is absent until the server
 * has looked for it, and empty when it found nothing. */
export const OnScreen = z.object({ songs: z.array(SongHeard).nullish() });
export type OnScreen = z.infer<typeof OnScreen>;
