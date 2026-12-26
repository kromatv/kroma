/** A colour in linear light, each channel from 0 to 1. */
export type LinearRgb = readonly [number, number, number];

/** No light at all. */
export const BLACK: LinearRgb = [0, 0, 0];

const ENCODE_STEPS = 4096;

function decode(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function encode(linear: number): number {
  return linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
}

const TO_LINEAR = Float32Array.from({ length: 256 }, (_, byte) => decode(byte / 255));
const TO_BYTE = Uint8Array.from({ length: ENCODE_STEPS + 1 }, (_, step) =>
  Math.round(encode(step / ENCODE_STEPS) * 255),
);

/** An 8-bit sRGB channel in linear light. */
export function linearOf(byte: number): number {
  return Number(TO_LINEAR[byte]);
}

/** A linear channel back to an 8-bit sRGB one, clamped to the range a screen shows. */
export function srgbByte(linear: number): number {
  const step = Math.round(Math.min(Math.max(linear, 0), 1) * ENCODE_STEPS);
  return Number(TO_BYTE[step]);
}

/** Relative luminance of a linear colour, with the Rec. 709 primaries a film is graded in. */
export function luminance([r, g, b]: LinearRgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
