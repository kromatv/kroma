import { styles } from '@kromatv/ui/kit';

/** How far a card keeps its pictures, and what stands over them, from its side. */
export const MEDIA_INSET = 10;

/** The room a row of the downloads page leaves around what it shows, `ended`
 *  where a control stands at its end. */
export const rowRoom = styles({
  whole: { px: MEDIA_INSET, py: 10 },
  ended: { ps: MEDIA_INSET, pe: 62, py: 10 },
  end: { absolute: true, end: 8, top: 0, bottom: 0, center: true, w: 44 },
});
