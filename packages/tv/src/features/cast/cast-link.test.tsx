// @vitest-environment jsdom

import {
  type CastAnnounceReply,
  CastController,
  CastReceiver,
  type CastWakeHint,
} from '@kromatv/client/cast';
import type { ServerEvent } from '@kromatv/client/events';
import { fakeClient } from '@kromatv/client/test';
import { onScreen } from '@kromatv/ui/testing';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSocket } from '#tv/features/cast/cast-socket.fixture';
import { useCastLink } from '#tv/features/cast/use-cast-link.hook';
import { CastBridgeProvider, createCastBridge } from '#tv/shared/cast/cast-bridge';
import {
  CastControllerStoreProvider,
  createCastControllerStore,
} from '#tv/shared/cast/controllers';
import { stillPlayer } from '#tv/shared/cast/still-player.fixture';
import { createDeviceIdentity } from '#tv/shared/device/device-identity';
import { mediaItem } from '#tv/shared/media.fixtures';

const applied = vi.hoisted(() => vi.fn(async (_command: unknown) => undefined));
const toasted = vi.hoisted(() => vi.fn());

vi.mock('@kromatv/client/events', async (importOriginal) => {
  const { FakeSocket: KromaEvents } = await import('#tv/features/cast/cast-socket.fixture');
  return { ...(await importOriginal<typeof import('@kromatv/client/events')>()), KromaEvents };
});
vi.mock('#tv/features/cast/apply-command', () => ({ applyCastCommand: applied }));
vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  toast: toasted,
}));
vi.mock('#tv/shared/providers/auth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('#tv/shared/navigation/router', () => ({ useNav: () => ({}) }));

const BEAT_MS = 10_000;
const PAUSE = { type: 'pause' } as const;
const RESUME = { type: 'resume' } as const;
const NOTHING: CastAnnounceReply = { commands: [], ttlSecs: 45 };
const PRESENCE = { name: 'Salon', platform: 'tizen' };
const IDLE = { type: 'cast.state', playback: null };

const announce = vi.fn(async (_body: unknown): Promise<CastAnnounceReply> => NOTHING);
const unregister = vi.fn(async () => undefined);
const deviceId = createDeviceIdentity();
const receiverId = deviceId();

interface Receiver {
  hasAuth?: boolean;
  hint?: CastWakeHint;
}

async function receive({ hasAuth = false, hint }: Receiver = {}) {
  const bridge = createCastBridge();
  const remotes = createCastControllerStore();
  const client = Object.assign(
    fakeClient({ cast: { announce, unregister }, media: { artwork: { resolve: () => null } } }),
    {
      hasAuth,
      sessionToken: 'bearer',
    },
  );
  const wake = hint && (async () => hint);
  const wrapper = ({ children }: { children: ReactNode }) =>
    onScreen(
      <CastBridgeProvider value={bridge}>
        <CastControllerStoreProvider value={remotes}>{children}</CastControllerStoreProvider>
      </CastBridgeProvider>,
    );
  const { unmount } = renderHook(
    () => useCastLink({ client, deviceId, ...PRESENCE, wake, listening: true }),
    { wrapper },
  );
  await act(async () => {});
  return { bridge, remotes, unmount, socket: dialled() };
}

function dialled(): FakeSocket {
  const socket = FakeSocket.dialled.at(-1);
  if (!socket) {
    throw new Error('expected the receiver to have opened a socket');
  }
  return socket;
}

const opens = () => act(async () => dialled().opens());

const drops = () => act(async () => dialled().drops());

const hears = (event: ServerEvent) => act(async () => dialled().hears(event));

const waits = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const remote = (id: string, username: string) =>
  CastController.parse({ id, name: 'iPhone', username });

const listed = (controllers: CastController[] = [], id: string = receiverId) =>
  hears({
    type: 'cast.receiver',
    receiver: CastReceiver.parse({
      ...PRESENCE,
      id,
      username: 'ana',
      network: 'LAN',
      controllers,
    }),
  });

const unlisted = (id: string = receiverId) => hears({ type: 'cast.receiver.gone', receiverId: id });

const ordered = (seq: number, id: string = receiverId) =>
  hears({ type: 'cast.command', receiverId: id, seq, command: PAUSE });

const hello = (wake?: CastWakeHint) => ({ type: 'cast.hello', receiverId, ...PRESENCE, wake });

const film = (playing: { playing: boolean }) => ({
  item: mediaItem({ id: 'm1' }),
  controller: stillPlayer(playing),
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  FakeSocket.dialled.length = 0;
});

describe('what a receiver says on its socket', () => {
  it('introduces itself and says what it plays each time the socket opens', async () => {
    const { socket } = await receive();

    await opens();
    await opens();

    expect(socket.log).toEqual(['connect', hello(), IDLE, hello(), IDLE]);
  });

  it('dials with the bearer of the server it belongs to', async () => {
    const { socket } = await receive();

    expect(socket.options.token?.()).toBe('bearer');
  });

  it('introduces itself again once the set has said how to wake it', async () => {
    const hint = { mac: 'aa:bb' };

    const { socket } = await receive({ hint });
    await waits(BEAT_MS);

    expect(socket.log).toEqual(['connect', hello(hint)]);
    expect(announce).toHaveBeenLastCalledWith(expect.objectContaining({ wake: hint }));
  });

  it('says what it plays when that changes, and every second while it plays', async () => {
    const { bridge, socket } = await receive();

    bridge.setCastTarget(film({ playing: true }));
    await waits(0);
    const onChange = socket.log.length;
    await waits(2000);

    const playback = expect.objectContaining({ itemId: 'm1', state: 'playing' });
    const said = { type: 'cast.state', playback };
    expect(onChange).toBe(2);
    expect(socket.log).toEqual(['connect', said, said, said]);
  });

  it('is quiet while the film is paused', async () => {
    const { bridge, socket } = await receive();
    bridge.setCastTarget(film({ playing: false }));
    await waits(0);
    const onPause = socket.log.length;

    await waits(5000);

    expect(socket.log).toHaveLength(onPause);
  });
});

describe('the orders a receiver takes', () => {
  it('acknowledges an order once it is carried out', async () => {
    const { socket } = await receive();

    await ordered(3);

    expect(applied).toHaveBeenCalledExactlyOnceWith(PAUSE, expect.anything());
    expect(socket.log).toEqual(['connect', { type: 'cast.ack', seq: 3 }]);
  });

  it('acknowledges an order it hears twice only once', async () => {
    const { socket } = await receive();

    await ordered(3);
    await ordered(3);

    expect(applied).toHaveBeenCalledOnce();
    expect(socket.log).toHaveLength(2);
  });

  it('leaves an order for another television alone', async () => {
    await receive();

    await ordered(1, 'tv-kitchen');

    expect(applied).not.toHaveBeenCalled();
  });

  it('takes the orders that waited for it at the server, in turn', async () => {
    const commands = [
      { seq: 1, command: PAUSE },
      { seq: 2, command: RESUME },
    ];
    announce.mockResolvedValueOnce({ commands, ttlSecs: 45 });

    await receive();
    await waits(BEAT_MS);

    expect(applied.mock.calls.map(([command]) => command)).toEqual([PAUSE, RESUME]);
    expect(announce).toHaveBeenLastCalledWith(expect.objectContaining({ lastAppliedSeq: 2 }));
  });
});

describe('the remotes that drive a receiver', () => {
  it('says who joined, once', async () => {
    await receive();

    await listed([remote('c1', 'ana')]);
    await listed([remote('c1', 'ana'), remote('c2', 'leo')]);

    expect(toasted.mock.calls.map(([said]) => said)).toEqual([
      expect.objectContaining({ message: 'ana took the remote', detail: 'iPhone' }),
      expect.objectContaining({ message: 'leo took the remote', tone: 'success' }),
    ]);
  });

  it('forgets them when the television is taken off the list', async () => {
    const { remotes } = await receive();
    await listed([remote('c1', 'ana')]);

    await unlisted();

    expect(remotes.read()).toEqual([]);
  });

  it('can be hung up on while the socket is open, and not after', async () => {
    const { id } = remote('c1', 'ana');
    const { remotes, socket } = await receive();
    await opens();
    await listed([remote('c1', 'ana')]);

    remotes.kickCastController(id);
    await drops();
    remotes.kickCastController(id);

    expect(socket.log.slice(3)).toEqual([{ type: 'cast.kick', controllerId: 'c1' }]);
    expect(remotes.read()).toEqual([]);
  });
});

describe('the announces a receiver falls back to', () => {
  it('says who it is and what it last carried out', async () => {
    await receive();

    expect(announce).toHaveBeenCalledExactlyOnceWith({
      receiverId,
      ...PRESENCE,
      lastAppliedSeq: 0,
      playback: undefined,
      wake: undefined,
    });
  });

  it('go on while an older server ignores the socket', async () => {
    await receive();
    await opens();

    await waits(BEAT_MS);

    expect(announce).toHaveBeenCalledTimes(2);
  });

  it('stop once the server shows this television on its list', async () => {
    await receive();
    await opens();

    await listed();
    await unlisted('tv-kitchen');
    await waits(BEAT_MS * 2);

    expect(announce).toHaveBeenCalledOnce();
  });

  it('go on while only another television is shown on the list', async () => {
    await receive();
    await opens();

    await listed([], 'tv-kitchen');
    await waits(BEAT_MS);

    expect(announce).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['this television is taken off the list', () => unlisted()],
    ['the socket drops and comes back', () => drops().then(opens)],
  ])('start again when %s', async (_, happens) => {
    await receive();
    await opens();
    await listed();

    await happens();
    await waits(BEAT_MS);

    expect(announce).toHaveBeenCalledTimes(2);
  });
});

describe('a receiver that goes away', () => {
  it('closes its socket, and takes its row off the server while it is signed in', async () => {
    const { bridge, socket, unmount } = await receive({ hasAuth: true });

    unmount();
    bridge.setCastTarget(film({ playing: true }));
    await waits(BEAT_MS);

    expect(socket.log).toEqual(['connect', 'close']);
    expect(unregister).toHaveBeenCalledExactlyOnceWith(receiverId);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('asks the server nothing without a bearer', async () => {
    const { unmount } = await receive();

    unmount();

    expect(unregister).not.toHaveBeenCalled();
  });

  it('leaves no remote on screen', async () => {
    const { remotes, unmount } = await receive();
    await listed([remote('c1', 'ana')]);

    unmount();

    expect(remotes.read()).toEqual([]);
  });
});
