import { useDrawnInSteps } from '@kromatv/app';
import { classes, styles } from '@kromatv/ui/kit';
import {
  Fragment,
  memo,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { GridInserts } from '#web/features/catalog/grid-inserts.component';
import { measureOnScroll } from '#web/features/catalog/measure-on-scroll';
import {
  type GridBreaks,
  type GridInsert,
  useGridBreaks,
} from '#web/features/catalog/use-grid-breaks.hook';
import {
  type GridBreak,
  type GridGeometry,
  type GridShape,
  gridShape,
  reachOf,
  type RowWindow,
  rowTop,
  rowWindow,
  TILE_GAP,
  withBreaks,
} from '#web/shared/lib/layout/tile-layout';

const OVERSCAN = 3;

const SCROLL_AND_RESIZE = ['scroll', 'resize'] as const;

interface Shown extends RowWindow {
  /** The last row whose insert is worth drawing. */
  reach: number;
}

const NOTHING: Shown = { first: 0, count: 0, reach: -1 };

const NO_INSERTS: readonly GridInsert[] = [];

// Chrome's scroll anchoring answers a mounted row with a scroll, which mounts the next: the page
// runs to its end.
const s = styles({
  box: { position: 'relative', overflowAnchor: 'none' },
  row: { position: 'absolute', start: 0, end: 0, display: 'flex', gap: TILE_GAP },
});

// Measured before paint: <Box onLayout> lands a frame late, and a restored scroll position clamps
// to a page that is still empty.
function useRoom(box: RefObject<HTMLDivElement | null>): number {
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) {
      return undefined;
    }
    const measure = () =>
      setRoom((current) => (current === el.clientWidth ? current : el.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [box]);
  return room;
}

const isSame = (a: Shown, b: Shown) =>
  a.first === b.first && a.count === b.count && a.reach === b.reach;

// What is in view is drawn first, then what surrounds it, a row a frame.
function useShown(
  box: RefObject<HTMLDivElement | null>,
  shape: GridShape,
  breaks: readonly GridBreak[],
): Shown {
  const [shown, setShown] = useState(NOTHING);
  const overscan = useDrawnInSteps(OVERSCAN, 0);
  const { rows, pitch } = shape;
  useLayoutEffect(
    () =>
      measureOnScroll(() => {
        const el = box.current;
        if (!el) {
          return;
        }
        const { top } = el.getBoundingClientRect();
        const view = { rows, pitch, top, viewport: window.innerHeight, overscan, breaks };
        const next = { ...rowWindow(view), reach: reachOf(view) };
        setShown((current) => (isSame(current, next) ? current : next));
      }, SCROLL_AND_RESIZE),
    [box, rows, pitch, breaks, overscan],
  );
  return shown;
}

interface GridLayout extends GridBreaks {
  shape: GridShape;
  inserts: readonly GridInsert[];
  shown: Shown;
  rows: number[];
}

type Laid = Pick<VirtualTileGridProps<unknown>, 'data' | 'inserts' | 'under'>;

function useGridLayout(
  box: RefObject<HTMLDivElement | null>,
  { data, inserts: insertsFor, under }: Readonly<Laid>,
): GridLayout {
  const plain = gridShape(useRoom(box), data.length, under);
  const inserts = useMemo(
    () => insertsFor?.(plain.columns) ?? NO_INSERTS,
    [insertsFor, plain.columns],
  );
  const { breaks, onHeight } = useGridBreaks(inserts, plain.pitch);
  const shape = withBreaks(plain, breaks);
  const shown = useShown(box, shape, breaks);
  const rows = Array.from({ length: shown.count }, (_, at) => shown.first + at);
  return { shape, breaks, onHeight, inserts, shown, rows };
}

const spell = (breaks: readonly GridBreak[]): string =>
  breaks.map(({ at, height }) => `${at}:${height}`).join(',');

interface GridRowProps<T> {
  data: readonly T[];
  from: number;
  to: number;
  top: number;
  cell: number;
  keyOf: (item: T) => string;
  renderItem: (item: T, width: number) => ReactNode;
}

// The React Compiler has no cache slot per row of a map, so memo keeps the rows already on screen
// still.
const GridRow = memo(function GridRow<T>({
  data,
  from,
  to,
  top,
  cell,
  keyOf,
  renderItem,
}: Readonly<GridRowProps<T>>) {
  return (
    <div className={classes(s.row)} style={{ top }}>
      {data.slice(from, to).map((item) => (
        <Fragment key={keyOf(item)}>{renderItem(item, cell)}</Fragment>
      ))}
    </div>
  );
}) as <T>(props: Readonly<GridRowProps<T>>) => ReactElement;

export interface VirtualTileGridProps<T> {
  data: readonly T[];
  keyOf: (item: T) => string;
  renderItem: (item: T, width: number) => ReactNode;
  /** What to lay across the grid between whole rows, for the columns it has. */
  inserts?: (columns: number) => readonly GridInsert[];
  /** The px each tile keeps under its poster for a caption. */
  under?: number;
}

/** The catalogue's poster grid at library scale: it reserves the height of
 * every row and mounts only the ones near the viewport. `TileGrid` is the one
 * to reach for where the whole list fits a screen or two. */
export function VirtualTileGrid<T>(props: Readonly<VirtualTileGridProps<T>>) {
  const { data, keyOf, renderItem } = props;
  const box = useRef<HTMLDivElement>(null);
  const layout = useGridLayout(box, props);
  const { shape, breaks, rows } = layout;

  return (
    <div
      ref={box}
      data-tile-columns={shape.columns}
      data-tile-pitch={shape.pitch}
      data-tile-breaks={spell(breaks)}
      className={classes(s.box)}
      style={{ height: shape.height }}
    >
      {rows.map((row) => (
        // Keyed by its place in the whole grid: a key per place in the window remounts every row
        // on a scroll.
        <GridRow
          key={row}
          data={data}
          from={row * shape.columns}
          to={(row + 1) * shape.columns}
          top={rowTop(row, shape.pitch, breaks)}
          cell={shape.cell}
          keyOf={keyOf}
          renderItem={renderItem}
        />
      ))}
      <GridInserts {...layout} />
    </div>
  );
}

function breaksOf(spelled: string | undefined): GridBreak[] {
  return (spelled ?? '')
    .split(',')
    .filter(Boolean)
    .map((pair) => {
      const [at = 0, height = 0] = pair.split(':').map(Number);
      return { at, height };
    });
}

/** The laid-out grid inside `root`, measured once so a caller asking about
 * many rows forces one layout rather than one per question, with whatever is
 * laid across it. */
export function gridGeometry(root: HTMLElement | null | undefined): GridGeometry | null {
  const grid = root?.querySelector<HTMLElement>('[data-tile-pitch]');
  if (!grid) {
    return null;
  }
  const columns = Number(grid.dataset.tileColumns);
  const pitch = Number(grid.dataset.tilePitch);
  if (!(columns > 0 && pitch > 0)) {
    return null;
  }
  const box = grid.getBoundingClientRect();
  return {
    top: box.top,
    bottom: box.bottom,
    columns,
    pitch,
    breaks: breaksOf(grid.dataset.tileBreaks),
  };
}
