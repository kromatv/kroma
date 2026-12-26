import { DeviceId, KromaApiError, type KromaClient } from '@kromatv/client';
import type { CastReceiver } from '@kromatv/client/cast';
import type { KromaEventsOptions } from '@kromatv/client/events';
import { ItemId } from '@kromatv/client/media';
import { RoomId } from '@kromatv/client/together';
import { fakeClient } from '@kromatv/client/test';
import type { WakeReach } from '@kromatv/core';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { type CastFailure, CastProvider, useCast } from './cast';

interface Socket extends Pick<KromaEventsOptions, 'token' | 'refresh' | 'onOpen'> {
  connect: Mock;
  close: Mock;
  send: Mock;
  onEvent?: (event: unknown) => void;
}

const events = vi.hoisted((): Socket => ({ connect: vi.fn(), close: vi.fn(), send: vi.fn() }));

vi.mock('@kromatv/client/events', async (real) => {
  const actual = await real<typeof import('@kromatv/client/events')>();
  return {
    ...actual,
    KromaEvents: class {
      constructor(_url: string, opts: object) {
        Object.assign(events, opts);
      }
      connect = events.connect;
      close = events.close;
      send = events.send;
    },
  };
});

type Wake = KromaClient['cast']['wake'];

const SALON_ID = DeviceId.parse('tv-salon-01');

const salon = (over: Partial<CastReceiver> = {}): CastReceiver =>
  ({
    id: SALON_ID,
    name: 'Apple TV',
    platform: 'Apple TV',
    username: 'Salon',
    network: 'LAN',
    ...over,
  }) as CastReceiver;

const playing = (positionMs: number) =>
  salon({
    nowPlaying: {
      item: { id: 'it1', title: 'The Matrix' },
      positionMs,
      durationMs: 8_160_000,
      state: 'playing',
      audioTracks: [],
      subtitles: [],
    },
  } as unknown as Partial<CastReceiver>);

function castClient(over: Partial<KromaClient['cast']> = {}) {
  return fakeClient({
    cast: { receivers: vi.fn(async () => [salon()]), command: vi.fn(async () => 1), ...over },
  });
}

function mount(client: KromaClient | null, enabled = true, reach?: WakeReach) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <CastProvider client={client} enabled={enabled} deviceName="iPhone" reach={reach}>
      {children}
    </CastProvider>
  );
  return renderHook(() => useCast(), { wrapper });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

