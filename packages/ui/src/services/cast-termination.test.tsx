import { fakeClient } from '@kromatv/client/test';
import { ItemId } from '@kromatv/client/media';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCastTermination } from './cast-termination.hook';

interface Stream {
  onEvent: (event: { type: string; sessionId: string; message: string }) => void;
  open: boolean;
}

const streams = vi.hoisted((): Stream[] => []);

vi.mock('@kromatv/client/events', () => ({
  KromaEvents: class {
    private readonly stream: Stream;
    constructor(_url: string, { onEvent }: Pick<Stream, 'onEvent'>) {
      this.stream = { onEvent, open: false };
      streams.push(this.stream);
    }
    connect() {
      this.stream.open = true;
    }
    close() {
      this.stream.open = false;
    }
  },
}));

const FILM = ItemId.parse('it1');

function casting(title: ItemId | null, userId: string | null = 'ana') {
  const client = fakeClient();
  const send = vi.fn(async () => null);
  const onStopped = vi.fn();
  const { rerender } = renderHook(
    (on: { title: ItemId | null }) =>
      useCastTermination({ client, userId, google: { title: on.title, send }, onStopped }),
    { initialProps: { title } },
  );
  return { send, onStopped, show: (next: ItemId | null) => rerender({ title: next }) };
}

const stop = (sessionId: string, message: string) =>
  streams.at(-1)?.onEvent({ type: 'playback.terminate', sessionId, message });

beforeEach(() => {
  streams.length = 0;
});

describe('an administrator stopping a title on a Google Cast TV', () => {
  it('takes it off the TV and says so with their words', () => {
    const { send, onStopped } = casting(FILM);

    stop('google-cast-ana-it1', ' Bedtime ');

    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'stop' });
    expect(onStopped).toHaveBeenCalledExactlyOnceWith('Bedtime');
  });

  it('leaves the TV alone when they stop another viewing', () => {
    const { send, onStopped } = casting(FILM);

    stop('google-cast-ana-it2', '');

    expect(send).not.toHaveBeenCalled();
    expect(onStopped).not.toHaveBeenCalled();
  });

  it('is listened for only while a title of this account is on a TV', () => {
    const { show } = casting(null);
    expect(streams).toHaveLength(0);

    show(FILM);
    expect(streams.map(({ open }) => open)).toEqual([true]);
    show(null);

    expect(streams.map(({ open }) => open)).toEqual([false]);
  });

  it('is not listened for by an app that names no account', () => {
    casting(FILM, null);

    expect(streams).toHaveLength(0);
  });
});
