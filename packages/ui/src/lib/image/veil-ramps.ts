export interface Stop {
  color: string;
  at: number | null;
}

export interface Ramp {
  angle: number;
  stops: Stop[];
}

const DOWNWARDS = 180;

const SIDES: Record<string, number> = {
  'to top': 0,
  'to right': 90,
  'to bottom': DOWNWARDS,
  'to left': 270,
};

function splitTop(css: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < css.length; i += 1) {
    const c = css[i];
    if (c === '(') {
      depth += 1;
    } else if (c === ')') {
      depth -= 1;
    } else if (c === ',' && depth === 0) {
      parts.push(css.slice(from, i).trim());
      from = i + 1;
    }
  }
  parts.push(css.slice(from).trim());
  return parts.filter(Boolean);
}

function stopOf(part: string): Stop {
  const at = /\s(-?[\d.]+)%$/.exec(part);
  return at
    ? { color: part.slice(0, at.index).trim(), at: Number(at[1]) / 100 }
    : { color: part, at: null };
}

const isLengthStop = ({ color }: Stop) => /\d(px|em|rem)$/.test(color);

function angleOf(head: string): number | undefined {
  const degrees = /^(-?[\d.]+)deg$/.exec(head)?.[1];
  return degrees === undefined ? SIDES[head] : Number(degrees);
}

function rampOf(layer: string): Ramp | null {
  const body = /^linear-gradient\((.*)\)$/.exec(layer)?.[1] ?? '';
  const [head = '', ...rest] = splitTop(body);
  const angle = angleOf(head);
  const stops = (angle === undefined ? [head, ...rest] : rest).map(stopOf);
  if (stops.length < 2 || stops.some(isLengthStop)) {
    return null;
  }
  return { angle: angle ?? DOWNWARDS, stops };
}

/** The `linear-gradient(...)` list a veil is written as, or null for anything
 *  else (a radial gradient, a length stop), which the caller paints as CSS. */
export function parseRamps(css: string): Ramp[] | null {
  const ramps: Ramp[] = [];
  for (const layer of splitTop(css)) {
    const ramp = rampOf(layer);
    if (!ramp) {
      return null;
    }
    ramps.push(ramp);
  }
  return ramps.length > 0 ? ramps : null;
}
