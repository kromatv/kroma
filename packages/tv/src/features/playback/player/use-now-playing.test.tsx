import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { metadata } from '#tv/shared/media.fixtures';
import { movie } from '#tv/shared/playback/engine.fixture';
import { type NowPlayingInput, useNowPlaying } from './use-now-playing.hook';

const FILM = movie('film');
const POSTER = new Blob(['poster']);
const JPEG = new Blob([new Uint8Array([1, 2, 3])]);

const drawImage = vi.fn();
const posterBlob = vi.fn(async (_item: { id: string }) => POSTER);
const fullItem = vi.fn(async (id: string) => movie(id));
const CLIENT = fakeClient({ media: { item: fullItem, artwork: { posterBlob } } });

const settled = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });

const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

function fakeShell({ listens }: { listens: boolean }) {
  const heard = new Map<string, (event: { payload: unknown }) => void>();
  const invoke = vi.fn((_cmd: string, _args?: Record<string, unknown>) => Promise.resolve());
  const stop = vi.fn((event: string) => heard.delete(event));
  const listen = vi.fn((event: string, on: (event: { payload: unknown }) => void) => {
    heard.set(event, on);
    return listens
      ? Promise.resolve(() => stop(event))
      : Promise.reject(new Error('the shell takes no listener'));
  });
  const say = (event: string, payload: unknown) => act(() => heard.get(event)?.({ payload }));
  return { bridge: { core: { invoke }, event: { listen } }, invoke, stop, say };
}

function watch(over: Partial<NowPlayingInput> = {}, how = { listens: true }) {
  const shell = fakeShell(how);
  vi.stubGlobal('__TAURI__', shell.bridge);
  const input: NowPlayingInput = {
    client: CLIENT,
    item: FILM,
    title: 'Clock',
    subtitle: 'A film',
    durationSec: 360,
    positionSec: 12,
    playing: true,
    seekTo: vi.fn(),
    seek: vi.fn(),
    seekNonce: 0,
    ...over,
  };
  const view = renderHook((props: NowPlayingInput) => useNowPlaying(props), {
    initialProps: input,
  });
  const sent = () => shell.invoke.mock.calls.map(([, info]) => info);
  return { ...view, ...shell, input, sent };
}

function keysPressed() {
  const keys: string[] = [];
  const note = (event: KeyboardEvent) => {
    keys.push(event.repeat ? `${event.key} held` : event.key);
  };
  document.addEventListener('keydown', note);
  return { keys, stop: () => document.removeEventListener('keydown', note) };
}

class LoadedImage extends EventTarget {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(url: string) {
    const broken = url === 'blob:broken';
    queueMicrotask(() => {
      this.dispatchEvent(new Event(broken ? 'error' : 'load'));
      (broken ? this.onerror : this.onload)?.();
    });
  }
}

function canvasAnswers(jpeg: Blob | null) {
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(jpeg));
}

function canvasDraws(context: object | null) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => context && Object.assign(Object.create(null), context),
  );
}

let pressed: ReturnType<typeof keysPressed>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('__KROMA_MPV__', true);
  vi.stubGlobal('Image', LoadedImage);
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:poster';
      static revokeObjectURL = () => undefined;
    },
  );
  canvasDraws({ drawImage });
  canvasAnswers(JPEG);
  pressed = keysPressed();
});
afterEach(() => {
  pressed.stop();
});

