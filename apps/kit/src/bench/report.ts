import { z } from 'zod';

const sceneCost = z.object({ id: z.string(), mount: z.number(), update: z.number() });

export const benchReport = z.object({
  yardstick: z.number(),
  scenes: z.array(sceneCost),
  failed: z.record(z.string(), z.string()),
});

/** What one component costs to appear, and to render again with nothing
 *  changed. Both end once the page is laid out. */
export type SceneCost = z.infer<typeof sceneCost>;

/** One run of the bench, its costs counted in yardsticks. `yardstick` is what
 *  one took at best, in milliseconds, and `failed` what each story that threw
 *  said. */
export type BenchReport = z.infer<typeof benchReport>;
