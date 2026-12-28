import { CANVAS, type IconDesign } from './icon-design';
import { element } from './markup';
import { GLYPH_ID } from './parts';

const SHADOW = 'kroma-shadow';
const GLOSS = 'kroma-gloss';
const GRAIN = 'kroma-grain';

/** A part of the drawing and what it defines, both empty when it is off. */
export interface Layer {
  defs: string;
  drawn: string;
}

const OFF: Layer = { defs: '', drawn: '' };
const WHOLE = { width: CANVAS, height: CANVAS };
const EVERYWHERE = { filterUnits: 'userSpaceOnUse', x: 0, y: 0, ...WHOLE };

/** A soft shadow under the glyph. Where filters are not drawn, the glyph's copy
 *  lies exactly under it and nothing shows. */
export function shadowOf({ shadow }: IconDesign): Layer {
  if (shadow === 0) {
    return OFF;
  }
  const blur = element('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: 6 + shadow * 14 });
  const drop = element('feOffset', { dy: 6 + shadow * 14 });
  return {
    defs: element('filter', { id: SHADOW, ...EVERYWHERE }, blur + drop),
    drawn: element('use', {
      href: `#${GLYPH_ID}`,
      filter: `url(#${SHADOW})`,
      opacity: 0.15 + shadow * 0.55,
    }),
  };
}

const light = (offset: number, opacity: number) =>
  element('stop', { offset, 'stop-color': '#FFFFFF', 'stop-opacity': opacity });

/** Light from the top left corner, over the glyph. */
export function glossOf({ gloss }: IconDesign): Layer {
  if (gloss === 0) {
    return OFF;
  }
  const stops = light(0, 0.55 * gloss) + light(0.55, 0.12 * gloss) + light(1, 0);
  return {
    defs: element('radialGradient', { id: GLOSS, cx: 0.28, cy: 0.22, r: 0.85 }, stops),
    drawn: element('rect', { ...WHOLE, fill: `url(#${GLOSS})` }),
  };
}

/** Film grain over everything. Its square has no fill, so nothing shows where
 *  filters are not drawn. */
export function grainOf({ grain, grainSize }: IconDesign): Layer {
  if (grain === 0) {
    return OFF;
  }
  const noise = element('feTurbulence', {
    type: 'fractalNoise',
    baseFrequency: 0.65 / grainSize,
    numOctaves: 3,
    stitchTiles: 'stitch',
  });
  const grey = element('feColorMatrix', { type: 'saturate', values: 0 });
  return {
    defs: element('filter', { id: GRAIN, ...EVERYWHERE }, noise + grey),
    drawn: element('rect', {
      ...WHOLE,
      fill: 'none',
      filter: `url(#${GRAIN})`,
      opacity: grain * 0.5,
      style: 'mix-blend-mode:overlay',
    }),
  };
}
