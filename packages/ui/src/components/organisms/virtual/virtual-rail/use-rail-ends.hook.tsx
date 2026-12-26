import { keyedEdges, pointerControls } from '#ui/lib/input/input-kind';
import type { RowFade } from '#ui/lib/mask/row-fade';
import { useHover } from '#ui/lib/pointer/use-hover.hook';
import { edgeWidth, RailEdge } from './rail-edge.component';

interface RailEnds {
  scoped: boolean;
  offset: number;
  furthest: number;
  width: number;
  /** How far the box that clips the row reaches past it on each side. */
  reach: number;
  arrows: boolean;
  onPage: (direction: 1 | -1) => void;
}

/** Both ends of a row: how they fade, the arrows, and the hover that shows
 *  them. Mounted whether shown or not, so they fade rather than appear. */
export function useRailEnds(row: Readonly<RailEnds>) {
  const { scoped, offset, furthest, width, reach, arrows, onPage } = row;
  const { hovered, hoverProps } = useHover();
  const pointed = pointerControls(arrows);
  const arrow = pointed && hovered;
  const fades = keyedEdges(scoped) || arrow;
  const start = fades && offset > 1;
  const end = fades && offset < furthest - 1;
  const fade: RowFade = { start, end, reach, ramp: edgeWidth(width) };
  const arrowEnds = pointed ? (
    <>
      <RailEdge side="start" shown={start} arrow={arrow} onPress={() => onPage(-1)} />
      <RailEdge side="end" shown={end} arrow={arrow} onPress={() => onPage(1)} />
    </>
  ) : null;
  return { arrowEnds, fade, hoverProps };
}
