import type { RemoteKey } from '../apps/app';

const ROWS = ['1234567890', 'abcdefghij', 'klmnopqrst', 'uvwxyz-:/'];

interface Place {
  readonly row: number;
  readonly column: number;
}

function placeOf(character: string): Place {
  const row = ROWS.findIndex((keys) => keys.includes(character));
  const column = ROWS[row]?.indexOf(character);
  if (column === undefined) {
    throw new Error(`the address keyboard of the TV has no "${character}" above its last row`);
  }
  return { row, column };
}

function steps(distance: number, forward: RemoteKey, back: RemoteKey): RemoteKey[] {
  return Array.from({ length: Math.abs(distance) }, () => (distance > 0 ? forward : back));
}

/** The remote keys that type `address` on the TV's own keyboard from its first key. */
export function addressKeys(address: string): RemoteKey[] {
  const places = [...address].map(placeOf);
  return places.flatMap(({ row, column }, index): RemoteKey[] => {
    const from = places[index - 1] ?? { row: 0, column: 0 };
    return [
      ...steps(row - from.row, 'Down', 'Up'),
      ...steps(column - from.column, 'Right', 'Left'),
      'Enter',
    ];
  });
}

/** The keys from the last character of `address` to the Connect button, under the right half of the keyboard. */
export function connectKeys(address: string): RemoteKey[] {
  const { row, column } = placeOf(address.slice(-1));
  return [
    ...steps(Math.max(0, 9 - column), 'Right', 'Left'),
    ...steps(ROWS.length - row, 'Down', 'Up'),
    'Enter',
  ];
}
