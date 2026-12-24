import type { KromaClient } from '@kromatv/client';
import type { FlowId, FlowKeys, FlowResult, ProviderId } from '@kromatv/client/sso';

/** What a flow through a provider is for: signing in, adding the provider to
 * the signed-in account, or an admin trying a provider out. */
export type FlowPurpose = 'signIn' | 'link' | 'test';

/** The half of a flow a client keeps while the person is at the provider. */
export interface PendingFlow {
  flowId: FlowId;
  secret: string;
  purpose: FlowPurpose;
  provider: ProviderId;
  /** Where in the client the person was, to put them back there. */
  returnTo: string;
}

/** Where a client keeps its one pending flow. A web page keeps it in the tab,
 * because the tab itself goes to the provider; an app keeps it in memory. */
export interface FlowStore {
  save(flow: PendingFlow): void;
  /** The pending flow, when it is the one `flowId` names. */
  load(flowId: string): PendingFlow | null;
  clear(): void;
}

/** How a flow ended, with what it was for and the keys that collected it. A
 * result that left an identity waiting can still be claimed with `keys`. */
export interface FlowEnd {
  purpose: FlowPurpose;
  provider: ProviderId;
  returnTo: string;
  keys: FlowKeys;
  result: FlowResult;
}

/** A store for a shell whose app stays open while the person is at the
 * provider, which is every shell but a web page. */
export function memoryFlowStore(): FlowStore {
  let pending: PendingFlow | null = null;
  return {
    save: (flow) => {
      pending = flow;
    },
    load: (flowId) => (pending?.flowId === flowId ? pending : null),
    clear: () => {
      pending = null;
    },
  };
}

/** What a flow's return names: the flow, and the code that collects it. */
export interface NamedFlow {
  flow: string;
  code: string;
}

function waits(result: FlowResult): boolean {
  return (
    result.status === 'requested' ||
    result.status === 'emailTaken' ||
    result.status === 'invitationOnly'
  );
}

function keysIn(address: string): NamedFlow | null {
  const query = address.includes('?') ? address.slice(address.indexOf('?') + 1) : '';
  const params = new URLSearchParams(query.split('#')[0]);
  const flow = params.get('flow');
  const code = params.get('code');
  return flow && code ? { flow, code } : null;
}

async function collect(
  client: KromaClient,
  store: FlowStore,
  named: NamedFlow,
): Promise<FlowEnd | null> {
  const pending = store.load(named.flow);
  if (!pending) {
    return null;
  }
  const { flowId, secret, purpose, provider, returnTo } = pending;
  const keys: FlowKeys = { flowId, secret, code: named.code };
  try {
    const result = await client.sso.finish(keys);
    if (!waits(result)) {
      store.clear();
    }
    return { purpose, provider, returnTo, keys, result };
  } catch (error) {
    store.clear();
    throw error;
  }
}

/** Collects the flow an address (or its two query values) names. `null` when
 * this client did not begin that flow: the address was opened somewhere else.
 * An outcome is given once, so two callers resuming the same flow at the same
 * time share one answer. */
export function flowReturns(client: KromaClient, store: FlowStore) {
  const collecting = new Map<string, Promise<FlowEnd | null>>();

  return (address: string | NamedFlow): Promise<FlowEnd | null> => {
    const named = typeof address === 'string' ? keysIn(address) : address;
    if (!named) {
      return Promise.resolve(null);
    }
    const shared = collecting.get(named.flow);
    if (shared) {
      return shared;
    }
    const answer = collect(client, store, named).finally(() => collecting.delete(named.flow));
    collecting.set(named.flow, answer);
    return answer;
  };
}
