import { describe, expect, it } from 'vitest';
import { played, SCENES, sceneAt } from './reel.ts';

describe('sceneAt', () => {
  it('names the film on screen, from its first frame', () => {
    expect(sceneAt(0).id).toBe('spring');
    expect(sceneAt(6.9).id).toBe('spring');
    expect(sceneAt(6.917).id).toBe('sprite-fright');
    expect(sceneAt(99).id).toBe('charge');
  });

  it('stays on the first film before the start', () => {
    expect(sceneAt(-1).id).toBe('spring');
  });
});

describe('SCENES', () => {
  it('leaves no gap between two films', () => {
    for (const [at, scene] of SCENES.entries()) {
      const before = SCENES[at - 1];
      expect(scene.from).toBeCloseTo(before ? before.from + before.span : 0, 3);
    }
  });
});

describe('played', () => {
  it('goes from nothing to all of a scene and stops there', () => {
    const scene = { from: 10, span: 4 };

    expect(played(scene, 3)).toBe(0);
    expect(played(scene, 11)).toBe(0.25);
    expect(played(scene, 30)).toBe(1);
  });
});
