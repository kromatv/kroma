import { PLAYER_SUBTITLE_ID } from '@kromatv/ui';
import { type Box, union } from './hole-shape';

const VISIBLE_OPACITY = 0.02;

/** Where an element is, in window pixels. */
export function boxOf(el: Element): Box {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}

function opacityOf(el: Element): number {
  const style = getComputedStyle(el);
  if (style.visibility === 'hidden' || style.display === 'none') {
    return 0;
  }
  return Number.parseFloat(style.opacity || '1');
}

// What a pixel of chrome actually comes from: a fill, an edge, or a glyph. A
// container that only positions its children paints nothing and must not be
// treated as chrome, or the hole would be cut around empty air.
// A shadow lies outside the element's box, so a box with nothing but a shadow
// (the mask around the shrunk picture) is clear where its rect says it is.
function paints(el: Element): boolean {
  const style = getComputedStyle(el);
  return (
    style.backgroundImage !== 'none' ||
    !/^(rgba?\(0, 0, 0, 0\)|transparent)$/.test(style.backgroundColor) ||
    Number.parseFloat(style.borderTopWidth) + Number.parseFloat(style.borderLeftWidth) > 0 ||
    [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
  );
}

const painted = (el: Element): Element[] => [...el.querySelectorAll('*')].filter(paints);

export interface Layer {
  root: Element;
  leaves: Element[];
}

const isPlaced = (el: Element): boolean => /^(absolute|fixed)$/.test(getComputedStyle(el).position);

/** The chrome is a handful of absolutely-positioned layers beside the stage, each
 * fading as a whole; the cue band is inside the stage and unmounts with its cue.
 * Enumerating their painted leaves is a whole-subtree walk, so it is run on a DOM
 * change and not on the frame loop, which only re-reads what it is left holding. */
export function chromeLayers(root: Element, stage: Element): Layer[] {
  const layers: Layer[] = [];
  for (const el of root.querySelectorAll('*')) {
    const taken = stage.contains(el) || layers.some((layer) => layer.root.contains(el));
    if (!taken && isPlaced(el)) {
      const leaves = paints(el) ? [el, ...painted(el)] : painted(el);
      layers.push(...(leaves.length > 0 ? [{ root: el, leaves }] : []));
    }
  }
  return layers;
}

const isVisible = (el: Element): boolean => opacityOf(el) > VISIBLE_OPACITY;

/** The boxes painted over the picture right now: each layer that has not faded
 * out, then the cue. */
export function coversOver(layers: readonly Layer[]): Box[] {
  const cue = document.getElementById(PLAYER_SUBTITLE_ID);
  return [
    ...layers.filter(({ root }) => isVisible(root)).map(({ leaves }) => leaves),
    ...(cue && isVisible(cue) ? [painted(cue)] : []),
  ].flatMap((leaves) => union(leaves.map(boxOf)) ?? []);
}
