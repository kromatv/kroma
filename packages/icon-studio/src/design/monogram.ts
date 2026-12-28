import type { Drawing, LetterWeight } from './icon-design';
import { CAPITAL, OUTLINES } from './letters.gen';
import { element } from './markup';

const SIDE = 1000;

/** Letters as a drawing: outlines, so they look the same where the face is not
 *  installed. A monogram sits in a square, as tall as its capitals. */
export function monogram(text: string, weight: LetterWeight): Omit<Drawing, 'kind' | 'name'> {
  const face = OUTLINES[weight] ?? {};
  let along = 0;
  const outlines = Array.from(text, (character) => {
    const [width, d] = face[character] ?? [0, ''];
    const drawn = element('path', { transform: `translate(${along} 0)`, d });
    along += width;
    return drawn;
  });
  const side = Math.max(along, SIDE);
  return {
    body: element('g', { fill: 'currentColor' }, outlines.join('')),
    box: [(along - side) / 2, -(CAPITAL + side) / 2, side, side],
  };
}
