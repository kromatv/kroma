import { BLACK, edgeZones, type LinearRgb, srgbByte } from '@kromatv/core';
import type { GlowBand, StageBox } from './glow-bands';

/** The zones the glow colours: sixteen along the top and the bottom, nine down each side. */
export const GLOW_ZONES = edgeZones({ across: 16, down: 9, depth: 0.2 });

const TEXEL = 16;
const MAX_TEXELS = 64;
const SPREAD = 0.7;
const SPREAD_GROWTH = 0.6;
const REACH = 0.3;
const MIN_REACH = 24;
const GAIN = 0.8;

/** How one band is painted: its texture's size, the zones that light it and, for
 *  each texel, how much of each zone reaches it. */
export interface GlowLayout {
  columns: number;
  rows: number;
  zones: number[];
  weights: Float32Array;
}

interface Spot {
  x: number;
  y: number;
}

interface Light {
  along: (spot: Spot) => number;
  away: (spot: Spot) => number;
  centres: number[];
  spacing: number;
  reach: number;
}

const beyond = (at: number, start: number, length: number) =>
  Math.max(start - at, 0, at - start - length);

const isAcross = (band: GlowBand) => band.edge === 'top' || band.edge === 'bottom';

function gapFrom(band: GlowBand, p: StageBox): (spot: Spot) => number {
  switch (band.edge) {
    case 'top':
      return (spot) => p.top - spot.y;
    case 'bottom':
      return (spot) => spot.y - p.top - p.height;
    case 'left':
      return (spot) => p.left - spot.x;
    default:
      return (spot) => spot.x - p.left - p.width;
  }
}

function lightOf(band: GlowBand, p: StageBox, zones: number): Light {
  const across = isAcross(band);
  const start = across ? p.left : p.top;
  const length = across ? p.width : p.height;
  const spacing = length / Math.max(zones, 1);
  const along = (spot: Spot) => (across ? spot.x : spot.y);
  const gap = gapFrom(band, p);
  const depth = across ? band.box.height : band.box.width;
  return {
    along,
    away: (spot) => Math.hypot(Math.max(gap(spot), 0), beyond(along(spot), start, length)),
    centres: Array.from({ length: zones }, (_, k) => start + (k + 0.5) * spacing),
    spacing,
    reach: Math.max(depth * REACH, MIN_REACH),
  };
}

function texelWeights(light: Light, spot: Spot): number[] {
  const distance = light.away(spot);
  const sigma = light.spacing * SPREAD + distance * SPREAD_GROWTH;
  const along = light.along(spot);
  const raw = light.centres.map((centre) => Math.exp(-0.5 * ((along - centre) / sigma) ** 2));
  const total = raw.reduce((sum, weight) => sum + weight, 0) || 1;
  const level = (GAIN * Math.exp(-distance / light.reach)) / total;
  return raw.map((weight) => weight * level);
}

const texels = (length: number) => Math.min(Math.max(Math.round(length / TEXEL), 2), MAX_TEXELS);

/**
 * How a band is lit, worked out once per band shape: each texel takes the zones
 * of its edge blended by a bell that widens with distance, the way light spreads
 * on a wall, and dimmed the further it is from the picture. A frame then costs
 * one multiply per zone per texel.
 */
export function glowLayout(band: GlowBand, picture: StageBox): GlowLayout {
  const zones = GLOW_ZONES.flatMap((zone, i) => (zone.edge === band.edge ? [i] : []));
  const columns = texels(band.box.width);
  const rows = texels(band.box.height);
  const light = lightOf(band, picture, zones.length);
  const weights = new Float32Array(columns * rows * zones.length);
  for (let t = 0; t < columns * rows; t += 1) {
    const spot = {
      x: band.box.left + ((t % columns) + 0.5) * (band.box.width / columns),
      y: band.box.top + (Math.floor(t / columns) + 0.5) * (band.box.height / rows),
    };
    weights.set(texelWeights(light, spot), t * zones.length);
  }
  return { columns, rows, zones, weights };
}

/** Paints a band's texture, RGBA with the top row first, from the zones' colours. */
export function paintGlow(
  layout: GlowLayout,
  colors: readonly LinearRgb[],
  pixels: Uint8ClampedArray,
): void {
  const count = layout.zones.length;
  const lit = layout.zones.map((zone) => colors[zone] ?? BLACK);
  for (let t = 0; t < layout.columns * layout.rows; t += 1) {
    let r = 0;
    let g = 0;
    let b = 0;
    for (const [k, [zr, zg, zb]] of lit.entries()) {
      const weight = layout.weights[t * count + k] ?? 0;
      r += weight * zr;
      g += weight * zg;
      b += weight * zb;
    }
    pixels.set([srgbByte(r), srgbByte(g), srgbByte(b), 255], t * 4);
  }
}