describe('what the system widget is told', () => {
  it('names the film at once, then sends its poster', async () => {
    const { invoke, sent } = watch();
    const info = { title: 'Clock', artist: 'A film', duration: 360, position: 12, playing: true };

    await settled();

    expect(invoke.mock.calls.map(([cmd]) => cmd)).toEqual(['set_now_playing', 'set_now_playing']);
    expect(sent()).toEqual([
      { ...info, artwork: [] },
      { ...info, artwork: [1, 2, 3] },
    ]);
  });

  it('says so when the film is paused and when it is sought, and not on every second', async () => {
    const { rerender, input, invoke, sent } = watch();
    await settled();
    invoke.mockClear();

    rerender({ ...input, positionSec: 13 });
    expect(sent()).toEqual([]);
    rerender({ ...input, positionSec: 14, playing: false });
    rerender({ ...input, positionSec: 90, playing: false, seekNonce: 1 });

    expect(sent()).toMatchObject([
      { position: 14, playing: false, artwork: [] },
      { position: 90, playing: false, artwork: [] },
    ]);
  });

  it('draws the poster over the whole of its frame', async () => {
    watch();
    await settled();

    expect(drawImage).toHaveBeenLastCalledWith(expect.any(LoadedImage), 0, 0, 342, 513);
  });

  it('drops the poster of a film that was left before it arrived', async () => {
    const { rerender, input, sent } = watch();

    rerender({ ...input, item: movie('next'), title: 'Next' });
    await settled();

    expect(sent().filter((info) => info?.artwork !== undefined)).toHaveLength(2);
    expect(sent().at(-1)).toMatchObject({ title: 'Next', artwork: [1, 2, 3] });
  });

  it('asks for the whole film where the one it plays has no poster', async () => {
    watch();
    await settled();

    expect(fullItem).toHaveBeenCalledWith('film');
  });

  it('sends the poster a film came with, asking for nothing else', async () => {
    const item = { ...FILM, metadata: metadata({ posterUrl: '/film.jpg' }) };

    watch({ item });
    await settled();

    expect(posterBlob).toHaveBeenLastCalledWith(item);
    expect(fullItem).not.toHaveBeenCalled();
  });

  it.each([
    ['the server has no poster', () => posterBlob.mockRejectedValueOnce(new Error('none'))],
    ['the canvas has no context', () => canvasDraws(null)],
    ['the canvas gives no picture', () => canvasAnswers(null)],
    [
      'the picture cannot be drawn',
      () => {
        drawImage.mockImplementationOnce(() => {
          throw new Error('tainted');
        });
      },
    ],
    [
      'the picture cannot be read',
      () => {
        vi.spyOn(JPEG, 'arrayBuffer').mockRejectedValueOnce(new Error('gone'));
      },
    ],
    [
      'the picture does not load',
      () => {
        vi.spyOn(URL, 'createObjectURL').mockReturnValueOnce('blob:broken');
      },
    ],
  ])('sends no poster when %s', async (_reason, breaks) => {
    breaks();
    const { sent } = watch();

    await settled();

    expect(sent()).toMatchObject([{ artwork: [] }, { artwork: [] }]);
  });

  it('keeps the film it has when the whole one cannot be fetched', async () => {
    fullItem.mockRejectedValueOnce(new Error('down'));
    watch();

    await settled();

    expect(posterBlob).toHaveBeenLastCalledWith(FILM);
  });

  it('is told nothing outside the desktop shell that draws one', async () => {
    vi.stubGlobal('__KROMA_MPV__', undefined);
    Reflect.deleteProperty(globalThis, '__KROMA_MPV__');
    const { invoke } = watch();

    await settled();

    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('what the system widget asks for', () => {
  it('seeks where its bar is dropped, and nowhere for a second it cannot read', async () => {
    const { say, input } = watch();
    await settled();

    say('media-seek', 42);
    say('media-seek', 'soon');
    say('media-seek', null);

    expect(input.seekTo).toHaveBeenCalledExactlyOnceWith(42);
  });

  it('skips by the seconds it names', async () => {
    const { say, input } = watch();
    await settled();

    say('media-key', 'skip:-15');

    expect(input.seek).toHaveBeenCalledExactlyOnceWith(-15);
    expect(pressed.keys).toEqual([]);
  });

  it.each([
    ['next', 'MediaFastForward'],
    ['prev', 'MediaRewind'],
    ['toggle', 'MediaPlayPause'],
    ['pause', 'MediaPlayPause'],
  ])('turns %s into the key a remote sends', async (action, key) => {
    const { say } = watch();
    await settled();

    say('media-key', action);

    expect(pressed.keys).toEqual([key]);
  });

  it('does nothing for a play while playing, nor for a pause while paused', async () => {
    const { say, rerender, input } = watch();
    await settled();

    say('media-key', 'play');
    rerender({ ...input, playing: false });
    say('media-key', 'pause');
    expect(pressed.keys).toEqual([]);
    say('media-key', 'play');

    expect(pressed.keys).toEqual(['MediaPlayPause']);
  });

  it('holds a key after 300 ms, every 100 ms, until it is let go', async () => {
    const { say } = watch();
    await settled();

    say('media-key', 'hold:forward:begin');
    wait(399);
    expect(pressed.keys).toEqual(['MediaFastForward']);
    wait(101);
    expect(pressed.keys).toEqual([
      'MediaFastForward',
      'MediaFastForward held',
      'MediaFastForward held',
    ]);
    say('media-key', 'hold:forward:end');
    wait(1000);

    expect(pressed.keys).toHaveLength(3);
  });

  it('lets a held key go for the next one, and when the player closes', async () => {
    const { say, unmount } = watch();
    await settled();

    say('media-key', 'hold:forward:begin');
    say('media-key', 'hold:back:begin');
    wait(400);
    unmount();
    wait(1000);

    expect(pressed.keys).toEqual(['MediaFastForward', 'MediaRewind', 'MediaRewind held']);
  });

  it('stops listening when the player closes, even before the shell has answered', async () => {
    const early = watch();
    early.unmount();
    await settled();
    expect(early.stop.mock.calls.flat()).toEqual(['media-seek', 'media-key']);

    const late = watch();
    await settled();
    late.unmount();

    expect(late.stop.mock.calls.flat()).toEqual(['media-seek', 'media-key']);
  });
  it('goes on without the widget when the shell will not say what it asks', async () => {
    const { input } = watch({}, { listens: false });

    await settled();

    expect(input.seekTo).not.toHaveBeenCalled();
    expect(input.seek).not.toHaveBeenCalled();
  });
});
