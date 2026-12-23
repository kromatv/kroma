const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
const MIRRORED: Record<string, number> = { ...STEPS, ArrowRight: -1, ArrowLeft: 1 };

export interface TabKey {
  key: string;
  /** Whether the page reads from right to left. */
  isMirrored: boolean;
}

/** The choice an arrow key leads to from the one that is on, around the ends. */
export function tabAfter<T extends string>(
  ids: readonly T[],
  value: T,
  { key, isMirrored }: TabKey,
): T | undefined {
  const step = (isMirrored ? MIRRORED : STEPS)[key];
  return step ? ids[(ids.indexOf(value) + step + ids.length) % ids.length] : undefined;
}
