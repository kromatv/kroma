/** Rows shown as one, `head` being the first of them. */
export interface RowGroup<Row> {
  key: string;
  head: Row;
  rows: readonly Row[];
}

/** `rows` gathered by `keyOf`, in the order each key first came. */
export function groupRows<Row>(rows: readonly Row[], keyOf: (row: Row) => string): RowGroup<Row>[] {
  const groups = new Map<string, { key: string; head: Row; rows: Row[] }>();
  for (const row of rows) {
    const key = keyOf(row);
    const held = groups.get(key);
    if (held) {
      held.rows.push(row);
    } else {
      groups.set(key, { key, head: row, rows: [row] });
    }
  }
  return [...groups.values()];
}

/** The sum of `amountOf` over `rows`. */
export function total<Row>(rows: readonly Row[], amountOf: (row: Row) => number): number {
  return rows.reduce((sum, row) => sum + amountOf(row), 0);
}
