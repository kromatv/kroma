import type { KromaClient } from '@kromatv/client';
import { KromaEvents, StoreOpEvent } from '@kromatv/client/events';
import { foldOpEvent, type StoreOp } from '#admin/features/modules/module-ops';

const EMPTY_OPS: Record<string, StoreOp> = Object.freeze({});

function opsSocket(
  baseUrl: string,
  client: KromaClient | undefined,
  onFrame: (frame: StoreOpEvent) => void,
) {
  let socket: KromaEvents<{ type: string }> | null = null;
  const hear = (event: unknown) => {
    const frame = StoreOpEvent.safeParse(event);
    if (frame.success) {
      onFrame(frame.data);
    }
  };
  return {
    open() {
      if (socket) {
        return;
      }
      socket = new KromaEvents<{ type: string }>(baseUrl, {
        token: () => client?.sessionToken,
        refresh: () => client?.refreshSession() ?? Promise.resolve(undefined),
        onEvent: hear,
      });
      socket.connect();
    },
    close() {
      socket?.close();
      socket = null;
    },
  };
}

/** The store operations one console follows: their history, folded from the
 *  `module.op.*` frames of a socket opened with the first subscriber and
 *  closed with the last. */
export function createStoreOps(baseUrl: string, client?: KromaClient) {
  let ops = EMPTY_OPS;
  const listeners = new Set<() => void>();
  const socket = opsSocket(baseUrl, client, (frame) => {
    ops = foldOpEvent(ops, frame);
    for (const listener of listeners) {
      listener();
    }
  });

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    socket.open();
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        socket.close();
      }
    };
  };

  return {
    subscribe,
    getSnapshot: () => ops,
    dispose() {
      socket.close();
      listeners.clear();
    },
  };
}

/** What one console's store operations offer its pages. */
export type StoreOps = ReturnType<typeof createStoreOps>;
