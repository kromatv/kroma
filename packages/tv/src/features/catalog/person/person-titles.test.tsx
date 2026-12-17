// @vitest-environment jsdom

import { onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GridCard } from '#tv/features/catalog/home/poster-grid.component';
import { PersonTitles } from '#tv/features/catalog/person/person-titles.component';
import type { PersonCredits } from '#tv/features/catalog/person/use-person-credits.hook';

afterEach(cleanup);

const tile = (id: string, title: string, overline?: string): GridCard => ({
  id,
  title,
  overline,
  poster: () => null,
  colors: ['#000000', '#111111'],
  onClick: () => undefined,
});

const DUNE = tile('m1', 'Dune');
const ARRIVAL = tile('tmdb:movie:329865', 'Arrival', '2016');

function credits(overrides: Partial<PersonCredits> = {}): PersonCredits {
  return {
    titles: null,
    failed: false,
    retry: () => undefined,
    retrying: false,
    attempt: 0,
    ...overrides,
  };
}

function titles(cards: GridCard[] | null, state: PersonCredits, elsewhere: GridCard[] | null = []) {
  return render(onScreen(<PersonTitles cards={cards} elsewhere={elsewhere} credits={state} />))
    .container;
}

describe('the titles under a TV person header', () => {
  it('shows nothing while the library has not answered', () => {
    const container = titles(null, credits());

    expect(container.textContent).toBe('');
  });

  it('offers to ask again when the lookup failed, rather than saying there are none', () => {
    const retry = vi.fn();
    titles(null, credits({ failed: true, retry }));

    fireEvent.click(screen.getByText('Try again'));

    expect(screen.getByText('This could not be loaded')).toBeTruthy();
    expect(screen.queryByText('No titles found for this person.')).toBeNull();
    expect(retry).toHaveBeenCalledOnce();
  });

  it('says so when the person has no titles in the library', () => {
    titles([], credits({ titles: [] }));

    expect(screen.getByText('No titles found for this person.')).toBeTruthy();
  });

  it('lays their titles out as a poster grid', () => {
    titles([DUNE], credits({ titles: [] }));

    expect(screen.getByLabelText('Dune')).toBeTruthy();
    expect(screen.queryByText('In your library')).toBeNull();
  });

  it('waits for the provider before saying an empty library has nothing', () => {
    const container = titles([], credits({ titles: [] }), null);

    expect(container.textContent).toBe('');
  });

  it('offers the provider titles the library lacks under their own heading', () => {
    titles([DUNE], credits({ titles: [] }), [ARRIVAL]);

    expect(screen.getByText('In your library')).toBeTruthy();
    expect(screen.getByText('Filmography')).toBeTruthy();
    expect(screen.getByLabelText('Arrival')).toBeTruthy();
    expect(screen.getByText('2016')).toBeTruthy();
  });

  it('shows only the provider titles when the library holds none', () => {
    titles([], credits({ titles: [] }), [ARRIVAL]);

    expect(screen.getByLabelText('Arrival')).toBeTruthy();
    expect(screen.queryByText('In your library')).toBeNull();
    expect(screen.queryByText('No titles found for this person.')).toBeNull();
  });
});
