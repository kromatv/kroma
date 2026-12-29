// CSS `object-position` for React Native, whose <Image> only centres a picture.

/** A CSS position string (`'50% 28%'`, `'50%'`, `'center top'`) as fractions. */
export function parsePosition(value: string): { x: number; y: number } {
  const parts = value.trim().split(/\s+/);
  const x = axis(parts[0], 0.5);
  const y = axis(parts[1], 0.5);
  return { x, y };
}

const KEYWORDS: Record<string, number> = { left: 0, top: 0, center: 0.5, right: 1, bottom: 1 };

function axis(token: string | undefined, fallback: number): number {
  if (token === undefined) {
    return fallback;
  }
  const keyword = KEYWORDS[token];
  if (keyword !== undefined) {
    return keyword;
  }
  const pct = /^(-?[\d.]+)%$/.exec(token);
  if (!pct?.[1]) {
    return fallback;
  }
  const n = Number.parseFloat(pct[1]);
  return Number.isFinite(n) ? n / 100 : fallback;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Area {
  width: number;
  height: number;
}

interface Place {
  /** `cover` fills the box and `contain` stays whole in it. */
  fit: 'cover' | 'contain';
  position: { x: number; y: number };
}

/**
 * The rectangle to draw `source` at in `box`, mirroring `object-fit` + `object-position`. Null when
 * either size is not known yet, which callers treat as a plain centred picture.
 */
export function fittedRect(
  box: Area | null,
  source: Area | null,
  { fit, position }: Place,
): Rect | null {
  if (!box || !source || box.width <= 0 || box.height <= 0) {
    return null;
  }
  if (source.width <= 0 || source.height <= 0) {
    return null;
  }

  const reach = fit === 'cover' ? Math.max : Math.min;
  const scale = reach(box.width / source.width, box.height / source.height);
  const width = source.width * scale;
  const height = source.height * scale;
  return {
    left: noNegZero(-(width - box.width) * position.x),
    top: noNegZero(-(height - box.height) * position.y),
    width,
    height,
  };
}

/** The rectangle to draw `source` at so it covers `box` with its focal point at `position`. */
export const coverRect = (box: Area | null, source: Area | null, position: Place['position']) =>
  fittedRect(box, source, { fit: 'cover', position });

// -0 lays out fine but fails equality checks.
const noNegZero = (n: number) => (n === 0 ? 0 : n);
