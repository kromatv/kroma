import { keyedEdges, pointerControls } from '#ui/lib/input/input-kind';
import { useHover } from '#ui/lib/pointer/use-hover.hook';
import { edgeWidth, RailEdge } from './rail-edge.component';

interface RailEnds {
  scoped: boolean;
  offset: number;
  furthest: number;
  width: number;
  arrows: boolean;
  onPage: (direction: 1 | -1) => void;
}

/** Both ends of a row, and the hover that shows their arrows. Mounted whether
 *  shown or not, so they fade rather than appear. */
export function useRailEnds({ scoped, offset, furthest, width, arrows, onPage }: RailEnds) {
  const { hovered, hoverProps } = useHover();
  const pointed = pointerControls(arrows);
  const arrow = pointed && hovered;
  const fades = scoped || arrow;
  const start = fades && offset > 1;
  const end = fades && offset < furthest - 1;
  const edge = { arrow, width: edgeWidth(width) };
  const ends =
    pointed || keyedEdges(scoped) ? (
      <>
        <RailEdge {...edge} side="start" shown={start} onPress={() => onPage(-1)} />
        <RailEdge {...edge} side="end" shown={end} onPress={() => onPage(1)} />
      </>
    ) : null;
  return { ends, hoverProps };
}
