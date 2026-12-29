import type { AnchorRect } from '@kromatv/ui/kit';

/** Has `element` stand at `box` in the window. */
export function standAt(element: Element, { left, top, width, height }: AnchorRect): void {
  element.getBoundingClientRect = () => new DOMRect(left, top, width, height);
}

interface Tile {
  /** Where a press on it leads. A tile with none is a button. */
  path?: string;
  /** Its pictures, by their file. */
  pictures: Record<string, AnchorRect>;
}

/** A tile on the page, the way a row draws one. */
export function tile({ path, pictures }: Readonly<Tile>): HTMLElement {
  const control = document.createElement(path ? 'a' : 'button');
  if (path) {
    control.setAttribute('href', path);
  }
  Object.entries(pictures).forEach(([src, box]) => {
    const picture = document.createElement('img');
    picture.src = src;
    standAt(picture, box);
    control.append(picture);
  });
  document.body.append(control);
  return control;
}

export const POSTER: AnchorRect = { left: 300, top: 440, width: 160, height: 240 };
