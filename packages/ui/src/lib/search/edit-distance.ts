interface Above {
  letter: string | undefined;
  letterBefore: string | undefined;
  row: readonly number[];
  rowBefore: readonly number[];
}

const costAt = (row: readonly number[], at: number): number => row[at] ?? Number.POSITIVE_INFINITY;

function rowUnder({ letter, letterBefore, row: above, rowBefore }: Above, b: string): number[] {
  const row = [costAt(above, 0) + 1];
  for (let at = 1; at <= b.length; at += 1) {
    const swapped = letter === b[at - 2] && letterBefore === b[at - 1];
    row.push(
      Math.min(
        costAt(row, at - 1) + 1,
        costAt(above, at) + 1,
        costAt(above, at - 1) + (letter === b[at - 1] ? 0 : 1),
        swapped ? costAt(rowBefore, at - 2) + 1 : Number.POSITIVE_INFINITY,
      ),
    );
  }
  return row;
}

/** How many letters to add, drop, replace or swap with their neighbour to turn `a` into `b`. */
export function editDistance(a: string, b: string): number {
  let rowBefore: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let at = 0; at < a.length; at += 1) {
    const next = rowUnder({ letter: a[at], letterBefore: a[at - 1], row, rowBefore }, b);
    rowBefore = row;
    row = next;
  }
  return costAt(row, b.length);
}
