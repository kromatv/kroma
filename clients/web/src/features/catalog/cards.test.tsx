// @vitest-environment jsdom

import { MediaCard, Show } from '@kromatv/client/media';
import { screen } from '@testing-library/react';
import { expect, describe, it } from 'vitest';
import { MoviePoster, SectionPoster, ShowPoster } from '#web/features/catalog/cards.component';
import {
  filmCard,
  metadataOf,
  serveCatalog,
  showCard,
  showInCatalog,
} from '#web/features/catalog/catalog-stage.fixture';
import { press } from '#web/shared/lib/providers/page-stage.fixture';

async function pressWhenShown(name: RegExp) {
  await screen.findAllByRole('button', { name });
  await press(name);
}

const drawn = (alt: string) => screen.getByAltText(alt).getAttribute('src');

const linkOf = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

const show = (over: object = {}) => Show.parse({ ...showCard('Dark'), ...over });

const episode = (over: object = {}) =>
  MediaCard.parse({ ...filmCard('Pilot'), kind: 'episode', showId: 'dark', ...over });

describe('MoviePoster', () => {
  it('leads to the film’s page', async () => {
    serveCatalog();

    await showInCatalog(<MoviePoster item={filmCard('Dune')} />);

    expect(linkOf('Dune')).toBe('/movies/Dune');
    expect(screen.getByText('Movie')).toBeTruthy();
  });

  it('says nothing under a poster asked for bare', async () => {
    serveCatalog();

    await showInCatalog(<MoviePoster item={filmCard('Dune')} caption={false} />);

    expect(screen.queryByText('Movie')).toBeNull();
  });

  it('puts the film on the list, and marks it watched', async () => {
    const asked = serveCatalog({ 'GET /watched': ['Dune'] });
    await showInCatalog(<MoviePoster item={filmCard('Dune')} />);

    await press('Add to my list');
    await press('Mark as unwatched');

    expect(asked).toHaveBeenCalledWith('PUT /my-list/Dune', undefined);
    expect(asked).toHaveBeenCalledWith('DELETE /watched/Dune', undefined);
  });
});

describe('ShowPoster', () => {
  it('leads to the show’s page and counts its seasons', async () => {
    serveCatalog();

    await showInCatalog(<ShowPoster show={showCard('Dark', { seasonCount: 3 })} />);

    expect(linkOf('Dark')).toBe('/shows/Dark');
    expect(screen.getByText('3 seasons')).toBeTruthy();
  });

  it('shows how much of the show was watched', async () => {
    serveCatalog();

    await showInCatalog(<ShowPoster show={showCard('Dark', { progress: 40 })} />);

    expect(screen.getByRole('progressbar', { name: '40% watched' })).toBeTruthy();
  });
});

describe('SectionPoster', () => {
  it.each([
    ['its first genre', metadataOf({ genres: ['Drama', 'Crime'] }), 'Drama'],
    ['what it is when no genre is known', null, 'Series'],
  ])('names a show by %s', async (_, metadata, label) => {
    serveCatalog();

    await showInCatalog(<SectionPoster entry={{ type: 'show', show: show({ metadata }) }} />);

    expect(linkOf('Dark')).toBe('/shows/Dark');
    expect(screen.getByText(label)).toBeTruthy();
  });

  it('leads from an episode to its show', async () => {
    serveCatalog();

    await showInCatalog(<SectionPoster entry={{ type: 'movie', item: episode() }} />);

    expect(linkOf('Pilot')).toBe('/shows/dark');
    expect(screen.getByText('Series')).toBeTruthy();
  });

  it('rates the show an episode is of', async () => {
    const asked = serveCatalog({ 'GET /reactions': [{ id: 'dark', reaction: 'like' }] });
    await showInCatalog(<SectionPoster entry={{ type: 'movie', item: episode() }} />);

    await pressWhenShown(/Like/);
    await pressWhenShown(/Love/);

    expect(asked).toHaveBeenCalledWith('PUT /reactions/dark/love', undefined);
  });

  it.each([
    ['a film', filmCard('Pilot')],
    ['an episode of no known show', episode({ showId: null })],
  ])('leads from %s to its own page', async (_, item) => {
    serveCatalog();

    await showInCatalog(<SectionPoster entry={{ type: 'movie', item }} />);

    expect(linkOf('Pilot')).toBe('/movies/Pilot');
    expect(screen.getByText('Movie')).toBeTruthy();
  });

  it('draws the artwork the server keeps for each', async () => {
    serveCatalog();

    await showInCatalog(
      <>
        <SectionPoster entry={{ type: 'movie', item: filmCard('Dune') }} width={120} />
        <SectionPoster entry={{ type: 'show', show: show() }} width={120} />
      </>,
    );

    expect([drawn('Dune'), drawn('Dark')]).toEqual([
      expect.stringContaining('Dune'),
      expect.stringContaining('Dark'),
    ]);
  });
});
