import type { HeroCarouselProps } from '@kromatv/app';
import type { FlagValues } from '@kromatv/client/flags';
import { FlagsProvider } from '@kromatv/core/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { movieEntry } from '#mobile/lib/home-entry.fixture';

vi.mock('@kromatv/app', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/app')>()),
  HeroCarousel: ({ title }: Readonly<HeroCarouselProps>) => <p>{`carousel ${title}`}</p>,
  HomeOpening: ({ title }: Readonly<HeroCarouselProps>) => <p>{`opening ${title}`}</p>,
}));
vi.mock('#mobile/components/home-filter-chips.component', () => ({
  HomeFilterChips: () => <p>filter</p>,
}));
vi.mock('#mobile/components/pinned-top.component', () => ({ usePinnedRoom: () => 96 }));

const { HomeFront } = await import('./home-front.component');

const HERO = {
  title: 'Tonight',
  entries: [{ entry: movieEntry('a', { title: 'Heat' }), rank: 1, note: null }],
};

function draw(hero: typeof HERO | null, flags: FlagValues = {}) {
  render(
    <FlagsProvider value={flags}>
      <HomeFront hero={hero} resumable={[]} filter={null} onFilter={() => undefined} />
    </FlagsProvider>,
  );
  return screen.getAllByRole('paragraph').map((line) => line.textContent);
}

describe('the top of the home', () => {
  it('has its filter above the titles it opens on', () => {
    expect(draw(HERO)).toEqual(['filter', 'carousel Tonight']);
  });

  it('lays its filter over the pictures it opens on in the new layouts', () => {
    expect(draw(HERO, { newLayouts: true })).toEqual(['opening Tonight', 'filter']);
  });

  it('is the filter alone when there is no title to open on', () => {
    expect(draw(null, { newLayouts: true })).toEqual(['filter']);
  });
});
