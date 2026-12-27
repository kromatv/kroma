import { growth, lineBox, useTextScale } from '@kromatv/ui/kit';
import { type } from '#mobile/lib/theme';

export const POSTER_LABEL_TOP = 6;

export const POSTER_LABEL_GROWTH = growth.standard;

/** The label block under a labelled poster, two title lines and a year, with
 *  its text drawn at `scale`: one height for every row of a grid. */
export function posterLabelHeight(scale: number): number {
  return (
    POSTER_LABEL_TOP +
    lineBox(Number(type.caption.lineHeight), 2, scale) +
    lineBox(Number(type.small.lineHeight), 1, scale)
  );
}

/** {@link posterLabelHeight} at the system text size, re-rendering when the
 *  person changes it. */
export function usePosterLabelHeight(): number {
  return posterLabelHeight(useTextScale(POSTER_LABEL_GROWTH));
}
