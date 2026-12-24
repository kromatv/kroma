import { isImageReady } from '#ui/lib/image/image-ready';

/** Says where an `<img>` stands in its reveal; `styles/motion.ts` paints each
 *  state. */
export const REVEAL = 'data-kroma-reveal';

const UNIT = '[data-kroma-fade-unit]';
const WAIT = 'data-kroma-wait';
const ART_IN = 'data-kroma-art-in';

const unitOf = (img: HTMLImageElement) => img.closest<HTMLElement>(UNIT);

function hold(unit: HTMLElement | null): void {
  unit?.setAttribute(WAIT, '');
  unit?.parentElement?.removeAttribute(ART_IN);
}

function show(unit: HTMLElement | null): void {
  unit?.removeAttribute(WAIT);
  unit?.parentElement?.setAttribute(ART_IN, '');
}

function letGo(unit: HTMLElement | null): void {
  unit?.removeAttribute(WAIT);
  unit?.parentElement?.removeAttribute(ART_IN);
}

const isDecoded = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;

/** Holds the image, and the unit it fades with, until its bytes land; answers
 *  what lets the unit go. One that has them already is shown without a fade,
 *  and `onShown` says so. */
export function awaitReveal(
  img: HTMLImageElement,
  src: string,
  onShown: () => void,
): (() => void) | undefined {
  const unit = unitOf(img);
  if (img.getAttribute(REVEAL) === 'in') {
    show(unit);
    return undefined;
  }
  if (isDecoded(img) || isImageReady(src)) {
    img.setAttribute(REVEAL, 'shown');
    show(unit);
    onShown();
    return undefined;
  }
  hold(unit);
  return () => letGo(unit);
}

/** Fades in an image whose bytes just landed, unless it is shown already. */
export function reveal(img: HTMLImageElement): void {
  if (img.getAttribute(REVEAL) !== 'shown') {
    img.setAttribute(REVEAL, 'in');
    show(unitOf(img));
  }
}
