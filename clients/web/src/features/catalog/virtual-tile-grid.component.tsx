import { classes, styles, useStyles } from '@kromatv/ui/kit';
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
import {
  type GridInsert,
  type LaidInserts,
  useGridInserts,
} from '#web/features/catalog/use-grid-inserts.hook';
import {
  type GridBreak,
  type GridGeometry,
  type GridShape,
  gridShape,
  type RowWindow,
  rowTop,
  rowWindow,
  TILE_GAP,
  withBreaks,
} from '#web/shared/lib/layout/tile-layout';

const OVERSCAN = 3;

const NOTHING: RowWindow = { first: 0, count: 0 };

const NO_INSERTS: readonly GridInsert[] = [];

// Chrome re-anchors the scroll position when content above the viewport changes
// size, which is exactly what mounting a row is. Left on, its compensation
// fires the scroll listener, which mounts another row, which compensates again:
// the page runs away to the end.
const sDefinition = styles({
  box: { position: 'relative', overflowAnchor: 'none' },
  row: { position: 'absolute', start: 0, end: 0, display: 'flex', gap: TILE_GAP },
});

// Measured before paint rather than through <Box onLayout>, whose observer
// lands a frame late: for that frame the grid would reserve no height at all,
// and a browser restoring a scroll position clamps it against a page that is
// briefly one viewport tall.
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

function useRowWindow(
  box: RefObject<HTMLDivElement | null>,
  shape: GridShape,
  breaks: readonly GridBreak[],
): RowWindow {
  const [shown, setShown] = useState<RowWindow>(NOTHING);
  const { rows, pitch } = shape;
  useLayoutEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const el = box.current;
      if (!el) {
        return;
      }
      const next = rowWindow({
        rows,
        pitch,
        top: el.getBoundingClientRect().top,
        viewport: window.innerHeight,
        overscan: OVERSCAN,
        breaks,
      });
      setShown((current) =>
        current.first === next.first && current.count === next.count ? current : next,
      );
    };
    const schedule = () => {
      if (raf === 0) {
        raf = requestAnimationFrame(measure);
      }
    };
    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (raf !== 0) {
        cancelAnimationFrame(raf);
      }
    };
  }, [box, rows, pitch, breaks]);
  return shown;
}

interface GridLayout extends LaidInserts {
  shape: GridShape;
  rows: number[];
}

function useGridLayout(
  box: RefObject<HTMLDivElement | null>,
  count: number,
  inserts: ((columns: number) => readonly GridInsert[]) | undefined,
): GridLayout {
  const plain = gridShape(useRoom(box), count);
  const placed = useMemo(() => inserts?.(plain.columns) ?? NO_INSERTS, [inserts, plain.columns]);
  const { breaks, laid } = useGridInserts(placed, plain.pitch);
  const shape = withBreaks(plain, breaks);
  const shown = useRowWindow(box, shape, breaks);
  const rows = Array.from({ length: shown.count }, (_, at) => shown.first + at);
  return { shape, breaks, laid, rows };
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

// Memoised, and the row takes the slice bounds rather than the slice: every
// prop then holds still while the window moves, so a scroll re-renders the rows
// that entered it and leaves the ones already on screen alone. The React
// Compiler cannot do it from the grid - its cache slots are per component body,
// and a row built in a map has no slot per iteration.
const GridRow = memo(function GridRow<T>({
  data,
  from,
  to,
  top,
  cell,
  keyOf,
  renderItem,
}: Readonly<GridRowProps<T>>) {
  const s = useStyles(sDefinition);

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
}

/** The catalogue's poster grid at library scale: it reserves the height of
 * every row and mounts only the ones near the viewport. `TileGrid` is the one
 * to reach for where the whole list fits a screen or two. */
export function VirtualTileGrid<T>(props: Readonly<VirtualTileGridProps<T>>) {
  const { data, keyOf, renderItem } = props;
  const s = useStyles(sDefinition);
  const box = useRef<HTMLDivElement>(null);
  const { shape, breaks, laid, rows } = useGridLayout(box, data.length, props.inserts);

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
        // Keyed by the row's place in the WHOLE grid, never by its place in the
        // window: keyed positionally, a shift of one row hands every key a
        // different title, and React remounts the lot. A remounted tile loses
        // the focus it was holding and replays its artwork's fade-in.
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
      {laid}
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
