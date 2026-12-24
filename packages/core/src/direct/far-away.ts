import { probeHealth } from '../connection/health-probe';
import { NEAR_MS, roundTrip } from './round-trip';

const PATIENCE_MS = 3000;

const known = new Map<string, Promise<boolean>>();
const far = new Set<string>();

/** Whether the server at `base` is so far that whoever waits for its answer feels
 * it. Measured once for each address, or until it answers. */
export function isFarAway(base: string): Promise<boolean> {
  const measured = known.get(base) ?? measure(base);
  known.set(base, measured);
  return measured;
}

async function measure(base: string): Promise<boolean> {
  const ms = await roundTrip(base, answers);
  if (!Number.isFinite(ms)) {
    known.delete(base);
    return false;
  }
  if (ms > NEAR_MS) {
    far.add(base);
  }
  return far.has(base);
}

/** Whether the server at `base` was already found to be far away, for whoever
 * cannot wait for the measure. */
export const isKnownFarAway = (base: string): boolean => far.has(base);

const answers = async (base: string) =>
  (await probeHealth(globalThis.fetch, base, PATIENCE_MS)) !== null;
