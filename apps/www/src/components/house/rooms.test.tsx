// @vitest-environment jsdom
import { useFrame, useLoader } from '@react-three/fiber';
import { cleanup, render } from '@testing-library/react';
import { Group, SRGBColorSpace, Texture } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HouseModel } from '#site/lib/house/house-model';
import { Rooms } from './rooms.component';

vi.mock('@react-three/fiber', () => ({ useLoader: vi.fn(), useFrame: vi.fn() }));

const sheets = [new Texture(), new Texture(), new Texture()];
const pictures = [new Texture(), new Texture()];

function load(...loaded: unknown[]) {
  for (const what of [{ scene: new Group() }, ...loaded]) {
    vi.mocked(useLoader).mockReturnValueOnce(what);
  }
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe('Rooms', () => {
  it('builds the house from what was loaded, and goes on with it at every frame', () => {
    load(sheets, pictures);
    const step = vi.spyOn(HouseModel.prototype, 'step').mockReturnValue(undefined);

    render(<Rooms shape="wide" />);
    const [draw] = vi.mocked(useFrame).mock.lastCall ?? [];
    Reflect.apply(draw ?? vi.fn(), undefined, [
      { gl: { getPixelRatio: () => 2 }, size: { height: 300 } },
      0.1,
    ]);

    expect(step).toHaveBeenCalledWith(0.1, 600);
    expect([...sheets, ...pictures].map(({ flipY }) => flipY)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(pictures.map(({ colorSpace }) => colorSpace)).toEqual([SRGBColorSpace, SRGBColorSpace]);
  });

  it('draws nothing when a sheet of light is missing', () => {
    load(sheets.slice(1), pictures);

    const { container } = render(<Rooms shape="tall" />);

    expect(container.childElementCount).toBe(0);
  });
});
