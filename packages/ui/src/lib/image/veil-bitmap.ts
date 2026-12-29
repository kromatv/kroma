import { webDocument } from '#ui/lib/dom/dom';
import { parseRamps, type Ramp } from './veil-ramps';

const WIDTH = 96;
const HEIGHT = 54;
const MARGIN = 1.5;
const INNER = { width: WIDTH - 2 * MARGIN, height: HEIGHT - 2 * MARGIN };
const drawn = new Map<string, string | null>();

function fillOf(g: CanvasRenderingContext2D, { angle, stops }: Ramp): CanvasGradient {
  const rad = (angle * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const half = (Math.abs(INNER.width * dx) + Math.abs(INNER.height * dy)) / 2;
  const fill = g.createLinearGradient(
    WIDTH / 2 - dx * half,
    HEIGHT / 2 - dy * half,
    WIDTH / 2 + dx * half,
    HEIGHT / 2 + dy * half,
  );
  for (const [i, stop] of stops.entries()) {
    fill.addColorStop(stop.at ?? i / (stops.length - 1), stop.color);
  }
  return fill;
}

function draw(doc: Document, ramps: readonly Ramp[]): string | null {
  const canvas = doc.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext('2d');
  if (!g) {
    return null;
  }
  for (const ramp of [...ramps].reverse()) {
    g.fillStyle = fillOf(g, ramp);
    g.fillRect(0, 0, WIDTH, HEIGHT);
  }
  return canvas.toDataURL('image/png');
}

function drawnRamps(css: string): string | null {
  const doc = webDocument();
  const ramps = parseRamps(css);
  if (!doc || !ramps) {
    return null;
  }
  try {
    return draw(doc, ramps);
  } catch {
    return null;
  }
}

/** The ramp drawn once into a small PNG, as a data URL, or null where there is
 *  no canvas to draw it with or the ramp is not one this can draw. The ramp ends
 *  a little inside the PNG: stretched past a box, it is whole at the box's edges. */
export function veilBitmap(css: string): string | null {
  const known = drawn.get(css);
  if (known !== undefined) {
    return known;
  }
  const url = drawnRamps(css);
  drawn.set(css, url);
  return url;
}
