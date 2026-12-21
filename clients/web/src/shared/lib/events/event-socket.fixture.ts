import { vi } from 'vitest';

/** An event socket as a test drives it: the frames it hands on. */
export interface EventSocket {
  onmessage: ((event: MessageEvent) => void) | null;
}

/** Stands a fake in for `WebSocket`, and answers every socket opened since,
 *  in the order they opened. */
export function openedSockets(): EventSocket[] {
  const sockets: EventSocket[] = [];
  class Socket implements EventSocket {
    onmessage: ((event: MessageEvent) => void) | null = null;
    close = vi.fn();
    constructor() {
      sockets.push(this);
    }
  }
  vi.stubGlobal('WebSocket', Socket);
  return sockets;
}

/** Hands `frame` to whoever listens on `socket`, as the server would send it. */
export function announce(socket: EventSocket | undefined, frame: object): void {
  socket?.onmessage?.(new MessageEvent('message', { data: JSON.stringify(frame) }));
}
