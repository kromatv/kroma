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

  it('sends a comet from each of them, in its own colour', () => {
    const modules = ['tv.kroma.import.emby', 'tv.kroma.import.plex'].map(made);

    const { container } = render(<Import modules={modules} />);

    const ways = [...container.querySelectorAll('.import-way')];
    const comets = [...container.querySelectorAll<HTMLElement>('.import-comet')];
    expect(ways.map((way) => way.getAttribute('stroke'))).toEqual(['#5fbf8f', '#f4b642']);
    expect(comets.map(({ style }) => style.color)).toEqual([
      'rgb(95, 191, 143)',
      'rgb(244, 182, 66)',
    ]);
  });
});
