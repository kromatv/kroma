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
  return Number.parseFloat(style.opacity);
}

// A container that only places its children paints nothing: taken for chrome, it would cut the
// hole around empty air. A shadow lies outside the box, so a box with nothing else is clear.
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

function isPlacedInside(el: Element, leaf: Element): boolean {
  return leaf !== el && (isPlaced(leaf) || isPlacedInside(el, leaf.parentElement ?? el));
}

// The controls hang in full-stage containers: one box around the top bar and the seek bar would
// hide the whole picture.
const onlyHoldsLayers = (el: Element, leaves: readonly Element[]): boolean =>
  leaves.every((leaf) => isPlacedInside(el, leaf));

/** The chrome is a handful of absolutely-positioned layers beside the stage; the cue
 * band is inside the stage and unmounts with its cue. Enumerating their painted leaves
 * is a whole-subtree walk, so it is run on a DOM change and not on the frame loop,
 * which only re-reads what it is left holding. */
export function chromeLayers(root: Element, stage: Element): Layer[] {
  const layers: Layer[] = [];
  for (const el of root.querySelectorAll('*')) {
    const taken = stage.contains(el) || layers.some((layer) => layer.root.contains(el));
    if (!taken && isPlaced(el)) {
      const leaves = paints(el) ? [el, ...painted(el)] : painted(el);
      layers.push(...(onlyHoldsLayers(el, leaves) ? [] : [{ root: el, leaves }]));
    }
  }
  return layers;
}

const shownOpacity = (el: Element): number =>
  opacityOf(el) * (el.parentElement ? shownOpacity(el.parentElement) : 1);

const isVisible = (el: Element): boolean => shownOpacity(el) > VISIBLE_OPACITY;

/** The boxes painted over the picture right now: each layer that has not faded
 * out, by itself or with what holds it, then the cue. */
export function coversOver(layers: readonly Layer[]): Box[] {
  const cue = document.getElementById(PLAYER_SUBTITLE_ID);
  return [
    ...layers.filter(({ root }) => isVisible(root)).map(({ leaves }) => leaves),
    ...(cue && isVisible(cue) ? [painted(cue)] : []),
  ].flatMap((leaves) => union(leaves.map(boxOf)) ?? []);
}
