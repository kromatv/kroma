import { z } from 'zod';
import { CastMember } from './credits';

/** When something is on screen or heard in a title, in milliseconds. */
export const Stretch = z.object({ startMs: z.number(), endMs: z.number() });
export type Stretch = z.infer<typeof Stretch>;

/** A member of the cast, and the stretches of a title they are seen in. */
export const PersonOnScreen = CastMember.extend({ seen: z.array(Stretch) });
export type PersonOnScreen = z.infer<typeof PersonOnScreen>;

/** A song the server recognised in the sound of a title, and when it is heard. */
export const SongHeard = Stretch.extend({ title: z.string(), artist: z.string().nullish() });
export type SongHeard = z.infer<typeof SongHeard>;

/** What can be said of the scenes of a title. A part is absent until the server
 * has looked for it, and empty when it found nothing. */
export const OnScreen = z.object({
  cast: z.array(PersonOnScreen).nullish(),
  songs: z.array(SongHeard).nullish(),
});
export type OnScreen = z.infer<typeof OnScreen>;
