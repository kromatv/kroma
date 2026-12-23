// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCanvasPace } from './use-canvas-pace.hook';

type Frame = (state: null, seconds: number) => void;

const { frames, setDpr } = vi.hoisted(() => ({
  frames: new Array<Frame>(),
  setDpr: vi.fn<(ratio: number) => void>(),
}));

vi.mock('@react-three/fiber', () => ({
  useFrame: (frame: Frame) => frames.push(frame),
  useThree: (select: (state: { setDpr: typeof setDpr }) => unknown) => select({ setDpr }),
}));

function Paced() {
  useCanvasPace();
  return null;
}

const draw = (count: number, seconds: number) => {
  for (let drawn = 0; drawn < count; drawn += 1) {
    frames[0]?.(null, seconds);
  }
};

beforeEach(() => {
  frames.length = 0;
  setDpr.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useCanvasPace', () => {
  it('leaves the picture sharp on a device that keeps up', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    render(<Paced />);

    draw(48, 1 / 60);

    expect(setDpr).not.toHaveBeenCalled();
  });

  it('draws less sharply on a device that does not, from two pixels at most', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    render(<Paced />);

    draw(24, 1 / 20);

    expect(setDpr.mock.calls).toEqual([[1.5]]);
  });

  it('never goes under three quarters of a pixel', () => {
    vi.stubGlobal('devicePixelRatio', 1);
    render(<Paced />);

    draw(72, 1 / 20);

    expect(setDpr).toHaveBeenLastCalledWith(0.75);
  });
});
