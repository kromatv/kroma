import type { TextRole, Tokens } from '../template/schema';

/** How the web interpreter paints one widget. */
export type Paint = {
  tokens: Tokens;
  vibrant: boolean;
  font: string;
  imageUrl: (source: string) => string;
  open: (href: string) => void;
};

export const ROLE_INK: Record<TextRole, string> = {
  heading: 'textMuted',
  title: 'text',
  subtitle: 'textMuted',
  detail: 'textDim',
};

function alphaOf(color: string): number {
  const rgba = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(color);
  if (rgba?.[1]) {
    return Number(rgba[1]);
  }
  const hex = /^#[\da-f]{6}([\da-f]{2})$/i.exec(color);
  return hex?.[1] ? Number.parseInt(hex[1], 16) / 255 : 1;
}

/** A colour token's value; on the Lock Screen, white at the token's own alpha,
 * the way the system's vibrant rendering keeps a hierarchy of inks. */
export function ink(name: string, paint: Paint): string | undefined {
  const value = paint.tokens.colors[name];
  if (value === undefined || !paint.vibrant) {
    return value;
  }
  return `rgba(255, 255, 255, ${alphaOf(value)})`;
}

/** `#rrggbb` at an alpha, for the stops of a gradient. */
export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
