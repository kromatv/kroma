// @vitest-environment jsdom
import { act, cleanup, renderHook, screen } from '@testing-library/react';
import { type ReactNode, Suspense } from 'react';
import type { Texture } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PictureFile } from '#site/lib/scene/pictures';
import { rendererByHand } from '#site/lib/scene/renderer.fixture';
import { usePicture, usePictures, useSlides } from './use-picture.hook';

const { state } = vi.hoisted(() => ({ state: { gl: {} } }));

vi.mock('@react-three/fiber', () => ({
  useThree: (select: (of: typeof state) => unknown) => select(state),
}));

const FILMS = ['/0', '/1', '/2', '/3', '/4'];
const FILES: PictureFile[] = ['/a', '/b'].map((address) => ({
  address,
  reading: { from: 'flipY', finish: () => undefined },
}));

const fetched = vi.fn<(address: string) => Promise<Response>>();
const addressOf = (picture?: Texture) => picture?.name ?? 'nothing';

let held: Texture[] = [];

const wrapper = ({ children }: { children: ReactNode }) => (
  <Suspense fallback="nothing yet">{children}</Suspense>
);

const settle = () => act(() => new Promise((done) => setTimeout(done, 5)));

async function open<Seen>(hook: (on: number) => Seen) {
  const page = await act(async () => renderHook(hook, { wrapper, initialProps: 0 }));
  await settle();
  return page;
}

async function slides() {
  const { result, rerender, unmount } = await open((on) => useSlides(FILMS, on));
  const turnTo = async (on: number) => {
    rerender(on);
    const isHeldBack = screen.queryByText('nothing yet') !== null;
    await settle();
    return isHeldBack ? 'nothing' : addressOf(result.current());
  };
  return { result, rerender, unmount, turnTo };
}

const inMemory = () => held.map(addressOf).sort((one, other) => one.localeCompare(other));

beforeEach(() => {
  held = [];
  fetched.mockImplementation((address) => Promise.resolve(new Response(address)));
  vi.stubGlobal('fetch', fetched);
  vi.stubGlobal('createImageBitmap', async (from: Blob) => ({
    address: await from.text(),
    close: () => undefined,
  }));
  const { renderer } = rendererByHand({ wide: 1, tall: 1 });
  renderer.initTexture.mockImplementation((picture) => {
    picture.name = Reflect.get(Object(picture.image), 'address');
    held.push(picture);
    picture.addEventListener('dispose', () => {
      held = held.filter((other) => other !== picture);
    });
  });
  state.gl = renderer;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('usePicture', () => {
  it('holds the scene back until the picture is there', async () => {
    const answers: ((answer: Response) => void)[] = [];
    fetched.mockReturnValue(new Promise((answer) => answers.push(answer)));
    const { result } = await open(() => usePicture('/a'));
    expect(screen.getByText('nothing yet')).toBeDefined();

    answers[0]?.(new Response('/a'));
    await settle();

    expect(addressOf(result.current)).toBe('/a');
  });
});

describe('usePictures', () => {
  it('gives several at once, in their order', async () => {
    const { result } = await open(() => usePictures(FILES));

    expect(result.current.map(addressOf)).toEqual(['/a', '/b']);
  });
});

describe('useSlides', () => {
  it('waits for the first only, then has the next one ready', async () => {
    const { result } = await slides();

    expect(addressOf(result.current())).toBe('/0');
    expect(inMemory()).toEqual(['/0', '/1']);
  });

  it('holds three at most, all the way round, and never holds the scene back again', async () => {
    const { turnTo } = await slides();

    expect(await turnTo(1)).toBe('/1');
    expect(await turnTo(2)).toBe('/2');
    expect(await turnTo(3)).toBe('/3');
    expect(await turnTo(4)).toBe('/4');

    expect(inMemory()).toEqual(['/0', '/3', '/4']);
  });

  it('gives nothing back once the scene is gone', async () => {
    const { rerender, unmount } = await slides();

    rerender(3);
    unmount();
    await settle();

    expect(inMemory()).toEqual(['/0', '/1', '/3']);
  });
});
