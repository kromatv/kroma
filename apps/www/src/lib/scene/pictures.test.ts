import { SRGBColorSpace, Texture } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pictures, picturesOf } from './pictures';
import { rendererByHand } from './renderer.fixture';

const close = vi.fn();
const fetched = vi.fn(() => Promise.resolve(new Response('pixels')));
const decoded = vi.fn(() => Promise.resolve({ close }));

const scene = () => rendererByHand({ wide: 1, tall: 1 }).asked(picturesOf);

beforeEach(() => {
  vi.stubGlobal('fetch', fetched);
  vi.stubGlobal('createImageBitmap', decoded);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('Pictures', () => {
  it('hands a picture to the graphics card, and forgets its pixels', async () => {
    const { asked, renderer } = rendererByHand({ wide: 1, tall: 1 });

    const picture = await asked(picturesOf).ask('/a.webp');

    expect(picture.colorSpace).toBe(SRGBColorSpace);
    expect(renderer.initTexture).toHaveBeenCalledWith(picture);
    expect(close).toHaveBeenCalledTimes(1);
    expect(decoded).toHaveBeenCalledWith(expect.anything(), {
      imageOrientation: 'flipY',
      premultiplyAlpha: 'none',
    });
  });

  it('fetches each once, alone or with others', async () => {
    const pictures = scene();
    const files = ['/a.webp', '/b.webp'].map((address) => ({
      address,
      reading: { from: 'from-image', finish: vi.fn() } as const,
    }));

    const [alone, together, again] = [
      pictures.ask('/a.webp'),
      pictures.askAll(files),
      pictures.askAll(files),
    ];

    expect(together).toBe(again);
    expect((await together)[0]).toBe(await alone);
    expect(fetched).toHaveBeenCalledTimes(2);
    expect(files[1]?.reading.finish).toHaveBeenCalledTimes(1);
  });

  it('says when a picture is not there', async () => {
    fetched.mockResolvedValueOnce(new Response(null, { status: 404 }));

    await expect(scene().ask('/gone.webp')).rejects.toThrow('/gone.webp');
  });

  it('gives back the ones that are no longer seen', async () => {
    const pictures = scene();
    const [old] = await Promise.all(
      ['/a.webp', '/b.webp', '/c.webp'].map((at) => pictures.ask(at)),
    );
    const gone = vi.fn();
    old?.addEventListener('dispose', gone);

    pictures.keep(['/a.webp', '/b.webp', '/never.webp'], ['/b.webp']);

    expect(gone).toHaveBeenCalledTimes(1);
    expect(
      ['/a.webp', '/b.webp', '/c.webp'].map((at) => pictures.found(at) instanceof Texture),
    ).toEqual([false, true, true]);
  });
});

describe('picturesOf', () => {
  it('are the same for as long as a scene is drawn', () => {
    const { asked } = rendererByHand({ wide: 1, tall: 1 });

    const [one, same] = [asked(picturesOf), asked(picturesOf)];

    expect(one).toBeInstanceOf(Pictures);
    expect(one).toBe(same);
  });
});
