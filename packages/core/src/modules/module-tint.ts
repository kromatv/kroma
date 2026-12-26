import { linearOf, luminance } from '../ambient';

/** Two inks a module's icon is painted with, dark enough for white text. */
export interface ModuleTint {
  from: string;
  to: string;
}

const DATA_SVG = /^data:image\/svg\+xml;base64,(.+)$/;
const PAINT = /(?:stop-color|fill)=["'](#[\da-f]{6})["']/gi;
const NEUTRAL: ModuleTint = { from: '#2A2A33', to: '#1C1C22' };
const DARKEST_WHITE = 0.8;
const READABLE = 0.1;
const STEP = 0.97;

const channelsOf = (hex: string) =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

function lightOf(hex: string): number {
  const [r = 0, g = 0, b = 0] = channelsOf(hex).map(linearOf);
  return luminance([r, g, b]);
}

function deepened(hex: string): string {
  let ink = hex;
  while (lightOf(ink) > READABLE) {
    const darker = channelsOf(ink).map((c) => Math.floor(c * STEP));
    ink = `#${darker.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
  }
  return ink;
}

function svgOf(icon: string): string {
  const encoded = DATA_SVG.exec(icon)?.[1];
  try {
    return encoded ? atob(encoded) : '';
  } catch {
    return '';
  }
}

/** The colours of a module's `icon`, read from the drawing its catalog row
 *  carries, for a ground its name can stand on in white. A picture that is not
 *  a drawing, or has no colour, gives a neutral one. */
export function moduleTint(icon: string | null | undefined): ModuleTint {
  const inks = [...svgOf(icon ?? '').matchAll(PAINT)].map((paint) => paint[1] ?? '');
  const [from, to] = inks.filter((ink) => lightOf(ink) < DARKEST_WHITE);
  return from ? { from: deepened(from), to: deepened(to ?? from) } : NEUTRAL;
}

/** `tint` as the ramp a kit `Veil` draws. */
export const tintRamp = ({ from, to }: ModuleTint): string =>
  `linear-gradient(135deg, ${from} 0%, ${to} 100%)`;
