import { describe, expect, it } from 'vitest';
import {
  clearOf,
  cornerSpot,
  FACE_CORNERS,
  faceRow,
  faceSize,
  nearestCorner,
  nextCorner,
} from '#app/features/together/room/face-corner';

const STAGE = { width: 1000, height: 600 };
const ROW = { width: 200, height: 90 };
const CLEAR = { top: 40, bottom: 70, side: 20 };

describe('how wide a face is', () => {
  it('takes a small part of the shorter side of the picture', () => {
    expect(faceSize({ width: 1000, height: 600 })).toBe(90);
    expect(faceSize({ width: 600, height: 1000 })).toBe(90);
  });

  it('stays large enough to know who it is, and small enough for the film', () => {
    expect(faceSize({ width: 320, height: 180 })).toBe(56);
    expect(faceSize({ width: 3840, height: 2160 })).toBe(104);
  });
});

describe('the row of faces', () => {
  it.each([
    [0, 0],
    [1, 90],
    [4, 390],
  ])('is as long as its %i faces and the space between them', (count, width) => {
    expect(faceRow(count, 90)).toEqual({ width, height: 90 });
  });
});

describe('what the faces leave free', () => {
  it.each([
    ['a large screen', { width: 1280, height: 720 }, { top: 24, bottom: 24, side: 32 }],
    ['a phone on its side', { width: 844, height: 390 }, { top: 14, bottom: 14, side: 19 }],
    [
      'the picture of a phone held up',
      { width: 390, height: 219 },
      { top: 12, bottom: 12, side: 16 },
    ],
  ])('is a little at every edge of %s while the controls are hidden', (_where, stage, free) => {
    expect(clearOf({ top: 0, bottom: 0 }, stage)).toEqual(free);
  });

  it('is what the controls cover while they show', () => {
    const covered = { top: 96, bottom: 240 };

    expect(clearOf(covered, { width: 1280, height: 720 })).toEqual({ ...covered, side: 32 });
  });
});

describe('the corners of the picture', () => {
  it.each([
    ['topLeft', { x: 20, y: 40 }],
    ['topRight', { x: 780, y: 40 }],
    ['bottomRight', { x: 780, y: 440 }],
    ['bottomLeft', { x: 20, y: 440 }],
  ] as const)('stand clear of the bars at the %s', (corner, spot) => {
    expect(cornerSpot(corner, { stage: STAGE, row: ROW, clear: CLEAR })).toEqual(spot);
  });

  it.each([
    [{ x: 399, y: 254 }, 'topLeft'],
    [{ x: 400, y: 254 }, 'topRight'],
    [{ x: 400, y: 255 }, 'bottomRight'],
    [{ x: 399, y: 255 }, 'bottomLeft'],
  ] as const)('take the faces dropped nearest to them, at %o', (at, corner) => {
    expect(nearestCorner(at, STAGE, ROW)).toBe(corner);
  });

  it('follow one another clockwise', () => {
    expect(FACE_CORNERS.map(nextCorner)).toEqual([
      'topRight',
      'bottomRight',
      'bottomLeft',
      'topLeft',
    ]);
  });
});
