const MOST = 6;

/** How many columns `count` figures take so every line holds as many as the
 *  others, give or take one, up to six to a line. */
export function statColumns(count: number): number {
  if (count <= 0) {
    return 1;
  }
  return Math.ceil(count / Math.ceil(count / MOST));
}
