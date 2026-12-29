/** `items` cut in groups of `size`, in their order, the last one as long as what is left. */
export const groupsOf = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, at) =>
    items.slice(at * size, (at + 1) * size),
  );

/** `items` in groups of `size` with no hole at the end: a last group that is not full is left out,
 *  unless it is the only one. */
export const wholeGroupsOf = <T>(items: readonly T[], size: number): T[][] =>
  groupsOf(items, size).filter((group, at) => at === 0 || group.length === size);
