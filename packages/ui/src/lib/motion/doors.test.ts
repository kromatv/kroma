import { describe, expect, it } from 'vitest';
import {
  boxWithin,
  type Corner,
  CORNER_LIP,
  cornerOf,
  type Doors,
  doorsOver,
  type RoundBox,
  roundnessAt,
} from './doors';

const STAGE = { width: 1920, height: 1080 };
const PAGE = { left: 0, top: 0, ...STAGE };
const POSTER: RoundBox = { left: 600, top: 300, width: 240, height: 360, radius: 16 };
const BAND: RoundBox = { left: 64, top: 200, width: 1792, height: 540, radius: 16 };

function seenThrough({ near, far }: Doors) {
  return {
    left: near.x,
    top: near.y,
    width: far.x + STAGE.width,
    height: far.y + STAGE.height,
  };
}

function pictureOf({ near, far, picture }: Doors) {
  return {
    middle: {
      x: near.x + far.x + picture.x + STAGE.width / 2,
      y: near.y + far.y + picture.y + STAGE.height / 2,
    },
    width: STAGE.width * picture.scale,
    height: STAGE.height * picture.scale,
  };
}

describe('the doors over a box', () => {
  it.each([
    ['a poster', POSTER],
    ['a band', BAND],
  ])('leave exactly %s open', (_, box) => {
    const { radius: _radius, ...place } = box;

    expect(seenThrough(doorsOver(box, STAGE))).toEqual(place);
  });

  it.each([
    ['a poster', POSTER],
    ['a band', BAND],
  ])('put the picture over the middle of %s, and cover it', (_, box) => {
    const picture = pictureOf(doorsOver(box, STAGE));

    expect(picture.middle).toEqual({
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
    });
    expect(picture.width).toBeGreaterThanOrEqual(box.width);
    expect(picture.height).toBeGreaterThanOrEqual(box.height);
  });

  it('leave the whole picture in its own place once they are open', () => {
    const doors = doorsOver(PAGE, STAGE);

    expect(seenThrough(doors)).toEqual(PAGE);
    expect(pictureOf(doors)).toEqual({ middle: { x: 960, y: 540 }, ...STAGE });
  });
});

describe('the corners of a box that grows', () => {
  it('grow with it', () => {
    expect(roundnessAt(BAND, STAGE)).toBe(32);
  });

  it('stay corners when the box is very small', () => {
    expect(roundnessAt({ ...POSTER, height: 90 }, STAGE)).toBe(64);
  });

  it.each<[string, Corner, { x: number; y: number }]>([
    ['the first', { across: -1, down: -1 }, { x: 600, y: 300 }],
    ['the last', { across: 1, down: 1 }, { x: 840, y: 660 }],
  ])('stand on %s corner of the box, a hair past it', (_, corner, edge) => {
    const side = 50;
    const scale = 0.5;

    const { x, y } = cornerOf(corner, POSTER, { size: STAGE, side, scale });

    const outer = (side / 2) * scale;
    const lip = CORNER_LIP * scale;
    expect(STAGE.width / 2 + x + corner.across * outer).toBeCloseTo(edge.x + corner.across * lip);
    expect(STAGE.height / 2 + y + corner.down * outer).toBeCloseTo(edge.y + corner.down * lip);
  });
});

describe('a box within a view', () => {
  it('is told in the px of a view that is drawn smaller than it is laid out', () => {
    const home = { left: 100, top: 50, width: 960, height: 540 };

    const box = boxWithin({ left: 400, top: 200, width: 120, height: 180 }, home, 1920);

    expect(box).toEqual({ left: 600, top: 300, width: 240, height: 360 });
  });
});
