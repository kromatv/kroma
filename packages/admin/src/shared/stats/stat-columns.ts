/** The width class a console page is laid out for: a phone, or anything wider. */
export type SizeClass = 'compact' | 'regular';

const MOST: Readonly<Record<SizeClass, number>> = { compact: 3, regular: 6 };

/** How many columns `count` figures take so every line holds as many as the
 *  others, give or take one: a line of up to six where there is room, and up
 *  to three on a phone, so four make two pairs rather than three and one. */
export function statColumns(count: number, size: SizeClass): number {
  if (count <= 0) {
    return 1;
  }
  const lines = Math.ceil(count / MOST[size]);
  return Math.ceil(count / lines);
}
