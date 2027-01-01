import type { Screen, ScreenBox, ScreenRow } from '@kromatv/client/diagnostics';

const WIDTH = 1920;
const HEIGHT = 1080;

/** Something the remote can stop on. */
export interface Stop {
  readonly label: string;
  readonly box: ScreenBox;
  readonly focused: boolean;
  readonly chosen: boolean;
}

function textOf({ name, props }: ScreenRow): string | undefined {
  const { children } = props;
  return name === 'Text' && typeof children === 'string' ? children : undefined;
}

function inside(box: ScreenBox): boolean {
  const across = box.x + box.width > 0 && box.x < WIDTH;
  return across && box.y + box.height > 0 && box.y < HEIGHT;
}

/** Whether a stop can be seen, if only a part of it. */
export function isOnScreen({ box }: Stop): boolean {
  return inside(box);
}

function labelOf(row: ScreenRow, under: readonly ScreenRow[]): string {
  const { label } = row.props;
  if (typeof label === 'string') {
    return label;
  }
  return under.flatMap((child) => textOf(child) ?? []).join(' ');
}

function childrenOf(rows: readonly ScreenRow[], index: number): readonly ScreenRow[] {
  const depth = rows[index]?.depth ?? 0;
  const end = rows.findIndex((row, at) => at > index && row.depth <= depth);
  return rows.slice(index + 1, end === -1 ? undefined : end);
}

/** Everything the remote can stop on, on screen or a few presses away. */
export function stopsOf({ rows }: Screen): Stop[] {
  return rows.flatMap((row, index): Stop[] => {
    if (row.name !== 'Focusable' || row.box === null) {
      return [];
    }
    return [
      {
        label: labelOf(row, childrenOf(rows, index)),
        box: row.box,
        focused: row.focused === true,
        chosen: row.props.selected === true || row.props.checked === true,
      },
    ];
  });
}

/** Every text on screen, in reading order. */
export function textsOf({ rows }: Screen): string[] {
  return rows.flatMap((row) => {
    const text = textOf(row);
    return text !== undefined && row.box !== null && inside(row.box) ? [text] : [];
  });
}

/** The second of the film the player says it is at, its controls shown or not. */
export function filmSecondOf({ rows }: Screen): number | undefined {
  const second = rows.find(({ name }) => name === 'SeekBar')?.props.cur;
  return typeof second === 'number' ? second : undefined;
}
