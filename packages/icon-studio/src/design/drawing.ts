import { ICON_MAX_BYTES, isStillSvg } from '@kromatv/registry';
import { Drawing } from './icon-design';
import { attributesIn, element } from './markup';

const ROOT = /<svg\b([^>]*)>(.*)<\/svg>/is;
const UNSEEN = /<!--.*?(?:-->|$)|<(title|desc|metadata)\b[^>]*(?:\/>|>.*?<\/\1>)/gis;
const NUMBER = /-?\d*\.?\d+/g;
const PLACE = new Set(['x', 'y', 'width', 'height', 'viewBox', 'id', 'class', 'version']);

type Box = Drawing['box'];

const numbersIn = (text = '') => (text.match(NUMBER) ?? []).map(Number);

const boxIn = (numbers: number[]): Box | undefined => Drawing.shape.box.safeParse(numbers).data;

const boxOf = ({ viewBox, width, height }: ReturnType<typeof attributesIn>): Box =>
  boxIn(numbersIn(viewBox)) ??
  boxIn([0, 0, ...numbersIn(width), ...numbersIn(height)]) ?? [0, 0, 24, 24];

const painting = (attributes: ReturnType<typeof attributesIn>) =>
  Object.fromEntries(
    Object.entries(attributes).flatMap(([name, value]) =>
      value === undefined || PLACE.has(name) || name.startsWith('xmlns') ? [] : [[name, value]],
    ),
  );

function withoutUnseen(markup: string): string {
  let seen = markup;
  let before = '';
  while (seen !== before) {
    before = seen;
    seen = seen.replaceAll(UNSEEN, '');
  }
  return seen.trim();
}

/** The drawing in an SVG file called `name`. Throws the reason in words when it
 *  cannot go in an icon. */
export function drawingOf(svg: string, name: string): Drawing {
  if (svg.length > ICON_MAX_BYTES) {
    throw new Error(`${name} is over ${ICON_MAX_BYTES / 1024} KB: simplify the drawing first`);
  }
  const [, attributes = '', inside = ''] = ROOT.exec(svg) ?? [];
  const seen = withoutUnseen(inside);
  if (seen === '') {
    throw new Error(`${name} is not an SVG drawing`);
  }
  if (!isStillSvg(element('svg', {}, seen))) {
    throw new Error(`${name} runs a script or loads a picture: an icon only draws`);
  }
  const root = attributesIn(attributes);
  const paint = painting(root);
  const body = Object.keys(paint).length > 0 ? element('g', paint, seen) : seen;
  return { kind: 'drawing', name, body, box: boxOf(root) };
}
