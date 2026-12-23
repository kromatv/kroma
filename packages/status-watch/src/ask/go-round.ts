import { setTimeout as pause } from 'node:timers/promises';
import type { Round } from '../advance';
import type { Why } from '../feed';
import { type Probe, type Service, SERVICES } from '../services';
import { askRelay } from './ask-relay';
import { askJson, askPage } from './ask-web';

const PATIENCE_MS = 10_000;
const SECOND_TRY_MS = 3000;
const UNHEARD = new Set<Why | null>(['unreached', 'silent']);

/** Asks one service one time. Answers what is wrong with it, or null. */
export type Ask = (probe: Probe) => Promise<Why | null>;

/** Another way to a relay that could not be reached. */
export type Detour = (host: string, signal: AbortSignal) => Promise<Why | null>;

export const askOnce: Ask = (probe) => {
  const signal = AbortSignal.timeout(PATIENCE_MS);
  if (probe.kind === 'relay') {
    return askRelay(probe.host, { signal });
  }
  return probe.kind === 'page'
    ? askPage(probe.url, signal)
    : askJson(probe.url, { expect: probe.expect, signal });
};

/**
 * Asks every service at the same time, and once more the ones that failed. Answers null when not
 * one of them answered: then it is the watcher that is cut off, and it has seen nothing. The second
 * try to a relay that could not be reached takes the `detour`, when there is one.
 */
export async function goRound(
  ask: Ask = askOnce,
  {
    services = SERVICES,
    restMs = SECOND_TRY_MS,
    detour,
  }: { services?: readonly Service[]; restMs?: number; detour?: Detour } = {},
): Promise<Round | null> {
  const found = await Promise.all(
    services.map(async ({ id, probe }) => {
      const why = await ask(probe);
      if (why === null) {
        return [id, null] as const;
      }
      await pause(restMs);
      if (detour && why === 'unreached' && probe.kind === 'relay') {
        return [id, await detour(probe.host, AbortSignal.timeout(PATIENCE_MS))] as const;
      }
      return [id, await ask(probe)] as const;
    }),
  );
  return found.every(([, why]) => UNHEARD.has(why)) ? null : new Map(found);
}
