import { FlowId, FlowResult, ProviderId } from '@kromatv/client/sso';
import type { FlowStore } from '@kromatv/core';
import { z } from 'zod';
import { tryStorage } from '#web/shared/lib/device/try-storage';

const PENDING_KEY = 'kroma.sso.flow';
const OUTCOME_KEY = 'kroma.sso.outcome';

export const FlowPurpose = z.enum(['signIn', 'link', 'test']);
export type FlowPurpose = z.infer<typeof FlowPurpose>;

const PendingFlow = z.object({
  flowId: FlowId,
  secret: z.string(),
  purpose: FlowPurpose,
  provider: ProviderId,
  returnTo: z.string(),
});

const FlowOutcome = z.object({
  purpose: FlowPurpose,
  provider: ProviderId,
  result: FlowResult,
});
export type FlowOutcome = z.infer<typeof FlowOutcome>;

const read = <T>(key: string, schema: z.ZodType<T>): T | null =>
  tryStorage(() => schema.parse(JSON.parse(String(window.sessionStorage.getItem(key)))));

const write = (key: string, value: unknown): void =>
  void tryStorage(() => window.sessionStorage.setItem(key, JSON.stringify(value)));

const remove = (key: string): void => void tryStorage(() => window.sessionStorage.removeItem(key));

/** Keeps a pending flow in this tab, which is the one that goes to the
 * provider and comes back. A flow opened in another tab or another browser
 * finds nothing here. */
export const tabFlowStore: FlowStore = {
  save: (flow) => write(PENDING_KEY, flow),
  load: (flowId) => {
    const flow = read(PENDING_KEY, PendingFlow);
    return flow?.flowId === flowId ? flow : null;
  },
  clear: () => remove(PENDING_KEY),
};

/** Hands a flow's result to the page that began it. */
export function leaveOutcome(outcome: FlowOutcome): void {
  write(OUTCOME_KEY, outcome);
}

/** Reads the result a flow of `purpose` left, once. */
export function takeOutcome(purpose: FlowPurpose): FlowOutcome | null {
  const outcome = read(OUTCOME_KEY, FlowOutcome);
  if (outcome?.purpose !== purpose) {
    return null;
  }
  remove(OUTCOME_KEY);
  return outcome;
}
