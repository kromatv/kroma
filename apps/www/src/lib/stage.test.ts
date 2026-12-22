import { describe, expect, it } from 'vitest';
import { type StageMatch, stageOf } from './stage.ts';

const DARK = { 'data-theme': 'dark', className: 'stage' };
const root: StageMatch = { staticData: {}, status: 'success' };
const page = (over: Partial<StageMatch> = {}): StageMatch => ({ ...root, ...over });

describe('stageOf', () => {
  it('leaves a page on the ground the reader chose', () => {
    expect(stageOf([root, page()])).toBeUndefined();
  });

  it('is dark where the route or a route above it asks for it', () => {
    expect(stageOf([root, page({ staticData: { stage: true } })])).toEqual(DARK);
    expect(stageOf([root, page({ staticData: { stage: true } }), page()])).toEqual(DARK);
  });

  it('is dark for an address that leads nowhere', () => {
    expect(stageOf([root])).toEqual(DARK);
    expect(stageOf([root, page({ status: 'notFound' })])).toEqual(DARK);
  });
});
