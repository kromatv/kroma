import { describe, expect, it } from 'vitest';
import { WHOLE_FRAME } from './frame';
import { letterboxed, paintFrame } from './frame.fixture';
import { findPicture, type PictureWatch, settlePicture } from './letterbox';

const GREY = [120, 120, 120] as const;

describe('findPicture', () => {
  it('finds the picture between bars burned into a scope film', () => {
    const picture = findPicture(letterboxed(9, GREY));

    expect(picture).toEqual({ x: 0, y: 9 / 72, w: 1, h: 54 / 72 });
  });

  it('places the edge inside the line a bar half covers', () => {
    const frame = paintFrame(64, 72, (_x, y) => {
      if (y === 9 || y === 62) {
        return [60, 60, 60];
      }
      return y < 9 || y > 62 ? [0, 0, 0] : GREY;
    });

    expect(findPicture(frame)?.y).toBeCloseTo(9.5 / 72);
  });

  it('finds the picture between pillars', () => {
    const frame = paintFrame(64, 72, (x) => (x < 8 || x >= 56 ? [0, 0, 0] : GREY));

    expect(findPicture(frame)).toEqual({ x: 8 / 64, y: 0, w: 48 / 64, h: 1 });
  });

  it('takes the smaller bar when one side has a subtitle in it', () => {
    const frame = paintFrame(64, 72, (x, y) => {
      if ((y === 66 || y === 67) && x > 20 && x < 40) {
        return [230, 230, 230];
      }
      return y < 9 || y >= 63 ? [0, 0, 0] : GREY;
    });

    expect(findPicture(frame)?.y).toBeCloseTo(4 / 72);
  });

  it('reads a dark line with one lit pixel as picture', () => {
    const frame = paintFrame(64, 72, (x, y) => (y < 9 && x !== 30 ? [0, 0, 0] : GREY));

    expect(findPicture(frame)).toEqual(WHOLE_FRAME);
  });

  it('ignores a single black line', () => {
    expect(findPicture(letterboxed(1, GREY))).toEqual(WHOLE_FRAME);
  });

  it('never takes more than a fifth from a side', () => {
    expect(findPicture(letterboxed(30, GREY))?.y).toBeCloseTo(14 / 72);
  });

  it('cannot tell on a black frame', () => {
    expect(findPicture(letterboxed(0, [0, 0, 0]))).toBeNull();
  });
});

describe('settlePicture', () => {
  const fresh: PictureWatch = { picture: WHOLE_FRAME, candidate: null, since: 0 };
  const scope = { x: 0, y: 0.125, w: 1, h: 0.75 };

  it('waits before believing bars that grow', () => {
    const first = settlePicture(fresh, scope, 0);
    const second = settlePicture(first, scope, 2000);

    expect(second.picture).toEqual(WHOLE_FRAME);
  });

  it('believes bars that held for three seconds', () => {
    const first = settlePicture(fresh, scope, 0);
    const settled = settlePicture(first, scope, 3000);

    expect(settled.picture).toEqual(scope);
  });

  it('starts the wait again when the bars change', () => {
    const first = settlePicture(fresh, scope, 0);
    const moved = settlePicture(first, { ...scope, y: 0.1, h: 0.8 }, 2000);
    const later = settlePicture(moved, { ...scope, y: 0.1, h: 0.8 }, 4000);

    expect(later.picture).toEqual(WHOLE_FRAME);
  });

  it('believes bars that shrink at once', () => {
    const settled: PictureWatch = { picture: scope, candidate: null, since: 0 };

    const next = settlePicture(settled, WHOLE_FRAME, 10);

    expect(next.picture).toEqual(WHOLE_FRAME);
  });

  it('keeps what it had through a dark frame', () => {
    const settled: PictureWatch = { picture: scope, candidate: null, since: 0 };

    expect(settlePicture(settled, null, 10)).toBe(settled);
  });
});
