import type { ShownPictures } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { picturePlaces } from './picture-places';

const picture = (y: number) => ({ x: 480, y, width: 960, height: 54, png: `at ${y}` });

const shown = (...pictures: ShownPictures['pictures']): ShownPictures => ({
  from: 0,
  screen: [1920, 1080],
  ratio: 16 / 9,
  pictures,
});

const TV = { width: 960, height: 540 };
const tops = ({ around, pictures }: ReturnType<typeof picturePlaces>) =>
  pictures.map(({ top }) => around.top + top);

describe('picturePlaces', () => {
  it('puts a picture where the disc had it, at the size of the player', () => {
    const { around, pictures } = picturePlaces(shown(picture(972)), TV, 0);

    expect(around).toEqual({ start: 240, top: 486, width: 480, height: 27 });
    expect(pictures).toEqual([
      { id: '480:972', png: 'at 972', start: 0, top: 0, width: 480, height: 27 },
    ]);
  });

  it('keeps the shape of the frame in the middle of a player of another shape', () => {
    const upright = picturePlaces(shown(picture(972)), { width: 480, height: 540 }, 0);
    const wide = picturePlaces(shown(picture(972)), { width: 1200, height: 540 }, 0);

    expect(upright.around).toEqual({ start: 120, top: 378, width: 240, height: 13.5 });
    expect(wide.around).toEqual({ start: 360, top: 486, width: 480, height: 27 });
  });

  it('spreads a frame whose pixels are not square over the shape it is shown in', () => {
    const dvd: ShownPictures = { ...shown(picture(500)), screen: [1440, 576] };

    const { around } = picturePlaces(dvd, TV, 0);

    expect([around.start, around.width]).toEqual([320, 640]);
  });

  it('lifts the lines at the foot above the controls, together, and leaves the rest', () => {
    const three = shown(picture(20), picture(900), picture(972));

    const placed = tops(picturePlaces(three, TV, 100));

    expect(placed).toEqual([10, 377, 413]);
  });

  it('leaves a line where it is when the controls do not reach it', () => {
    expect(tops(picturePlaces(shown(picture(700)), TV, 100))).toEqual([350]);
  });
});
