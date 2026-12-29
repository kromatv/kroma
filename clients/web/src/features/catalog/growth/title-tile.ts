import type { AnchorRect } from '@kromatv/ui/kit';

const CONTROL = 'a[href], button, [role="link"], [role="button"]';
const LEAST = 64;

/** The picture of a title in a row, and where it stands in the window, in px. */
export interface TitleTile {
  src: string;
  box: AnchorRect;
}

function pictureOf(image: HTMLImageElement): TitleTile {
  const { left, top, width, height } = image.getBoundingClientRect();
  return { src: image.currentSrc || image.src, box: { left, top, width, height } };
}

const areaOf = ({ box }: TitleTile) => box.width * box.height;

function tileIn(control: Element): TitleTile | null {
  const [largest] = [...control.querySelectorAll('img')]
    .map(pictureOf)
    .sort((a, b) => areaOf(b) - areaOf(a));
  return largest && largest.box.height >= LEAST ? largest : null;
}

/** The picture in the control that was pressed, null when it has none large enough to follow. */
export function pressedTile(target: EventTarget | null): TitleTile | null {
  const control = target instanceof Element ? target.closest(CONTROL) : null;
  return control && tileIn(control);
}

const inView = ({ box }: TitleTile) =>
  box.top < innerHeight &&
  box.top + box.height > 0 &&
  box.left < innerWidth &&
  box.left + box.width > 0;

const between = (a: AnchorRect, b: AnchorRect) => Math.hypot(a.left - b.left, a.top - b.top);

/** The tile that leads to `path` nearest to where it `last` stood, null when none is in view. A tile
 *  that is no link cannot be found again: it is where it was. */
export function tileOf(path: string, last: TitleTile): TitleTile | null {
  const links = [...document.links].filter(({ pathname }) => pathname === path);
  if (links.length === 0) {
    return last;
  }
  const [nearest] = links
    .flatMap((link) => tileIn(link) ?? [])
    .filter(inView)
    .sort((a, b) => between(a.box, last.box) - between(b.box, last.box));
  return nearest ?? null;
}
