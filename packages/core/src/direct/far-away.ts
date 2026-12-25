import { probeHealth } from '../connection/health-probe';
import { NEAR_MS, roundTrip } from './round-trip';

const PATIENCE_MS = 1000;

const known = new Map<string, Promise<boolean>>();
const far = new Set<string>();

/** Whether the server at `base` is so far that whoever waits for its answer feels
 * it, which includes one that leaves the question open for a second because the
 * line is busy. Measured once for each address, or until it answers. */
export function isFarAway(base: string): Promise<boolean> {
  const measured = known.get(base) ?? measure(base);
  known.set(base, measured);
  return measured;
}

async function measure(base: string): Promise<boolean> {
  const startedAt = Date.now();
  const ms = await roundTrip(base, answers);
  const isSilent = !Number.isFinite(ms);
  if (isSilent) {
    known.delete(base);
  }
  const isFar = isSilent ? Date.now() - startedAt >= PATIENCE_MS : ms > NEAR_MS;
  if (isFar) {
    far.add(base);
  } else {
    far.delete(base);
  }
  return isFar;
}

/** Whether the server at `base` was already found to be far away, for whoever
 * cannot wait for the measure. */
export const isKnownFarAway = (base: string): boolean => far.has(base);

const answers = async (base: string) =>
  (await probeHealth(globalThis.fetch, base, PATIENCE_MS)) !== null;
