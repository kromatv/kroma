export const NEAR_MS = 100;
const MUCH_NEARER = 1.5;

/** Whether the server answers at `base` within the caller's patience. */
export type Ask = (base: string) => Promise<boolean>;

/** Whether the server's public address is the better way to it: always up to a
 * round trip of 100 ms, and past that only when the usual address is half as
 * far again or silent. On a long line one lost packet slows a connection down
 * for seconds, and whatever answers at the usual address makes up for the loss
 * from nearer by. */
export async function isBetterWay(direct: string, usual: string, ask: Ask): Promise<boolean> {
  const directMs = await roundTrip(direct, ask);
  return directMs <= NEAR_MS || directMs * MUCH_NEARER < (await roundTrip(usual, ask));
}

/** The better of two, since the first may have to open its connection. */
export async function roundTrip(base: string, ask: Ask): Promise<number> {
  const first = await timed(base, ask);
  return Math.min(first, await timed(base, ask));
}

async function timed(base: string, ask: Ask): Promise<number> {
  const startedAt = Date.now();
  return (await ask(base)) ? Date.now() - startedAt : Number.POSITIVE_INFINITY;
}
