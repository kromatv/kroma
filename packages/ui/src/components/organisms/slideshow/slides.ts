/** One slide on the line they all stand on: its place there, which only grows as the
 *  slideshow turns, and which of the `count` it shows. */
export interface Slide {
  place: number;
  index: number;
}

/** The slide in view, and the one it was turned from. */
export interface Stand extends Slide {
  from: Slide | null;
}

const wrapped = (index: number, count: number) => ((index % count) + count) % count;

function turnOf(from: number, to: number, count: number): number {
  if (from === count - 1 && to === 0) {
    return 1;
  }
  return from === 0 && to === count - 1 ? -1 : Math.sign(to - from);
}

/** Turned to the slide `index`: one place on, or one back, however far it is. */
export function turnedTo(stand: Stand, index: number, count: number): Stand {
  const { place, index: was } = stand;
  return { place: place + turnOf(was, index, count), index, from: { place, index: was } };
}

/** Let go by a finger at `place`, next to where it stood. */
export function movedTo(stand: Stand, place: number, count: number): Stand {
  const index = wrapped(stand.index + place - stand.place, count);
  return { place, index, from: { place: stand.place, index: stand.index } };
}

/** The slides to draw: the one in view and its two neighbours, the slide it was turned from keeping its place. */
export function slidesAround({ place, index, from }: Stand, count: number): Slide[] {
  const around = count > 1 ? [-1, 0, 1] : [0];
  return around.map((by) =>
    from?.place === place + by ? from : { place: place + by, index: wrapped(index + by, count) },
  );
}
