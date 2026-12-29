import type { ArtRole } from '@kromatv/client/media';
import { BANNER_ASPECT } from '@kromatv/core';

/** How the artwork dialog draws one of a title's pictures: its width over its
 * height, how it fits that box and the room it keeps around it, the width of the
 * one in place, the least width of one among the choices, and the pixels fetched
 * for each. */
export interface ArtShape {
  aspect: number;
  fit: 'cover' | 'contain';
  inset: number;
  shown: number;
  tile: number;
  pixels: number;
}

const WIDE: ArtShape = {
  aspect: 16 / 9,
  fit: 'cover',
  inset: 0,
  shown: 284,
  tile: 180,
  pixels: 640,
};

export const ART_SHAPE: Readonly<Record<ArtRole, ArtShape>> = {
  poster: { ...WIDE, aspect: 2 / 3, shown: 112, tile: 120, pixels: 360 },
  backdrop: WIDE,
  logo: { ...WIDE, fit: 'contain', inset: 14, tile: 148 },
  still: WIDE,
  banner: { ...WIDE, aspect: BANNER_ASPECT, shown: 420 },
};
