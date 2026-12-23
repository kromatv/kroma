import { fakeClient } from '@kromatv/client/test';
import { describe, expect, it, vi } from 'vitest';
import { playbackSessionId } from './playback-session';
import { watchTermination } from './playback-termination';

interface StreamOptions {
  token: () => string | undefined;
  refresh: () => Promise<unknown>;
  onEvent: (event: { type: string; sessionId?: string; message?: string }) => void;
}

interface Stream {
  url: string;
  options: StreamOptions;
  connected: boolean;
}

const streams = vi.hoisted((): { opened: Stream[] } => ({ opened: [] }));

vi.mock('@kromatv/client/events', () => ({
  KromaEvents: class {
    private readonly stream: Stream;
    constructor(url: string, options: StreamOptions) {
      this.stream = { url, options, connected: false };
      streams.opened.push(this.stream);
    }
    connect() {
      this.stream.connected = true;
    }
    close() {
      this.stream.connected = false;
    }
  },
}));

const SERVER = { baseUrl: 'http://server/api' };

function watched(stream: Parameters<typeof watchTermination>[2] = SERVER) {
  const session = { id: playbackSessionId('web', 'mount'), terminate: vi.fn() };
  const refreshSession = vi.fn(() => Promise.resolve(undefined));
  const client = Object.assign(fakeClient(), { sessionToken: 'bearer', refreshSession });
  const stop = watchTermination(client, session, stream);
  const opened = streams.opened.at(-1);
  if (!opened) {
    throw new Error('no stream was opened');
  }
  return { session, refreshSession, opened, stop };
}

describe('watchTermination', () => {
  it('ends the session with the message of the administrator who stopped it', () => {
    const { session, opened } = watched();

    opened.options.onEvent({
      type: 'playback.terminate',
      sessionId: session.id,
      message: 'Bedtime',
    });

    expect(session.terminate).toHaveBeenCalledExactlyOnceWith('Bedtime');
  });

  it('leaves the session alone when another one is stopped, or anything else happens', () => {
    const { session, opened } = watched();

    opened.options.onEvent({ type: 'playback.terminate', sessionId: 'other', message: 'x' });
    opened.options.onEvent({ type: 'library.updated', sessionId: session.id, message: 'x' });

    expect(session.terminate).not.toHaveBeenCalled();
  });

  it('listens on the given address with the session of the client, until it is told to stop', () => {
    const { opened, refreshSession, stop } = watched();
    const listening = opened.connected;

    void opened.options.refresh();
    stop();

    expect(opened.url).toBe('http://server/api');
    expect(opened.options.token()).toBe('bearer');
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(listening).toBe(true);
    expect(opened.connected).toBe(false);
  });

  it('reads the bearer the caller gives, where it gives one', () => {
    const { opened } = watched({ ...SERVER, token: () => 'other-bearer' });

    expect(opened.options.token()).toBe('other-bearer');
  });
});
