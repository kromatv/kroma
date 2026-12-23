import { decimal, formatBytes, type Language } from '@kromatv/ui/intl';

function positive(figure: number | undefined): number | null {
  return figure !== undefined && figure > 0 ? figure : null;
}

/** A bit rate, undefined for none: the overlay leaves a figure out instead of
 * showing a hollow one. `Mb/s` and `kb/s` are SI symbols, the same in every
 * language; only the decimal separator moves. */
export function bitRate(kbps: number | undefined, language: Language): string | undefined {
  const rate = positive(kbps);
  if (rate === null) {
    return undefined;
  }
  return rate >= 1000 ? `${decimal(language, rate / 1000, 2)} Mb/s` : `${Math.round(rate)} kb/s`;
}

/** A weight, undefined for none, as {@link bitRate} does. */
export function weight(bytes: number | undefined, language: Language): string | undefined {
  const size = positive(bytes);
  return size === null ? undefined : formatBytes(language, size);
}

/** A picture's or a window's size, undefined while either side is unknown. */
export function dimensions(width: number, height: number): string | undefined {
  return width && height ? `${width}×${height}` : undefined;
}
