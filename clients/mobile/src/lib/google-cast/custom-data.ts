import { z } from 'zod';

/** What a load leaves on the TV's media, so a sender that joins the session
 *  later knows which title is playing. */
export const CastCustomData = z.object({ itemId: z.string().nonempty() });
export type CastCustomData = z.infer<typeof CastCustomData>;
