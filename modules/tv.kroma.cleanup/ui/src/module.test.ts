import { describe, expect, it } from 'vitest';
import cleanupModule from './module';

describe('cleanupModule', () => {
  it('links its page in the media section, for an admin alone', () => {
    expect(cleanupModule.id).toBe('tv.kroma.cleanup');
    expect(cleanupModule.navItems).toEqual([
      {
        label: 'nav.cleanup',
        icon: 'recycle',
        section: 'media',
        to: '/admin/cleanup',
        requires: 'settings.manage',
      },
    ]);
  });
});
