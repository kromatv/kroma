import { describe, expect, it } from 'vitest';
import { pageHref } from './page-href';

describe('pageHref', () => {
  it('mounts admin-section pages under /admin', () => {
    for (const section of [
      'management',
      'media',
      'acquisition',
      'system',
      'maintenance',
      'admin',
    ]) {
      expect(pageHref(section, 'thing')).toBe('/admin/thing');
    }
  });

  it('mounts every other section under the app root', () => {
    expect(pageHref('library', 'browse')).toBe('/browse');
  });

  it('strips leading slashes from the path', () => {
    expect(pageHref('library', '///deep/path')).toBe('/deep/path');
    expect(pageHref('system', '/settings')).toBe('/admin/settings');
  });
});
