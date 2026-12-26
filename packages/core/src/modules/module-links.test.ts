import { describe, expect, it } from 'vitest';
import { issuesUrl, licenseUrl } from './module-links';

describe('licenseUrl', () => {
  it('leads to the text of a licence named by its SPDX id', () => {
    expect(licenseUrl('AGPL-3.0-or-later')).toBe(
      'https://spdx.org/licenses/AGPL-3.0-or-later.html',
    );
  });

  it('leads nowhere for an expression', () => {
    expect(licenseUrl('MIT OR Apache-2.0')).toBeNull();
  });
});

describe('issuesUrl', () => {
  it.each([
    'https://github.com/kromatv/kroma',
    'https://github.com/kromatv/kroma.git',
    'https://github.com/kromatv/kroma/tree/main/modules/tv.kroma.vpn',
  ])('leads to the issues of %s', (repository) => {
    expect(issuesUrl(repository)).toBe('https://github.com/kromatv/kroma/issues');
  });

  it.each(['https://codeberg.org/someone/notes', 'https://github.com/kromatv'])(
    'leads nowhere for %s',
    (repository) => {
      expect(issuesUrl(repository)).toBeNull();
    },
  );
});
