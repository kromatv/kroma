// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Veil } from './veil.component';
import { KitProvider } from '#ui/configure';
import { declared } from '#ui/testing';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Veil on the browser targets', () => {
  const RAMP = 'linear-gradient(0deg, rgb(1, 2, 3) 0%, transparent 100%)';

  it('stretches one small bitmap of the ramp over the box', () => {
    const stops: Array<[number, string]> = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      createLinearGradient: () => ({
        addColorStop: (at: number, c: string) => stops.push([at, c]),
      }),
      fillRect: () => {},
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AA');

    const { container } = render(<Veil ramp={RAMP} />);

    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('data:image/png;base64,AA');
    expect(img?.getAttribute('aria-hidden')).toBe('true');
    expect(img && ['top', 'width', 'height'].map((side) => declared(img, side))).toEqual([
      '-2%',
      '104%',
      '104%',
    ]);
    expect(img?.parentElement && declared(img.parentElement, 'overflow-x')).toBe('hidden');
    expect(stops).toEqual([
      [0, 'rgb(1, 2, 3)'],
      [1, 'transparent'],
    ]);
  });

  it('paints the ramp as CSS where it cannot draw one', () => {
    const { container } = render(<Veil ramp="radial-gradient(black, white)" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.firstElementChild).not.toBeNull();
  });

  it('paints the ramp as CSS in a browser, where the page rasterizes on the GPU', () => {
    const draw = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL');

    const { container } = render(
      <KitProvider config={{ formFactor: 'browser' }}>
        <Veil ramp={RAMP} />
      </KitProvider>,
    );

    expect(container.querySelector('img')).toBeNull();
    expect(draw).not.toHaveBeenCalled();
  });
});
