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

function pixelSpan(from: number, to: number, size: number): [number, number] {
  return [Math.min(Math.floor(from * size), size - 1), Math.min(Math.ceil(to * size), size)];
}

function pixelBox(frame: AmbientFrame, picture: AmbientRect, zone: AmbientRect): PixelBox {
  const across = (x: number) => picture.x + x * picture.w;
  const down = (y: number) => picture.y + y * picture.h;
  const [left, right] = pixelSpan(across(zone.x), across(zone.x + zone.w), frame.width);
  const [top, bottom] = pixelSpan(down(zone.y), down(zone.y + zone.h), frame.height);
  return { left, top, right, bottom };
}

function addPixel(sum: Sum, data: AmbientFrame['data'], i: number): void {
  const r = Number(data[i]);
  const g = Number(data[i + 1]);
  const b = Number(data[i + 2]);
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
