import { classes, styles, useStyles } from '@kromatv/ui/kit';
import {
  memo,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { breakTop, type GridBreak, TILE_ROW_GAP } from '#web/shared/lib/layout/tile-layout';

/** Something laid across a grid with `row` rows above it. */
export interface GridInsert {
  key: string;
  row: number;
  node: ReactNode;
}

const sDefinition = styles({
  slot: { position: 'absolute', start: 0, end: 0, paddingBottom: TILE_ROW_GAP },
});

interface InsertSlotProps {
  id: string;
  top: number;
  onHeight: (id: string, height: number) => void;
  children: ReactNode;
}

const InsertSlot = memo(function InsertSlot({
  id,
  top,
  onHeight,
  children,
}: Readonly<InsertSlotProps>) {
  const s = useStyles(sDefinition);
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) {
      return undefined;
    }
    const measure = () => onHeight(id, el.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [id, onHeight]);

  return (
    <div ref={box} className={classes(s.slot)} style={{ top }}>
      {children}
    </div>
  );
});

export interface LaidInserts {
  breaks: readonly GridBreak[];
  laid: ReactNode;
}

/** `inserts` laid across a grid whose rows are `pitch` apart: the breaks the
 * grid opens for them, each as tall as its insert measures before paint, and
 * the inserts placed in those breaks. */
export function useGridInserts(inserts: readonly GridInsert[], pitch: number): LaidInserts {
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(() => new Map());
  const onHeight = useCallback((id: string, height: number) => {
    setHeights((current) =>
      current.get(id) === height ? current : new Map(current).set(id, height),
    );
  }, []);
  const breaks = useMemo(
    () => inserts.map(({ key, row }) => ({ at: row, height: heights.get(key) ?? 0 })),
    [inserts, heights],
  );
  const laid = inserts.map((insert, index) => (
    <InsertSlot
      key={insert.key}
      id={insert.key}
      top={breakTop(index, pitch, breaks)}
      onHeight={onHeight}
    >
      {insert.node}
    </InsertSlot>
  ));
  return { breaks, laid };
}