describe('the roster', () => {
  it('lists the live receivers once signed in', async () => {
    const { result } = mount(castClient());
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    expect(result.current.available).toBe(true);
    expect(result.current.active).toBeNull();
  });

  it('stays empty and asks for nothing while signed out', async () => {
    const client = castClient();
    mount(client, false);
    await act(async () => undefined);
    expect(client.cast.receivers).not.toHaveBeenCalled();
  });

  it('patches a changed row in place instead of refetching', async () => {
    const client = castClient();
    const { result } = mount(client);
    await waitFor(() => expect(client.cast.receivers).toHaveBeenCalledTimes(1));

    act(() => events.onEvent?.({ type: 'cast.receiver', receiver: playing(1000) }));
    await waitFor(() => expect(result.current.receivers[0]?.nowPlaying?.state).toBe('playing'));
    expect(client.cast.receivers).toHaveBeenCalledTimes(1);

    act(() =>
      events.onEvent?.({
        type: 'cast.receiver',
        receiver: salon({ id: DeviceId.parse('tv-annexe-01'), name: 'AAA' }),
      }),
    );
    await waitFor(() => expect(result.current.receivers).toHaveLength(2));
    expect(result.current.receivers[0]?.name).toBe('AAA');
  });

  it('resyncs on reconnect, where a gap may have swallowed a change', async () => {
    const client = castClient();
    mount(client);
    await waitFor(() => expect(client.cast.receivers).toHaveBeenCalledTimes(1));
    act(() => events.onOpen?.());
    await waitFor(() => expect(client.cast.receivers).toHaveBeenCalledTimes(2));
  });

  it('drops the selection when the chosen TV goes away', async () => {
    const receivers = vi.fn(async () => [salon()]);
    const client = castClient({ receivers });
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));
    await waitFor(() => expect(result.current.active?.id).toBe(SALON_ID));

    receivers.mockResolvedValue([]);
    act(() => events.onEvent?.({ type: 'cast.receiver.gone', receiverId: SALON_ID }));

    await waitFor(() => expect(result.current.active).toBeNull());
    expect(result.current.receivers).toHaveLength(0);
  });

  it('does not take a TV up again when it comes back to a list with others on it', async () => {
    const annexe = salon({ id: DeviceId.parse('tv-annexe-01') });
    const { result } = mount(castClient({ receivers: vi.fn(async () => [salon(), annexe]) }));
    await waitFor(() => expect(result.current.receivers).toHaveLength(2));
    act(() => result.current.select(SALON_ID));

    act(() => events.onEvent?.({ type: 'cast.receiver.gone', receiverId: SALON_ID }));
    act(() => events.onEvent?.({ type: 'cast.receiver', receiver: salon() }));

    expect(result.current.receivers).toHaveLength(2);
    expect(result.current.active).toBeNull();
  });

  it('lists a TV that went away again when the server can bring it back', async () => {
    const receivers = vi.fn(async () => [salon()]);
    const client = castClient({ receivers });
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));

    receivers.mockResolvedValue([salon({ asleep: true })]);
    act(() => events.onEvent?.({ type: 'cast.receiver.gone', receiverId: SALON_ID }));

    await waitFor(() => expect(result.current.receivers[0]?.asleep).toBe(true));
  });
});

const asleepClient = (wake: Wake = vi.fn(async () => ({ steps: [] }))) =>
  castClient({ receivers: vi.fn(async () => [salon({ asleep: true })]), wake });

describe('a TV that is off', () => {
  it('is brought back with the title to start, instead of being sent an order', async () => {
    const client = asleepClient();
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));

    await act(async () => {
      await result.current.playOn(SALON_ID, ItemId.parse('it1'), { positionMs: 60_000 });
    });

    expect(client.cast.wake).toHaveBeenCalledWith(SALON_ID, {
      type: 'play',
      itemId: 'it1',
      positionMs: 60_000,
    });
    expect(client.cast.command).not.toHaveBeenCalled();
    expect(result.current.waking).toBe(SALON_ID);
    expect(result.current.active?.id).toBe(SALON_ID);
  });

  it('is brought back with nothing to play when it is only selected', async () => {
    const client = asleepClient();
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));

    act(() => result.current.select(SALON_ID));

    await waitFor(() => expect(result.current.waking).toBe(SALON_ID));
    expect(client.cast.wake).toHaveBeenCalledWith(SALON_ID, undefined);
  });

  it('is reached with what the shell can do on its network', async () => {
    const reach = { http: vi.fn(async () => null), open: () => Promise.reject(new Error('shut')) };
    const wake = vi.fn<Wake>(async () => ({
      steps: [{ type: 'samsung', address: '192.168.1.20', appId: 'KROMA' }],
    }));
    const { result } = mount(asleepClient(wake), true, reach);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));

    act(() => result.current.select(SALON_ID));

    await waitFor(() => expect(reach.http).toHaveBeenCalled());
  });

  it('takes the remote the moment it arrives, and is no longer waking', async () => {
    const client = asleepClient();
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));
    await waitFor(() => expect(result.current.waking).toBe(SALON_ID));

    act(() => events.onEvent?.({ type: 'cast.receiver', receiver: salon() }));

    await waitFor(() => expect(result.current.waking).toBeNull());
    expect(events.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'cast.control', receiverId: SALON_ID }),
    );
  });

  it('gives the selection up when it does not come back in time', async () => {
    const client = asleepClient();
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));
    await waitFor(() => expect(result.current.waking).toBe(SALON_ID));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000);
    });

    expect(result.current.waking).toBeNull();
    expect(result.current.active).toBeNull();
    expect(result.current.error).toBe('cast.failed');
  });

  it('reports a failure and keeps nothing selected when the server refuses', async () => {
    const wake = vi.fn(async () => {
      throw new KromaApiError(404, 'gone');
    });
    const client = asleepClient(wake);
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));

    let failure: CastFailure | null = null;
    await act(async () => {
      failure = await result.current.playOn(SALON_ID, ItemId.parse('it1'));
    });

    expect(failure).toBe('cast.gone');
    expect(result.current.waking).toBeNull();
    expect(result.current.active).toBeNull();
  });
});

