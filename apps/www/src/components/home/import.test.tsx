// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { SiteModule } from '#site/lib/modules';
import { Import } from './import.component';

const made = (id: string): SiteModule => ({
  id,
  name: id,
  version: '1.0.0',
  description: null,
  words: {},
  icon: `${id}.svg`,
  library: false,
  answers: [],
  needs: [],
  dependencies: [],
});

afterEach(cleanup);

describe('Import', () => {
  it('shows the servers a household can move from, and only those', () => {
    const modules = ['tv.kroma.import.plex', 'tv.kroma.vpn', 'tv.kroma.import.emby'].map(made);

    const { container } = render(<Import modules={modules} />);

    expect([...container.querySelectorAll('img')].map((icon) => icon.getAttribute('src'))).toEqual([
      'tv.kroma.import.plex.svg',
      'tv.kroma.import.emby.svg',
    ]);
  });
});
