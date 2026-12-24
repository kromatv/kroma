import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { SCENES } from './reel';
import { reelLight } from './reel-light';

const lightAt = (seconds: number) => reelLight(seconds, new Color()).getHexString();

describe('reelLight', () => {
  it('goes from one colour of the reel to the next', () => {
    const [before, half, after] = [0.7, 0.8, 0.9].map((at) => reelLight(at, new Color()));

    expect(before?.getHexString()).toBe('47454a');
    expect(after?.getHexString()).toBe('444348');
    expect(half?.r).toBeCloseTo(((before?.r ?? 0) + (after?.r ?? 0)) / 2, 5);
  });

  it('lasts as long as the reel, and keeps its last colour', () => {
    const { from, span } = SCENES.at(-1) ?? expect.unreachable('the reel is empty');
    const end = from + span;

    expect(lightAt(end - 0.3)).not.toBe(lightAt(end));
    expect(lightAt(end + 9)).toBe(lightAt(end));
  });

  it('starts with its first colour', () => {
    expect(lightAt(0)).toBe('4b494c');
  });
});
