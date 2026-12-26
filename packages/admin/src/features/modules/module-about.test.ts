import { describe, expect, it } from 'vitest';
import { aboutOf } from '#admin/features/modules/module-about';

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
