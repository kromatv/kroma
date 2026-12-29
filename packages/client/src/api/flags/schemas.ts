import { z } from 'zod';
import { PublicUser, UserId } from '../accounts';

/** Who has a feature: everyone, whoever runs the server, the accounts it names
 * and no other, or nobody. */
export const FlagAudience = z.discriminatedUnion('to', [
  z.object({ to: z.literal('everyone') }),
  z.object({ to: z.literal('admins') }),
  z.object({ to: z.literal('accounts'), accounts: z.array(UserId) }),
  z.object({ to: z.literal('nobody') }),
]);
export type FlagAudience = z.infer<typeof FlagAudience>;

/** How far a feature has come. A `released` one is everyone's until an owner
 * chooses, a `beta` is still being tried and is nobody's. */
export const FlagStage = z.enum(['released', 'beta']);
export type FlagStage = z.infer<typeof FlagStage>;

/** One feature as the console lists it. `name` and `hint` are in the language
 * of the request, so a console lists a feature its own build does not know. */
export const FlagRow = z.object({
  key: z.string(),
  stage: FlagStage,
  name: z.string(),
  hint: z.string(),
  audience: FlagAudience,
});
export type FlagRow = z.infer<typeof FlagRow>;

/** `GET /admin/flags`: the features, and the accounts one can be given to. */
export const FlagList = z.object({ flags: z.array(FlagRow), people: z.array(PublicUser) });
export type FlagList = z.infer<typeof FlagList>;
