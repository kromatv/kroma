import type { ClientMessage, KromaEventsOptions, ServerEvent } from '@kromatv/client/events';

/** Stands in for the event socket: it keeps what is asked of it, in order, and
 * opens, drops and hears when a test says so. */
export class FakeSocket {
  static readonly dialled: FakeSocket[] = [];

  readonly log: (ClientMessage | 'connect' | 'close')[] = [];
  readonly options: KromaEventsOptions;
  open = false;

  constructor(_baseUrl: string, options: KromaEventsOptions) {
    this.options = options;
    FakeSocket.dialled.push(this);
  }

  connect(): void {
    this.log.push('connect');
  }

  close(): void {
    this.log.push('close');
  }

  send(message: ClientMessage): boolean {
    this.log.push(message);
    return true;
  }

  opens(): void {
    this.open = true;
    this.options.onOpen?.();
  }

  drops(): void {
    this.open = false;
    this.options.onClose?.();
  }

  hears(event: ServerEvent): void {
    this.options.onEvent?.(event);
  }
}
