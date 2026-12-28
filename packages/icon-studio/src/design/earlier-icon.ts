import { drawingOf } from './drawing';
import { angleOf } from './ground';
import { CANVAS, FIRST_DESIGN, Ground, IconDesign, type Stop } from './icon-design';
import { attributesIn, element } from './markup';

const GROUND = /<rect width="512" height="512" fill="([^"]+)"\s*\/>/;
const GRADIENT = /<(linear|radial)Gradient\b([^>]*)>(.*?)<\/\1Gradient>/gs;
const STOP = /<stop\b[^>]*>/g;
const GLOSS = /<rect width="512" height="512" fill="url\([^)]*\)"\s*\/>$/;
const PLACED =
  /^<g transform="translate\(([\d.-]+) ([\d.-]+)\) scale\(([\d.]+)\)"([^>]*)>(.*)<\/g>$/s;
const GRID = 24;
const BRIGHTEST_GLOSS = 0.55;

type Glyph = Pick<IconDesign, 'glyph' | 'ink' | 'size' | 'x' | 'y'>;

const stopsIn = (markup: string): Stop[] =>
  [...markup.matchAll(STOP)].map(([tag]) => {
    const read = attributesIn(tag);
    return { ink: read['stop-color']?.toUpperCase() ?? '', at: Number(read.offset) };
  });

function gradientIn(svg: string, id: string): unknown {
  const found = [...svg.matchAll(GRADIENT)].find(
    ([gradient]) => attributesIn(gradient.slice(0, gradient.indexOf('>'))).id === id,
  );
  const [, kind, tag = '', inside = ''] = found ?? [];
  const { x1, y1, x2, y2, cx, cy, r } = attributesIn(tag);
  const stops = stopsIn(inside);
  if (kind === 'linear') {
    const [from, to] = [
      { x1: Number(x1), y1: Number(y1) },
      { x2: Number(x2), y2: Number(y2) },
    ];
    return { kind, stops, angle: angleOf({ ...from, ...to }) };
  }
  return { kind, stops, x: Number(cx), y: Number(cy), reach: Number(r) };
}

function groundIn(svg: string, fill: string): Ground | null {
  const id = /^url\(#([^)]+)\)$/.exec(fill)?.[1];
  const read = id ? gradientIn(svg, id) : { kind: 'plain', ink: fill.toUpperCase() };
  return Ground.safeParse(read).data ?? null;
}

const HEX = /^#[\da-f]{6}$/i;

function inkIn(tag: string): { ink: string; paint: Record<string, string> } {
  const { color, fill, stroke, ...rest } = attributesIn(tag);
  const ink = [color, fill, stroke].find((paint) => HEX.test(paint ?? '')) ?? FIRST_DESIGN.ink;
  const follows = Object.entries({ fill, stroke, ...rest }).flatMap(([name, value]) =>
    value === undefined ? [] : [[name, value === ink ? 'currentColor' : value]],
  );
  return { ink: ink.toUpperCase(), paint: Object.fromEntries(follows) };
}

function placedGlyph(markup: string): Glyph | null {
  const [, x, y, scale, tag = '', inside = ''] = PLACED.exec(markup) ?? [];
  if (inside === '') {
    return null;
  }
  const { ink, paint } = inkIn(tag);
  const side = GRID * Number(scale);
  const offCentre = (start: string | undefined) =>
    Math.round(Number(start) + (side - CANVAS) / 2) + 0;
  const body = Object.keys(paint).length > 0 ? element('g', paint, inside) : inside;
  return {
    glyph: { kind: 'drawing', name: 'icon.svg', body, box: [0, 0, GRID, GRID] },
    ink,
    size: Number((side / CANVAS).toFixed(3)),
    x: offCentre(x),
    y: offCentre(y),
  };
}

const wholeCanvas = (markup: string): Glyph => ({
  glyph: drawingOf(`<svg viewBox="0 0 ${CANVAS} ${CANVAS}">${markup}</svg>`, 'icon.svg'),
  ink: FIRST_DESIGN.ink,
  size: 1,
  x: 0,
  y: 0,
});

function glossIn(svg: string): number {
  const opacity = /stop-opacity="([\d.]+)"/.exec(svg)?.[1] ?? '0';
  return Math.min(1, Math.round((Number(opacity) / BRIGHTEST_GLOSS) * 100) / 100);
}

/** The design of an icon drawn as KROMA's modules were before the studio: a
 *  square of colour, a glyph on it and, sometimes, a gloss. `null` for one that
 *  starts with no such square. */
export function readEarlierIcon(svg: string): IconDesign | null {
  const square = GROUND.exec(svg);
  const ground = groundIn(svg, square?.[1] ?? '');
  if (!square || !ground) {
    return null;
  }
  const after = svg.slice(square.index + square[0].length, svg.lastIndexOf('</svg>')).trim();
  const markup = after.replace(GLOSS, '').trim();
  const gloss = GLOSS.test(after) ? glossIn(svg) : 0;
  const glyph = placedGlyph(markup) ?? wholeCanvas(markup);
  return IconDesign.safeParse({ ...FIRST_DESIGN, ...glyph, ground, gloss, shadow: 0 }).data ?? null;
}
