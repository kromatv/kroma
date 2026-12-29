import { z } from 'zod';

/** Whether an account has each feature, by the flag's key. */
export const FlagValues = z.record(z.string(), z.boolean());
export type FlagValues = z.infer<typeof FlagValues>;
