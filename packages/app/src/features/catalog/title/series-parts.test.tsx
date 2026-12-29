import { mediaItem } from '@kromatv/client/test';
import { sizedBy, windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { drawInShell } from '../home/home-shell.fixture';
import { EpisodeNow } from './episode-now.component';
import { PeopleRail } from './people-rail.component';

const PHONE = 390;
const WIDE = 1440;
const pilot = mediaItem('s1e1', {
  kind: 'episode',
  season: 1,
  episode: 1,
  episodeTitle: 'Chapter 1',
  durationMs: 3_600_000,
});

beforeAll(() => sizedBy(() => ({ width: WIDE, height: 400 })));

beforeEach(() => {
  windowWidth(PHONE);
});

describe('the episode a series goes on with', () => {
  it.each([
    [0, 'Play, Season 1, episode 1, Chapter 1', 'Up next · Season 1, episode 1'],
    [0.4, 'Resume, Season 1, episode 1, Chapter 1', 'Continue watching · Season 1, episode 1'],
  ])('leads to the player and says which one it is, with %d of it seen', (share, name, line) => {
    drawInShell(<EpisodeNow episode={pilot} share={share} />);

    expect(screen.getByRole('link', { name }).getAttribute('href')).toBe('/watch/s1e1');
    expect(screen.getByText(line)).toBeTruthy();
    expect(screen.queryAllByRole('progressbar')).toHaveLength(share > 0 ? 1 : 0);
  });
});

describe('the people of a series', () => {
  it.each([PHONE, WIDE])('lead to their own pages at %i px', (width) => {
    windowWidth(width);
    const cast = [
      { name: 'Diego Luna', character: 'Cassian', profileUrl: '/luna.jpg', tmdbId: 8688 },
      { name: 'Kyle Soller' },
    ];

    drawInShell(<PeopleRail cast={cast} crew={[]} />);

    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/person/8688',
      '/person/Kyle Soller',
    ]);
  });

  it('are not there when nobody is credited', () => {
    drawInShell(<PeopleRail cast={null} crew={null} />);

    expect(screen.queryByRole('heading')).toBeNull();
  });
});
