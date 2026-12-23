import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dist } from './dist.fixture';
import { dedupeAssets } from './shared-assets';

describe('an asset both tiers emitted', () => {
  it('is kept once, and both files of the older tier point at the copy that stays', () => {
    const { dir, read } = dist({
      'assets/intro-1.mp4': 'video',
      'legacy/assets/intro-1.mp4': 'video',
      'legacy/index.js': 'play("./legacy/assets/intro-1.mp4");again("./legacy/assets/intro-1.mp4")',
      'legacy/style.css': '.a{background:url(./assets/intro-1.mp4)}',
    });

    const saved = dedupeAssets(dir, 'legacy');

    expect(saved).toBe(5);
    expect(existsSync(join(dir, 'legacy/assets/intro-1.mp4'))).toBe(false);
    expect(existsSync(join(dir, 'assets/intro-1.mp4'))).toBe(true);
    expect(read('legacy/index.js')).toBe(
      'play("./assets/intro-1.mp4");again("./assets/intro-1.mp4")',
    );
    expect(read('legacy/style.css')).toBe('.a{background:url(../assets/intro-1.mp4)}');
  });

  it.each([
    ['of another length', 'longer video'],
    ['of the same length', 'other'],
  ])('is kept twice when the copies differ: %s', (_how, modern) => {
    const { dir } = dist({
      'assets/intro-1.mp4': modern,
      'legacy/assets/intro-1.mp4': 'video',
    });

    const saved = dedupeAssets(dir, 'legacy');

    expect(saved).toBe(0);
    expect(existsSync(join(dir, 'legacy/assets/intro-1.mp4'))).toBe(true);
  });
});

describe('a tier with nothing to share', () => {
  it('keeps an asset only it has, and its bundle as it was', () => {
    const { dir, read } = dist({
      'assets/a.png': 'a',
      'legacy/assets/b.png': 'b',
      'legacy/index.js': 'show("./legacy/assets/b.png")',
    });

    const saved = dedupeAssets(dir, 'legacy');

    expect(saved).toBe(0);
    expect(read('legacy/index.js')).toBe('show("./legacy/assets/b.png")');
  });

  it.each<Record<string, string>>([{ 'assets/a.png': 'a' }, { 'legacy/assets/a.png': 'a' }, {}])(
    'saves nothing when a tier emitted no asset: %j',
    (files) => {
      expect(dedupeAssets(dist(files).dir, 'legacy')).toBe(0);
    },
  );

  it('saves an asset even when the tier has no bundle to point elsewhere', () => {
    const { dir } = dist({ 'assets/a.png': 'a', 'legacy/assets/a.png': 'a' });

    expect(dedupeAssets(dir, 'legacy')).toBe(1);
  });
});