describe('sending', () => {
  it('starts a title and takes over that TV', async () => {
    const client = castClient();
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));

    await act(async () => {
      await result.current.playOn(SALON_ID, ItemId.parse('it1'), { positionMs: 60_000 });
    });
    expect(client.cast.command).toHaveBeenCalledWith(SALON_ID, {
      type: 'play',
      itemId: 'it1',
      positionMs: 60_000,
    });
    expect(result.current.active?.id).toBe(SALON_ID);
    expect(result.current.position()).toBeGreaterThanOrEqual(60_000);
  });

  it('starts a title in the room people watch it in together', async () => {
    const client = castClient();
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));

    await act(async () => {
      await result.current.playOn(SALON_ID, ItemId.parse('it1'), {
        positionMs: 60_000,
        roomId: RoomId.parse('room-1'),
      });
    });

    expect(client.cast.command).toHaveBeenCalledWith(
      SALON_ID,
      expect.objectContaining({ type: 'play', itemId: 'it1', roomId: 'room-1' }),
    );
  });

  it('reports a TV that went away, and stops driving it', async () => {
    const client = castClient({
      command: vi.fn(async () => {
        throw new KromaApiError(404, 'gone');
      }),
    });
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));

    let failure: CastFailure | null | undefined;
    await act(async () => {
      failure = await result.current.send({ type: 'pause' });
    });
    expect(failure).toBe('cast.gone');
    expect(result.current.error).toBe('cast.gone');
    expect(result.current.active).toBeNull();
  });

  it('keeps driving the TV when the title is the thing that went missing', async () => {
    const client = castClient({
      command: vi.fn(async () => {
        throw new KromaApiError(404, 'no such item', { code: 'error.itemNotFound' });
      }),
    });
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));

    let failure: CastFailure | null | undefined;
    await act(async () => {
      failure = await result.current.playOn(SALON_ID, ItemId.parse('gone'));
    });

    expect(failure).toBe('cast.titleGone');
    expect(result.current.active?.id).toBe(SALON_ID);
  });

  it('distinguishes a failed send from a missing TV', async () => {
    const client = castClient({
      command: vi.fn(async () => {
        throw new KromaApiError(500, 'boom');
      }),
    });
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));
    await act(async () => {
      await result.current.send({ type: 'pause' });
    });
    expect(result.current.error).toBe('cast.failed');
    expect(result.current.active?.id).toBe(SALON_ID);
  });

  it('sends nothing when no TV is selected', async () => {
    const client = castClient();
    const { result } = mount(client);
    let failure: CastFailure | null | undefined;
    await act(async () => {
      failure = await result.current.send({ type: 'pause' });
    });
    expect(failure).toBe('cast.failed');
    expect(client.cast.command).not.toHaveBeenCalled();
  });
});

