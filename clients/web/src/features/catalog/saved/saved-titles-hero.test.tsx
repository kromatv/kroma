// @vitest-environment jsdom

import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { filmCard, serveCatalog, showInCatalog } from '#web/features/catalog/catalog-stage.fixture';
import type { SavedTitle } from '#web/features/catalog/saved/saved-titles';
import { SavedTitlesHero } from '#web/features/catalog/saved/saved-titles-hero.component';

const saved = (title: string, rating: number): SavedTitle => ({
  key: title,
  kind: 'movie',
  title,
  year: 2020,
  rating,
  backdrop: `/${title}.jpg`,
  available: true,
  source: { from: 'movie', movie: filmCard(title) },
});

beforeEach(() => {
  serveCatalog();
});

describe('SavedTitlesHero', () => {
  it('names the list, counts it and shows its best title', async () => {
    await showInCatalog(
      <SavedTitlesHero tab="watched" titles={[saved('Alien', 7), saved('Dune', 9)]} />,
    );

    expect(screen.getByRole('heading', { name: 'Watched' })).toBeTruthy();
    expect(screen.getByText('My list')).toBeTruthy();
    expect(screen.getByText('2 titles')).toBeTruthy();
    expect(screen.getByText('Dune')).toBeTruthy();
  });

  it('counts nothing for an empty list', async () => {
    await showInCatalog(<SavedTitlesHero tab="toWatch" titles={[]} />);

    expect(screen.getByRole('heading', { name: 'To watch' })).toBeTruthy();
    expect(screen.queryByText('0 titles')).toBeNull();
  });
});
