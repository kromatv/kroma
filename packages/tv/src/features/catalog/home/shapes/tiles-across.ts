import { gutter, RAIL_GAP } from '@kromatv/ui/kit';
import { STAGE_W } from '#tv/shared/stage';

const POSTER_RATIO = 1.5;

/** The room a row has between the two gutters of the page. */
export const PAGE_ROOM = STAGE_W - gutter.tv * 2;

/** The pitch and the width of a tile when `count` of them fill `room`, as a rail lays them. */
export function tilesAcross(room: number, count: number) {
  const pitch = Math.floor((room + RAIL_GAP) / count);
  return { pitch, width: pitch - RAIL_GAP };
}

/** `count` posters that fill `room`, and how tall they are. */
export function postersAcross(room: number, count: number) {
  const { pitch, width } = tilesAcross(room, count);
  return { pitch, width, height: Math.round(width * POSTER_RATIO) };
}
