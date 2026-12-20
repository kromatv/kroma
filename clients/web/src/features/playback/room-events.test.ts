import { describe, expect, it, vi } from 'vitest';

interface Handlers {
  token: () => string | null;
  refresh: () => Promise<unknown>;
  onOpen: () => void;
  onEvent: (frame: unknown) => void;
}

interface Opened {
  base: string;
  handlers: Handlers;
  connected: number;
  closed: number;
}

const streams = vi.hoisted((): Opened[] => []);

const KromaEvents = vi.hoisted(() =>
  vi.fn(function Events(this: Record<string, unknown>, base: string, handlers: Handlers) {
    const opened = { base, handlers, connected: 0, closed: 0 };
    streams.push(opened);
    this.connect = () => {
      opened.connected += 1;
    };
    this.close = () => {
      opened.closed += 1;
    };
  }),
);

vi.mock('@kromatv/client/events', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  KromaEvents,
}));
vi.mock('#web/shared/lib/connection/api', () => ({ apiBase: () => 'https://kroma.test' }));

const { roomEvents } = await import('#web/features/playback/room-events');

function listening() {
  streams.length = 0;
  const client = { sessionToken: 'tok-1', refreshSession: vi.fn(async () => 'tok-2') };
  const listener = { onOpen: vi.fn(), onEvent: vi.fn() };
  const stop = roomEvents(client)(listener);
  const [stream] = streams;
  if (!stream) {
    throw new Error('the room opened no socket');
  }
  return { client, listener, stop, stream };
}

describe('roomEvents', () => {
  it('opens the event socket of the server it talks to', () => {
    const { stream } = listening();

    expect(stream.base).toBe('https://kroma.test');
    expect(stream.connected).toBe(1);
    expect(streams).toHaveLength(1);
  });

  it('signs the socket in with the session of the client', () => {
    const { stream } = listening();

    expect(stream.handlers.token()).toBe('tok-1');
  });

  it('renews the session through the client', async () => {
    const { client, stream } = listening();

    await stream.handlers.refresh();

    expect(client.refreshSession).toHaveBeenCalledOnce();
  });

  it('hands every open and every frame to the listener', () => {
    const { listener, stream } = listening();

    stream.handlers.onOpen();
    stream.handlers.onEvent({ type: 'together.room' });

    expect(listener.onOpen).toHaveBeenCalledOnce();
    expect(listener.onEvent).toHaveBeenCalledWith({ type: 'together.room' });
  });

  it('closes the socket when the listener stops', () => {
    const { stop, stream } = listening();

    stop();

    expect(stream.closed).toBe(1);
  });

  it('keeps the socket open until then', () => {
    const { stream } = listening();

    expect(stream.closed).toBe(0);
  });
});
