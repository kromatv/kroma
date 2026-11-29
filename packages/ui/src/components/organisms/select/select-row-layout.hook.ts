import { useCallback, useRef } from 'react';

interface RowBox {
  group: string | undefined;
  y: number;
  height: number;
}

interface Laid {
  groups: Map<string, number>;
  rows: Map<number, RowBox>;
}

type RowLayout = (index: number, y: number, height: number) => void;

function topOf(laid: Laid, row: RowBox): number | undefined {
  return row.group === undefined ? 0 : laid.groups.get(row.group);
}

function rowsIn(laid: Laid, group: string): number[] {
  return [...laid.rows].filter(([, row]) => row.group === group).map(([index]) => index);
}

/** Hands `onRowLayout` each row's box against the list that scrolls. A row in
 *  a group lays out against its group, so it is reported once the group has
 *  laid out, and again whenever the group moves. */
function useGroupedRowLayout(onRowLayout: RowLayout) {
  const laid = useRef<Laid>({ groups: new Map(), rows: new Map() });

  const report = useCallback(
    (index: number) => {
      const row = laid.current.rows.get(index);
      const top = row ? topOf(laid.current, row) : undefined;
      if (row && top !== undefined) {
        onRowLayout(index, top + row.y, row.height);
      }
    },
    [onRowLayout],
  );

  const onRow = useCallback(
    (index: number, box: RowBox) => {
      laid.current.rows.set(index, box);
      report(index);
    },
    [report],
  );

  const onGroup = useCallback(
    (group: string, y: number) => {
      laid.current.groups.set(group, y);
      for (const index of rowsIn(laid.current, group)) {
        report(index);
      }
    },
    [report],
  );

  return { onRow, onGroup };
}

export { useGroupedRowLayout };
