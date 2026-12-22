// @vitest-environment jsdom
import { KromaApiError } from '@kromatv/client';
import type { DiscoverType } from '@kromatv/client/discovery';
import { Sidebar } from '@kromatv/ui/kit';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { discoverFilm } from './requests.fixture';
import { serve, showPage } from './requests-stage.fixture';
import { TrendingBrowse } from './trending.component';

const FILM = discoverFilm();
const SHOW = discoverFilm({ kind: 'show', tmdbId: 7, title: 'Silo' });
const DOWN = new KromaApiError(502, 'GET /discover/trending failed (502)', {
  error: 'TMDB is down',
});

const browse = (type: DiscoverType, entries = [FILM, SHOW]) =>
  showPage(
    <Sidebar.Root>
      <TrendingBrowse state={{ loading: false, error: null, entries }} type={type} />
    </Sidebar.Root>,
  );

const headings = () => screen.queryAllByRole('heading').map((node) => node.textContent);

const hrefs = () =>
  screen.getAllByRole('link', { name: 'See all' }).map((link) => link.getAttribute('href'));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('what is trending', () => {
  it('draws a rail of films and one of shows, each with a way to all of them', async () => {
    serve({});

    await browse('all');

    expect(headings()).toEqual(['Trending movies', 'Trending shows']);
    expect(hrefs()).toEqual(['/trending/movie', '/trending/tv']);
    expect(screen.getByRole('link', { name: 'Silo' })).toBeTruthy();
  });

  it.each([
    { type: 'movie', rails: ['Trending movies'] },
    { type: 'tv', rails: ['Trending shows'] },
  ] as const)('keeps to the kind picked: $type', async ({ type, rails }) => {
    serve({});

    await browse(type);

    expect(headings()).toEqual(rails);
  });

  it('leaves out a rail with nothing on it', async () => {
    serve({});

    await browse('all', [SHOW]);

    expect(headings()).toEqual(['Trending shows']);
  });

  it('names the page while it loads', async () => {
    serve({});

    await showPage(
      <TrendingBrowse state={{ loading: true, error: null, entries: [] }} type="all" />,
    );

    expect(headings()).toEqual(['Trending this week']);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('says why it cannot be read', async () => {
    serve({});

    await showPage(
      <TrendingBrowse state={{ loading: false, error: DOWN, entries: [] }} type="all" />,
    );

    expect(screen.getByText('TMDB is down')).toBeTruthy();
  });

  it('keeps the rails it has when a later read fails', async () => {
    serve({});

    await showPage(
      <Sidebar.Root>
        <TrendingBrowse state={{ loading: false, error: DOWN, entries: [SHOW] }} type="all" />
      </Sidebar.Root>,
    );

    expect(headings()).toEqual(['Trending shows']);
    expect(screen.queryByText('TMDB is down')).toBeNull();
  });
});
