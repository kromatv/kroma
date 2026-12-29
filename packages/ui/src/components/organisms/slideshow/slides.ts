/** One slide on the line they all stand on: its place there, which only grows as the
 *  slideshow turns, and which of the `count` it shows. */
export interface Slide {
  place: number;
  index: number;
}

/** The slide in view, out of `count`, and the slides drawn: its two neighbours with it at rest,
 *  and those it came past while it turns. */
export interface Stand extends Slide {
  count: number;
  drawn: readonly Slide[];
}

const wrapped = (index: number, count: number) => ((index % count) + count) % count;

function turnOf(from: number, to: number, count: number): number {
  if (from === count - 1 && to === 0) {
    return 1;
  }
  return from === 0 && to === count - 1 ? -1 : Math.sign(to - from);
}

/** At rest on a slide, one drawn on each side of it for a finger to pull in. */
export function atRest({ place, index }: Slide, count: number): Stand {
  const around = count > 1 ? [-1, 0, 1] : [0];
  const drawn = around.map((by) => ({ place: place + by, index: wrapped(index + by, count) }));
  return { place, index, count, drawn };
}

const drawnAs = ({ drawn }: Stand) =>
  drawn.map(({ place, index }) => `${place}:${index}`).join(' ');

/** `stand` once nothing moves, which is `stand` itself where that draws the same slides. */
export function settled(stand: Stand): Stand {
  const rest = atRest(stand, stand.count);
  return drawnAs(rest) === drawnAs(stand) ? stand : rest;
}

function goneTo({ count, drawn }: Stand, slide: Slide): Stand {
  const others = drawn.filter(({ place }) => place !== slide.place);
  return {
    ...slide,
    count,
    drawn: [...others, slide].sort((one, other) => one.place - other.place),
  };
}

/** On its way to the slide `index`: one place on, or one back, however far it is. */
export function turnedTo(stand: Stand, index: number): Stand {
  return goneTo(stand, { place: stand.place + turnOf(stand.index, index, stand.count), index });
}

/** Let go by a finger at `place`, next to where it stood. */
export function movedTo(stand: Stand, place: number): Stand {
  return goneTo(stand, { place, index: wrapped(stand.index + place - stand.place, stand.count) });
}
