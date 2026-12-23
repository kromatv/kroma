import { describe, expect, it } from 'vitest';
import type { StageCard } from '../../lib/stage-card';
import { boxAt, stageBoxes } from './stage-boxes';

const WHOLE = { position: 'absolute', inset: 0 } as const;

const CARD: StageCard = {
  scale: 0.5,
  origin: 0.25,
  shift: 0,
  rect: { x: 0.125, y: 0.25, w: 0.5, h: 0.5 },
  picture: { x: 0, y: 0.125, width: 1, height: 0.75 },
};
const PICTURE_BOX = {
  position: 'absolute',
  overflow: 'hidden',
  start: '0%',
  top: '12.5%',
  width: '100%',
  height: '75%',
};

describe('boxAt', () => {
  it('writes fractions of the stage as percentages of it', () => {
    expect(boxAt({ x: 0.125, y: 0.25, width: 0.5, height: 0.75 })).toEqual({
      start: '12.5%',
      top: '25%',
      width: '50%',
      height: '75%',
    });
  });
});

describe('stageBoxes', () => {
  it('hugs the film with the picture and keeps the captions on the whole stage', () => {
    expect(stageBoxes(CARD, null, WHOLE)).toEqual({ picture: PICTURE_BOX, content: WHOLE });
  });

  it('moves the captions onto the picture while the stage is on the card', () => {
    expect(stageBoxes(CARD, 'transform', WHOLE)).toEqual({
      picture: PICTURE_BOX,
      content: PICTURE_BOX,
    });
  });

  it('puts the box of a hardware plane on the card and scales the captions to it', () => {
    expect(stageBoxes(CARD, 'plane', WHOLE)).toEqual({
      picture: {
        position: 'absolute',
        overflow: 'hidden',
        start: '12.5%',
        top: '25%',
        width: '50%',
        height: '50%',
      },
      content: {
        ...PICTURE_BOX,
        transformOrigin: '25% 50%',
        transform: [{ scale: 0.5 }],
      },
    });
  });

  it('fills the stage with a picture whose shape is not known yet', () => {
    const unknown = { ...CARD, picture: null };

    expect(stageBoxes(unknown, null, WHOLE)).toEqual({ picture: WHOLE, content: WHOLE });
    expect(stageBoxes(unknown, 'transform', WHOLE).content).toBe(WHOLE);
  });
});
