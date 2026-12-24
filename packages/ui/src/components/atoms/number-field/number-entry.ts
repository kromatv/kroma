export interface NumberBounds {
  min?: number;
  max?: number;
}

/** The number typed in `text`, or none for an empty or unfinished entry. */
export function readNumber(text: string): number | undefined {
  const trimmed = text.trim();
  const typed = Number(trimmed);
  return trimmed === '' || Number.isNaN(typed) ? undefined : typed;
}

export function clampTo(n: number, { min = -Infinity, max = Infinity }: NumberBounds): number {
  return Math.min(max, Math.max(min, n));
}

/** `n` rounded to the decimal places `step` has: `0.7 + 0.1` is `0.7999...`. */
export function snapTo(n: number, step: number): number {
  const decimals = (String(step).split('.')[1] ?? '').length;
  return Number(n.toFixed(decimals));
}
