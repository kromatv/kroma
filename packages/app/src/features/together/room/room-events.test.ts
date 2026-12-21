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

const { roomEvents } = await import('#app/features/together/room/room-events');

function newListener() {
  return { onOpen: vi.fn(), onEvent: vi.fn() };
}

function only(): Opened {
  const [stream] = streams;
  if (!stream) {
    throw new Error('the room opened no socket');
  }
  return stream;
}

function listening() {
  streams.length = 0;
  const client = {
    baseUrl: 'https://kroma.test',
    sessionToken: 'tok-1',
    refreshSession: vi.fn(() => Promise.resolve('tok-2')),
  };
  const heard = newListener();
  const listen = roomEvents(client);
  const stop = listen(heard);
  return { client, listener: heard, listen, stop, stream: only() };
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

  it('shares the one socket with a second listener', () => {
    const { listen, stream } = listening();
    const second = newListener();

    listen(second);
    stream.handlers.onOpen();
    stream.handlers.onEvent({ type: 'together.signal' });

    expect(streams).toHaveLength(1);
    expect(second.onOpen).toHaveBeenCalledOnce();
    expect(second.onEvent).toHaveBeenCalledWith({ type: 'together.signal' });
  });

  it('keeps the socket open while another listener still hears it', () => {
    const { listen, stop, stream } = listening();
    const stopSecond = listen(newListener());

    stop();
    stop();

    expect(stream.closed).toBe(0);
    stopSecond();
    expect(stream.closed).toBe(1);
  });

  it('opens a new socket for a listener after the last one stopped', () => {
    const { listen, stop } = listening();

    stop();
    listen(newListener());

    expect(streams).toHaveLength(2);
    expect(streams[1]?.connected).toBe(1);
  });
});
