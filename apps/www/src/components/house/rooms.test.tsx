// @vitest-environment jsdom
import { useFrame } from '@react-three/fiber';
import { cleanup, render } from '@testing-library/react';
import { Group, RedFormat, SRGBColorSpace, Texture } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePictures } from '#site/components/scene/use-picture.hook';
import { HouseModel } from '#site/lib/house/house-model';
import { Rooms } from './rooms.component';

vi.mock('@react-three/fiber', () => ({
  useLoader: () => ({ scene: new Group() }),
  useFrame: vi.fn(),
}));
vi.mock('#site/components/scene/use-picture.hook', () => ({ usePictures: vi.fn() }));

const load = (count: number) =>
  vi.mocked(usePictures).mockReturnValue(Array.from({ length: count }, () => new Texture()));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe('Rooms', () => {
  it('builds the house from what was loaded, and goes on with it at every frame', () => {
    load(5);
    const step = vi.spyOn(HouseModel.prototype, 'step').mockReturnValue(undefined);

    render(<Rooms shape="wide" />);
    const [draw] = vi.mocked(useFrame).mock.lastCall ?? [];
    Reflect.apply(draw ?? vi.fn(), undefined, [
      { gl: { getPixelRatio: () => 2 }, size: { height: 300 } },
      0.1,
    ]);

    expect(step).toHaveBeenCalledWith(0.1, 600);
  });

  it('reads the lamps as one grey, and only the pictures in their colours', () => {
    load(5);

    render(<Rooms shape="wide" />);
    const [files = []] = vi.mocked(usePictures).mock.lastCall ?? [];
    const read = files.map(({ reading }) => {
      const picture = new Texture();
      reading.finish(picture);
      return picture;
    });

    expect(read.map(({ format }) => format === RedFormat)).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(read.map(({ colorSpace }) => colorSpace === SRGBColorSpace)).toEqual([
      false,
      false,
      false,
      true,
      true,
    ]);
    expect(new Set(files.map(({ reading }) => reading.from))).toEqual(new Set(['from-image']));
  });

  it('draws nothing when a sheet of light is missing', () => {
    load(4);

    const { container } = render(<Rooms shape="tall" />);

    expect(container.childElementCount).toBe(0);
  });
});
