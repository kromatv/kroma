import { expect, it, vi } from 'vitest';

const performed = vi.hoisted(() => vi.fn());

vi.mock('expo-haptics', () => ({
  AndroidHaptics: { Long_Press: 'long-press' },
  performAndroidHapticsAsync: performed,
}));

const { buzz } = await import('./buzz');

it('gives the buzz of a long press, and none on a phone that cannot', async () => {
  performed.mockRejectedValue(new Error('no motor'));

  buzz();
  await Promise.resolve();

  expect(performed).toHaveBeenCalledExactlyOnceWith('long-press');
});
