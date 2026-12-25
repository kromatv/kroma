// `expo-notifications` throws at import when the binary lacks its native module.

import { describe, expect, it } from 'vitest';

describe('reaching expo-notifications where it is not', () => {
  it('imports without throwing', async () => {
    await expect(import('./native')).resolves.toBeDefined();
  });

  it('answers null, which every caller reads as "push is unavailable here"', async () => {
    const { push } = await import('./native');
    expect(push()).toBeNull();
  });

  it('gives the same answer every time, without retrying the require', async () => {
    const { push } = await import('./native');
    expect(push()).toBe(push());
  });
});
