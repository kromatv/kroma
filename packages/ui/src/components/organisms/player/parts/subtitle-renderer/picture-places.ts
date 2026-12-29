import type { ShownPictures } from '@kromatv/client/media';

interface Size {
  width: number;
  height: number;
}

/** A box within another, in its pixels. */
export interface Place extends Size {
  start: number;
  top: number;
}

interface PlacedPicture extends Place {
  /** Tells it from the others on screen with it. */
  id: string;
  png: string;
}

/** Pictures laid over a film: the box around them all, and each within it. */
export interface PicturePlaces {
  around: Place;
  pictures: PlacedPicture[];
}

const bottomOf = ({ top, height }: Place): number => top + height;
const endOf = ({ start, width }: Place): number => start + width;

function frameIn(box: Size, ratio: number): Place {
  const width = Math.min(box.width, box.height * ratio);
  const height = width / ratio;
  return { start: (box.width - width) / 2, top: (box.height - height) / 2, width, height };
}

function onFrame({ screen: [wide, high], pictures }: ShownPictures, frame: Place): PlacedPicture[] {
  const [across, down] = [frame.width / wide, frame.height / high];
  return pictures.map(({ x, y, width, height, png }) => ({
    id: `${x}:${y}`,
    png,
    start: frame.start + x * across,
    top: frame.top + y * down,
    width: width * across,
    height: height * down,
  }));
}

function movedFrom(
  origin: Pick<Place, 'start' | 'top'>,
  { id, png, start, top, width, height }: PlacedPicture,
): PlacedPicture {
  return { id, png, start: start - origin.start, top: top - origin.top, width, height };
}

// Those in the lower half go up together, so that two lines keep their distance.
function clearOf(places: PlacedPicture[], floor: number, middle: number): PlacedPicture[] {
  const isLow = (place: Place) => place.top + place.height / 2 > middle;
  const lift = Math.max(0, ...places.filter(isLow).map((place) => bottomOf(place) - floor));
  return places.map((place) => (isLow(place) ? movedFrom({ start: 0, top: lift }, place) : place));
}

function boxAround(places: Place[]): Place {
  const start = Math.min(...places.map((place) => place.start));
  const top = Math.min(...places.map((place) => place.top));
  return {
    start,
    top,
    width: Math.max(...places.map(endOf)) - start,
    height: Math.max(...places.map(bottomOf)) - top,
  };
}

/** Where the pictures of a disc go on a player of the size `box`: on the largest
 * frame of their own shape it holds, above the `clearance` its controls take. */
export function picturePlaces(shown: ShownPictures, box: Size, clearance: number): PicturePlaces {
  const placed = onFrame(shown, frameIn(box, shown.ratio));
  const clear = clearOf(placed, box.height - clearance, box.height / 2);
  const around = boxAround(clear);
  return { around, pictures: clear.map((place) => movedFrom(around, place)) };
}
