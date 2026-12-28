import { z } from 'zod';
import { type Counters, SIZE, type Usage } from './spending';

const LEFT_ALONE_MS = 15 * 60_000;
const PAGE_CLOSED_MS = 2 * 60_000;
const LONGEST_MS = 3 * 60 * 60_000;

const Life = z.object({
  startedAt: z.number(),
  seenAt: z.number(),
  isPageClosed: z.boolean(),
  countedAt: z.number(),
  counters: z.object({ cpuSeconds: z.number(), sentBytes: z.number() }),
});
/** What a copy of the server remembers of its visitor and of what it has used. */
export type Life = z.infer<typeof Life>;

export function beginLife(now: number): Life {
  return {
    startedAt: now,
    seenAt: now,
    isPageClosed: false,
    countedAt: now,
    counters: { cpuSeconds: 0, sentBytes: 0 },
  };
}

export function readLife(stored: unknown): Life | null {
  return Life.safeParse(stored).data ?? null;
}

/** Whether the copy has served its time: its visitor left, or stayed for three hours. */
export function isOver(life: Life, now: number): boolean {
  const patience = life.isPageClosed ? PAGE_CLOSED_MS : LEFT_ALONE_MS;
  return now - life.seenAt >= patience || now - life.startedAt >= LONGEST_MS;
}

/** What was used since the last count, and the life that remembers this one. A machine that
 * no longer says what it used is taken to have worked all the time. */
export function count(
  life: Life,
  counters: Counters | null,
  now: number,
): { life: Life; usage: Usage } {
  const seconds = (now - life.countedAt) / 1000;
  const usage = counters
    ? {
        cpuSeconds: Math.max(0, counters.cpuSeconds - life.counters.cpuSeconds),
        sentBytes: Math.max(0, counters.sentBytes - life.counters.sentBytes),
      }
    : { cpuSeconds: seconds * SIZE.vcpu, sentBytes: 0 };
  const counted = { ...life, countedAt: now, counters: counters ?? life.counters };
  return { life: counted, usage: { seconds, ...usage } };
}
