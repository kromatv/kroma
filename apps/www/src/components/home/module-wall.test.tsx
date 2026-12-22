// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { SiteModule } from '#site/lib/modules';
import { Import } from './import.component';
import { ModuleWall } from './module-wall.component';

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

const turns = (list: Element | undefined) =>
  [...(list?.children ?? [])].map((tile) => /rotateY\((.*?)\)/.exec(tile.outerHTML)?.[1]);

afterEach(cleanup);

describe('ModuleWall', () => {
  it('puts every module on one of three rows', () => {
    render(<ModuleWall modules={['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(made)} />);

    expect(screen.getAllByRole('list').map(({ children }) => children.length)).toEqual([3, 3, 1]);
    expect(screen.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
      'f',
      'g',
    ]);
  });

  it('turns the ends of a row towards the middle', () => {
    render(<ModuleWall modules={['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map(made)} />);

    expect(turns(screen.getAllByRole('list')[0])).toEqual(['10deg', '0deg', '-10deg']);
  });
});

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
