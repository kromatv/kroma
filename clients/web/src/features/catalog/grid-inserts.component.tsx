import { classes, styles } from '@kromatv/ui/kit';
import { memo, type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from 'react';
import type { GridBreaks, GridInsert } from '#web/features/catalog/use-grid-breaks.hook';
import { breakTop, type GridShape, TILE_ROW_GAP } from '#web/shared/lib/layout/tile-layout';

const s = styles({
  slot: { position: 'absolute', start: 0, end: 0, paddingBottom: TILE_ROW_GAP },
});

interface SlotHeight extends Pick<GridBreaks, 'onHeight'> {
  id: string;
  height: number;
}

function useSlotHeight({ id, height, onHeight }: SlotHeight): RefObject<HTMLDivElement | null> {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) {
      return undefined;
    }
    const measure = () => {
      const grown = el.offsetHeight - height;
      if (grown === 0) {
        return;
      }
      if (el.getBoundingClientRect().bottom <= 0) {
        window.scrollBy(0, grown);
      }
      onHeight(id, el.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [id, height, onHeight]);
  return box;
}

interface InsertSlotProps extends SlotHeight {
  top: number;
  children: ReactNode;
}

const InsertSlot = memo(function InsertSlot({ top, children, ...slot }: Readonly<InsertSlotProps>) {
  return (
    <div ref={useSlotHeight(slot)} className={classes(s.slot)} style={{ top }}>
      {children}
    </div>
  );
});

interface GridInsertsProps extends GridBreaks {
  inserts: readonly GridInsert[];
  shape: Pick<GridShape, 'pitch'>;
  /** The rows whose inserts are worth drawing: from the `first` to its `reach`. */
  shown: { first: number; reach: number };
}

const NONE: ReadonlySet<string> = new Set();

/** The inserts of a grid, each placed in its break once the reader comes near
 * it, and left where they put it from then on. */
export function GridInserts(props: Readonly<GridInsertsProps>) {
  const { inserts, breaks, shape, shown, onHeight } = props;
  const [drawn, setDrawn] = useState(NONE);
  const near = inserts.filter(
    ({ key, row }) => row >= shown.first && row <= shown.reach && !drawn.has(key),
  );
  if (near.length > 0) {
    setDrawn(new Set([...drawn, ...near.map(({ key }) => key)]));
  }
  return inserts.map(({ key, row, node }, index) =>
    drawn.has(key) ? (
      <InsertSlot
        key={key}
        id={key}
        top={breakTop(row, shape.pitch, breaks.slice(0, index))}
        height={breaks[index]?.height ?? 0}
        onHeight={onHeight}
      >
        {node}
      </InsertSlot>
    ) : null,
  );
}
