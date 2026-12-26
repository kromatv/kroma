import { expect, it } from 'vitest';
import { fetchFlagSvg, flagSvgNow } from './flag-svg';

it('holds every flag from the start, and nothing for a code with none', async () => {
  const [known, unknown] = await Promise.all(['CH', 'ZZ'].map(fetchFlagSvg));

  expect(known).toMatch(/^<svg[\s>]/);
  expect([known, unknown]).toEqual([flagSvgNow('CH'), undefined]);
});
