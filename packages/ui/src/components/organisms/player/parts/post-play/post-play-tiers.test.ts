import { expect, it } from 'vitest';
import { tierOf } from './post-play-tiers';

it('types the end screen for three metres on a stage as wide as a television', () => {
  expect(tierOf(1600)).toMatchObject({ title: 'bannerTv', button: 'tv', gutter: 80 });
  expect(tierOf(1599)).toMatchObject({ title: 'h1', button: 'lg', gutter: 56 });
});