describe('the position', () => {
  it('runs between heartbeats and resets on the next one', async () => {
    const client = castClient({ receivers: vi.fn(async () => [playing(30_000)]) });
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));

    const start = result.current.position();
    expect(start).toBeGreaterThanOrEqual(30_000);
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current.position()).toBeGreaterThanOrEqual(start + 2500);

    act(() =>
      events.onEvent?.({
        type: 'cast.position',
        receiverId: SALON_ID,
        positionMs: 90_000,
        durationMs: 8_160_000,
        state: 'playing',
      }),
    );
    expect(result.current.position()).toBeGreaterThanOrEqual(90_000);
    expect(result.current.position()).toBeLessThan(95_000);
  });

  it('is where a seek was sent at once, and a report that left before it does not pull it back', async () => {
    const client = castClient({ receivers: vi.fn(async () => [playing(30_000)]) });
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));

    await act(async () => {
      await result.current.send({ type: 'seek', positionMs: 300_000 });
    });
    act(() =>
      events.onEvent?.({
        type: 'cast.position',
        receiverId: SALON_ID,
        positionMs: 31_000,
        durationMs: 8_160_000,
        state: 'playing',
      }),
    );

    expect(result.current.position()).toBeGreaterThanOrEqual(300_000);
    expect(result.current.position()).toBeLessThan(301_000);
  });

  it('holds still while the TV is paused', async () => {
    const paused = salon({
      nowPlaying: {
        item: { id: 'it1', title: 'The Matrix' },
        positionMs: 42_000,
        durationMs: 8_160_000,
        state: 'paused',
        audioTracks: [],
        subtitles: [],
      },
    } as unknown as Partial<CastReceiver>);
    const client = castClient({ receivers: vi.fn(async () => [paused]) });
    const { result } = mount(client);
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.position()).toBe(42_000);
  });
});

describe('being one of the TV s remotes', () => {
  it('signs the socket it announces itself on with the session it has now', async () => {
    const session = { sessionToken: 'now', refreshSession: async () => 'renewed' };

    mount(Object.assign(castClient(), session));

    expect(events.token?.()).toBe('now');
    await expect(events.refresh?.()).resolves.toBe('renewed');
  });

  it('announces itself again on every connection, which the server forgot with the last', async () => {
    const { result } = mount(castClient());
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));
    events.send.mockClear();

    act(() => events.onOpen?.());

    expect(events.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'cast.control', receiverId: SALON_ID }),
    );
  });

  it('announces itself when it takes a TV, and lets go when it stops', async () => {
    const { result } = mount(castClient());
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));

    act(() => result.current.select(SALON_ID));
    expect(events.send).toHaveBeenCalledWith({
      type: 'cast.control',
      receiverId: SALON_ID,
      name: 'iPhone',
    });

    act(() => result.current.select(null));
    expect(events.send).toHaveBeenCalledWith({ type: 'cast.release' });
  });

  it('stands down when the television disconnects it', async () => {
    const { result } = mount(castClient());
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));
    await waitFor(() => expect(result.current.active?.id).toBe(SALON_ID));

    act(() => events.onEvent?.({ type: 'cast.kicked', receiverId: SALON_ID }));
    await waitFor(() => expect(result.current.active).toBeNull());
    expect(result.current.error).toBe('cast.kicked');
  });

  it('ignores a disconnect meant for another set', async () => {
    const { result } = mount(castClient());
    await waitFor(() => expect(result.current.receivers).toHaveLength(1));
    act(() => result.current.select(SALON_ID));
    act(() => events.onEvent?.({ type: 'cast.kicked', receiverId: 'tv-chambre-02' }));
    expect(result.current.active?.id).toBe(SALON_ID);
  });
});

describe('with nothing to cast with', () => {
  it.each([
    ['outside a provider', () => renderHook(() => useCast())],
    ['before a shell has its client', () => mount(null)],
  ])('lists no TV and refuses every order %s', async (_where, mounted) => {
    const { result } = mounted();
    act(() => result.current.select(SALON_ID));

    const refused = await act(() =>
      Promise.all([
        result.current.playOn(SALON_ID, ItemId.parse('it1')),
        result.current.send({ type: 'pause' }),
      ]),
    );

    expect(refused).toEqual(['cast.failed', 'cast.failed']);
    expect(result.current).toMatchObject({ available: false, receivers: [], active: null });
  });
});
