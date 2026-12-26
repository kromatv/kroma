import { describe, expect, it } from 'vitest';
import { aboutOf, issuesUrl, licenseUrl } from '#admin/features/modules/module-about';

describe('aboutOf', () => {
  it('goes by the installed manifest, and by the catalog for what it leaves out', () => {
    const held = { author: 'KROMA', license: 'MIT' };
    const listed = {
      author: 'Someone',
      license: 'AGPL-3.0-or-later',
      repository: 'https://github.com/kromatv/kroma',
      homepage: 'https://kroma.tv',
      category: 'playback',
    };

    const about = aboutOf(held, listed);

    expect(about).toEqual({ ...listed, author: 'KROMA', license: 'MIT' });
  });

  it('says nothing of a module nobody knows', () => {
    const about = aboutOf(undefined, undefined);

    expect(Object.values(about).filter(Boolean)).toEqual([]);
  });
});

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
