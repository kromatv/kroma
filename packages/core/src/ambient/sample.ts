import { BLACK, type LinearRgb, linearOf, luminance } from './color';
import type { AmbientFrame, AmbientRect } from './frame';
import type { AmbientZone } from './zones';

const VIVID_PULL = 4;

interface PixelBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Sum {
  r: number;
  g: number;
  b: number;
  weight: number;
  light: number;
  pixels: number;
}

function pixelBox(frame: AmbientFrame, picture: AmbientRect, zone: AmbientRect): PixelBox {
  const left = Math.floor((picture.x + zone.x * picture.w) * frame.width);
  const top = Math.floor((picture.y + zone.y * picture.h) * frame.height);
  const right = Math.ceil((picture.x + (zone.x + zone.w) * picture.w) * frame.width);
  const bottom = Math.ceil((picture.y + (zone.y + zone.h) * picture.h) * frame.height);
  return {
    left: Math.min(Math.max(left, 0), frame.width - 1),
    top: Math.min(Math.max(top, 0), frame.height - 1),
    right: Math.min(Math.max(right, left + 1), frame.width),
    bottom: Math.min(Math.max(bottom, top + 1), frame.height),
  };
}

function addPixel(sum: Sum, data: AmbientFrame['data'], i: number): void {
  const r = data[i] ?? 0;
  const g = data[i + 1] ?? 0;
  const b = data[i + 2] ?? 0;
  const weight = 1 + (VIVID_PULL * (Math.max(r, g, b) - Math.min(r, g, b))) / 255;
  const pixel: LinearRgb = [linearOf(r), linearOf(g), linearOf(b)];
  sum.r += pixel[0] * weight;
  sum.g += pixel[1] * weight;
  sum.b += pixel[2] * weight;
  sum.weight += weight;
  sum.light += luminance(pixel);
  sum.pixels += 1;
}

function atLevel(color: LinearRgb, level: number): LinearRgb {
  const own = luminance(color);
  if (own <= 0) {
    return BLACK;
  }
  const scale = level / own;
  return [color[0] * scale, color[1] * scale, color[2] * scale];
}

function boxColor(frame: AmbientFrame, box: PixelBox): LinearRgb {
  const sum: Sum = { r: 0, g: 0, b: 0, weight: 0, light: 0, pixels: 0 };
  for (let y = box.top; y < box.bottom; y += 1) {
    for (let x = box.left; x < box.right; x += 1) {
      addPixel(sum, frame.data, (y * frame.width + x) * 4);
    }
  }
  if (sum.pixels === 0) {
    return BLACK;
  }
  return atLevel(
    [sum.r / sum.weight, sum.g / sum.weight, sum.b / sum.weight],
    sum.light / sum.pixels,
  );
}

/**
 * The colour of each zone of a frame's picture: a mean in linear light whose hue
 * leans toward vivid pixels, so a red lamp in a grey room still reads red where a
 * plain mean would read a muddy brown, and whose level stays the zone's own, so a
 * small highlight in a dark room does not light the wall as if the room were lit.
 */
export function sampleZones(
  frame: AmbientFrame,
  picture: AmbientRect,
  zones: readonly AmbientZone[],
): LinearRgb[] {
  return zones.map((zone) => boxColor(frame, pixelBox(frame, picture, zone.rect)));
}
