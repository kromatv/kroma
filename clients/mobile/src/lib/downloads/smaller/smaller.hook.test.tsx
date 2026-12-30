import { ItemId, type MediaItem, type PreparedDownload } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import { Alert, AppState } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '../media-item.fixture';
import type { DownloadEntry } from '../store';

const translate = vi.hoisted(() => (key: string) => key);
vi.mock('#mobile/lib/i18n', () => ({ useT: () => translate }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ user: null }) }));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: 'file:///docs/' }));
vi.mock('@kesha-antonov/react-native-background-downloader', () => ({}));
vi.mock('#mobile/player/caps', () => ({
  canRawDownload: () => true,
  downloadCopyCodecs: () => ['aac'],
  mobileVideoCodecs: () => ['h264'],
  playsMixedVideo: () => false,
}));

const { useHeldTitles } = await import('./held.hook');
const { useSmallerDownloads } = await import('./smaller.hook');

const ANN = { serverUrl: 'https://attic', userId: 'ann', kids: false };
const BOB = { ...ANN, userId: 'bob' };
const MINUTE = 60_000;

const film = movie([]);

const waitingAt = (progress: number | null): PreparedDownload => ({ status: 'waiting', progress });

function serverSaying(first: PreparedDownload | Error) {
  const said = { now: first };
  const prepare = vi.fn(async () => {
    if (said.now instanceof Error) {
      throw said.now;
    }
    return said.now;
  });
  const giveUpSmall = vi.fn(async () => undefined);
  const client = fakeClient({ media: { download: { prepare, giveUpSmall } } });
  return { said, prepare, giveUpSmall, client };
}

const entryOf = (item: MediaItem): DownloadEntry => ({
  itemId: item.id,
  item,
  fileUri: 'file:///docs/i1.mp4',
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: 1,
  downloadedAt: '2026-01-01T00:00:00Z',
});

type Server = ReturnType<typeof serverSaying>;

function phone(server: Server, account: typeof ANN | null = ANN) {
  const enqueue = vi.fn();
  const initialProps: { entries: DownloadEntry[] } = { entries: [] };
  const view = renderHook(
    ({ entries }: typeof initialProps) =>
      useSmallerDownloads({
        client: server.client,
        titles: useHeldTitles(account),
        entries,
        enqueue,
      }),
    { initialProps },
  );
  return { ...view, enqueue };
}

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

describe('a title asked for in its smaller size', () => {
  it('is kept for nobody on a signed-out phone', async () => {
    const { result } = phone(serverSaying(waitingAt(null)), null);

    act(() => result.current.ask(film));
    await pass(0);

    expect(result.current.waiting).toEqual([]);
  });

  it('waits, with how far the server is', async () => {
    const server = serverSaying(waitingAt(null));
    const { result } = phone(server);

    act(() => result.current.ask(film));
    const asked = result.current.waiting;
    server.said.now = waitingAt(0.4);
    await pass(MINUTE);

    expect(asked).toEqual([{ item: film, progress: null }]);
    expect(result.current.waiting).toEqual([{ item: film, progress: 0.4 }]);
    expect(server.prepare).toHaveBeenLastCalledWith(
      film.id,
      expect.objectContaining({ size: 'small' }),
    );
  });

  it('is asked about again as soon as the app is back on screen', async () => {
    const back = vi.spyOn(AppState, 'addEventListener');
    const server = serverSaying(waitingAt(null));
    const { result } = phone(server);
    act(() => result.current.ask(film));
    await pass(0);

    back.mock.calls.at(-1)?.[1]('background');
    const hidden = server.prepare.mock.calls.length;
    back.mock.calls.at(-1)?.[1]('active');
    await pass(0);

    expect([hidden, server.prepare.mock.calls.length]).toEqual([1, 2]);
  });

  it('keeps waiting through a server out of reach', async () => {
    const server = serverSaying(new Error('Network request failed'));
    const { result } = phone(server);

    act(() => result.current.ask(film));
    await pass(MINUTE);

    expect(result.current.waiting).toEqual([{ item: film, progress: null }]);
    expect(server.prepare).toHaveBeenCalledTimes(2);
  });

  it('goes to the transfer queue once its picture is made, and is asked about no more', async () => {
    const server = serverSaying({ status: 'preparing', progress: null });
    const { result, enqueue } = phone(server);

    act(() => result.current.ask(film));
    await pass(0);
    await pass(3 * MINUTE);

    expect(enqueue).toHaveBeenCalledExactlyOnceWith(film);
    expect(server.prepare).toHaveBeenCalledTimes(1);
    expect(result.current.waiting).toEqual([]);
  });

  it('is still waited for by the next launch, and by its own account alone', async () => {
    const server = serverSaying(waitingAt(null));
    const first = phone(server);
    act(() => first.result.current.ask(film));
    await pass(0);
    first.unmount();

    const again = phone(server);
    const other = phone(server, BOB);
    await pass(0);

    expect(again.result.current.waiting).toEqual([{ item: film, progress: null }]);
    expect(other.result.current.waiting).toEqual([]);
  });

  it('is forgotten once downloaded', async () => {
    const server = serverSaying({ status: 'ready', bytes: 1 });
    const { result, rerender } = phone(server);
    act(() => result.current.ask(film));
    await pass(0);
    const held = localStorage.length;

    rerender({ entries: [entryOf(film)] });

    expect([held, localStorage.length]).toEqual([1, 0]);
  });
});

describe('a title given up', () => {
  it('is neither waited for on the phone nor made by the server', async () => {
    const server = serverSaying(waitingAt(null));
    const { result } = phone(server);
    act(() => result.current.ask(film));
    await pass(0);

    act(() => result.current.giveUp(film.id));
    await pass(MINUTE);

    expect(result.current.waiting).toEqual([]);
    expect(server.giveUpSmall).toHaveBeenCalledExactlyOnceWith(film.id);
    expect(server.prepare).toHaveBeenCalledTimes(1);
  });

  it('says nothing to the server when nobody waited for it', () => {
    const server = serverSaying(waitingAt(null));
    const { result } = phone(server);

    act(() => result.current.giveUp(ItemId.parse('other')));

    expect(server.giveUpSmall).not.toHaveBeenCalled();
  });
});

describe('a title the server cannot make smaller', () => {
  it('waits no more, and is offered in full', async () => {
    const server = serverSaying({ status: 'refused' });
    const { result, enqueue } = phone(server);

    act(() => result.current.ask(film));
    await pass(0);
    const [title, message, buttons] = vi.mocked(Alert.alert).mock.calls.at(-1) ?? [];
    const before = enqueue.mock.calls.length;
    buttons?.[0]?.onPress?.();

    expect([title, message]).toEqual(['Heat', 'offline.smallerRefused']);
    expect(result.current.waiting).toEqual([]);
    expect([before, enqueue.mock.calls]).toEqual([0, [[film]]]);
  });
});
