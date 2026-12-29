// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { veilBitmap } from './veil-bitmap';

const PNG = 'data:image/png;base64,AA';

const halfPx = (value: number) => Math.round(value * 2) / 2;

function canvasDrawing(url: () => string) {
  const drawn: { line: number[]; stops: [number, string][] }[] = [];
  const filled = vi.fn();
  const pen = Object.assign(Object.create(null), {
    createLinearGradient: (...line: number[]) => {
      const stops: [number, string][] = [];
      drawn.push({ line: line.map(halfPx), stops });
      return { addColorStop: (at: number, color: string) => stops.push([at, color]) };
    },
    fillRect: filled,
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen);
  const read = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(url);
  return { drawn, filled, read };
}

describe('veilBitmap', () => {
  it('draws the ramp along its direction, inside a margin, its stops spread out where it does not place them', () => {
    const { drawn, filled } = canvasDrawing(() => PNG);

    expect(veilBitmap('linear-gradient(to right, red, green 20%, blue)')).toBe(PNG);
    expect(drawn).toEqual([
      {
        line: [1.5, 27, 94.5, 27],
        stops: [
          [0, 'red'],
          [0.2, 'green'],
          [1, 'blue'],
        ],
      },
    ]);
    expect(filled.mock.calls).toEqual([[0, 0, 96, 54]]);
  });

  it('draws the first ramp last, since CSS puts it on top', () => {
    const { drawn } = canvasDrawing(() => PNG);

    veilBitmap('linear-gradient(red, blue), linear-gradient(0deg, black, white)');

    expect(drawn.map(({ stops }) => stops[0]?.[1])).toEqual(['black', 'red']);
    expect(drawn.map(({ line }) => line)).toEqual([
      [48, 52.5, 48, 1.5],
      [48, 1.5, 48, 52.5],
    ]);
  });

  it('draws one ramp a single time', () => {
    const { read } = canvasDrawing(() => PNG);

    veilBitmap('linear-gradient(red, white)');
    veilBitmap('linear-gradient(red, white)');

    expect(read).toHaveBeenCalledTimes(1);
  });

  it('gives nothing for a ramp it cannot read', () => {
    const { read } = canvasDrawing(() => PNG);

    expect(veilBitmap('radial-gradient(red, white)')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('gives nothing where there is no canvas to draw with, or where it refuses to be read', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    expect(veilBitmap('linear-gradient(red, black)')).toBeNull();

    canvasDrawing(() => {
      throw new Error('tainted');
    });

    expect(veilBitmap('linear-gradient(green, black)')).toBeNull();
  });
});
