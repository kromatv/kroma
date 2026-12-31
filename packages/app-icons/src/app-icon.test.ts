import { describe, expect, it, vi } from 'vitest';

vi.mock('expo', () => ({ requireOptionalNativeModule: () => null }));

const { canChangeAppIcon, readAppIcon, showAppIcon } = await import('./app-icon.ts');

describe('an app with no way to change its icon', () => {
  it('offers no other icon', () => {
    expect(canChangeAppIcon).toBe(false);
  });

  it('shows the icon of the install, whatever is asked', async () => {
    await expect(showAppIcon('grumpy')).resolves.toBeUndefined();

    expect(await readAppIcon()).toBe('original');
  });
});
