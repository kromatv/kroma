import type { AmbientFrame } from './frame';

type Paint = (x: number, y: number) => readonly [number, number, number];

export function paintFrame(width: number, height: number, paint: Paint): AmbientFrame {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = paint(x, y);
      data.set([r, g, b, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

export function letterboxed(bar: number, fill: readonly [number, number, number]): AmbientFrame {
  return paintFrame(64, 72, (_, y) => (y < bar || y >= 72 - bar ? [0, 0, 0] : fill));
}
