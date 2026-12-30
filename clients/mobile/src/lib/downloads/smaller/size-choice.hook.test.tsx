import type { FlagValues } from '@kromatv/client/flags';
import { MediaItem, type SmallDownload } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { FlagsProvider } from '@kromatv/core/react';
import { act, renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { Alert } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '../media-item.fixture';

const translate = vi.hoisted(
  () => (key: string, vars?: { time?: string }) => (vars?.time ? `${key} ${vars.time}` : key),
);
vi.mock('#mobile/lib/i18n', () => ({ useT: () => translate }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ user: null }) }));
const line = vi.hoisted(() => ({ speed: vi.fn<() => Promise<number | null>>() }));
vi.mock('../pace/line', () => ({ lineSpeed: line.speed }));
vi.mock('#mobile/player/caps', () => ({
  mobileVideoCodecs: () => ['hevc'],
  streamingVideoCodecs: () => ['av1'],
}));

const { useSizeChoice } = await import('./size-choice.hook');
const { ASKS_SIZE } = await import('./size-asked');

const file = { ...movie([]), id: 'f1', size: 3_000_000_000, relPath: null, probed: true };
const film = MediaItem.parse({ ...movie([]), files: [file] });

function chooser(answer: SmallDownload, flags: FlagValues = {}) {
  const small = vi.fn(async () => answer);
  const client = fakeClient({ media: { download: { small } } });
  const now = vi.fn<(item: MediaItem) => void>();
  const later = vi.fn<(item: MediaItem) => void>();
  const { result } = renderHook(() => useSizeChoice({ client, now, later }), {
    wrapper: ({ children }: PropsWithChildren) => (
      <FlagsProvider value={flags}>{children}</FlagsProvider>
    ),
  });
  const press = (times = 1) =>
    act(async () => {
      for (let pressed = 0; pressed < times; pressed += 1) {
        result.current(film);
      }
    });
  return { press, small, now, later };
}

const shown = () => vi.mocked(Alert.alert).mock.calls.at(-1);

beforeEach(() => {
  vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  vi.mocked(Alert.alert).mockClear();
  line.speed.mockResolvedValue(null);
  localStorage.setItem(ASKS_SIZE, '1');
});

describe('useSizeChoice', () => {
  it('downloads at once, without a question, for a viewer who did not ask to choose', async () => {
    localStorage.removeItem(ASKS_SIZE);
    const { press, now, small } = chooser({ offered: true, now: true }, { lightDownloads: true });

    await press();

    expect(now).toHaveBeenCalledExactlyOnceWith(film);
    expect(small).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('downloads at once when there is nothing to choose', async () => {
    const { press, now } = chooser({ offered: false });

    await press();

    expect(now).toHaveBeenCalledExactlyOnceWith(film);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('asks which size to take, with what each weighs and how long the smaller one needs', async () => {
    const { press, now, later } = chooser({ offered: true, bytes: 700_000_000, minutes: 200 });

    await press();
    const [title, message, buttons = []] = shown() ?? [];
    const labels = buttons.map((button) => button.text);
    buttons[1]?.onPress?.();

    expect(title).toBe('Heat');
    expect(message).toMatch(/^offline\.smallerOffer offline\.smallerTakes .+/);
    expect(labels[0]).toMatch(/^offline\.downloadNow · \d/);
    expect(labels[1]).toMatch(/^offline\.smallerLater · ~.+/);
    expect(labels[2]).toBe('common.cancel');
    expect(later).toHaveBeenCalledExactlyOnceWith(film);
    expect(now).not.toHaveBeenCalled();
  });

  it('offers the smaller version right away where the server makes it at once', async () => {
    const answer = { offered: true, bytes: 1_300_000_000, now: true };
    const { press, small, later } = chooser(answer, { lightDownloads: true });

    await press();
    const [, message, buttons = []] = shown() ?? [];
    buttons[1]?.onPress?.();

    expect(small).toHaveBeenCalledWith(film.id, { audio: undefined, video: ['hevc'] });
    expect(message).toBe('offline.lightOffer');
    expect(buttons[0]?.text).toMatch(/^offline\.original · \d/);
    expect(buttons[1]?.text).toMatch(/^offline\.smaller · ~.+/);
    expect(later).toHaveBeenCalledExactlyOnceWith(film);
  });

  it('says how long the original takes at the speed of the last download', async () => {
    line.speed.mockResolvedValue(10_000_000);
    const { press } = chooser(
      { offered: true, bytes: 700_000_000, now: true },
      { lightDownloads: true },
    );

    await press();
    const [, message] = shown() ?? [];

    expect(message).toMatch(/^offline\.lightOffer offline\.originalTakes .+/);
  });

  it('downloads the title as it is when asked to, on a server that never measured itself', async () => {
    const { press, now, later } = chooser({ offered: true, bytes: 700_000_000 });

    await press();
    const [, message, buttons] = shown() ?? [];
    buttons?.[0]?.onPress?.();

    expect(message).toBe('offline.smallerOffer');
    expect(now).toHaveBeenCalledExactlyOnceWith(film);
    expect(later).not.toHaveBeenCalled();
  });

  it('asks once for two quick presses, and again for a later one', async () => {
    const { press, small } = chooser({ offered: true });

    await press(2);
    const quick = small.mock.calls.length;
    await press();

    expect([quick, small.mock.calls.length]).toEqual([1, 2]);
  });

  it('does nothing before there is a server to ask', () => {
    const now = vi.fn();
    const { result } = renderHook(() => useSizeChoice({ client: null, now, later: vi.fn() }));

    result.current(film);

    expect(now).not.toHaveBeenCalled();
  });
});
