import { expect, it } from 'vitest';
import { tierOf } from './post-play-tiers';

it('types the end screen of a television for three metres, at any width', () => {
  const far = { title: 'bannerTv', overview: 'bodyTv', button: 'tv', gutter: 80 };

  expect(tierOf({ stageWidth: 1920, tv: true })).toMatchObject(far);
  expect(tierOf({ stageWidth: 1280, tv: true })).toMatchObject(far);
});

it('types it for a desk everywhere else, with a larger title on a wide window', () => {
  const near = { overview: 'body', button: 'lg' };

  expect(tierOf({ stageWidth: 1600, tv: false })).toMatchObject({ ...near, title: 'bannerTv' });
  expect(tierOf({ stageWidth: 1599, tv: false })).toMatchObject({ ...near, title: 'h1' });
});
