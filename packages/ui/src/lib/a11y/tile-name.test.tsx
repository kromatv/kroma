import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MediaCard } from '#ui/components/molecules/media-card';
import { PosterCard } from '#ui/components/molecules/poster-card';
import { createStyleTestHost } from '#ui/testing-style';

const { render } = createStyleTestHost();

const DUNE = { title: 'Dune', art: null, tint: ['#111111', '#222222'] } as const;

const spoken = () => screen.getByRole('button').getAttribute('aria-label');

describe('what a screen reader says of a tile', () => {
  it('says the words on the tile, then how far it was watched', () => {
    render(<MediaCard {...DUNE} overline="Film" progress={0.42} />);

    expect(spoken()).toBe('Dune, Film, 42% watched');
  });

  it('says that a title was seen', () => {
    render(<PosterCard {...DUNE} watched />);

    expect(spoken()).toBe('Dune, Watched');
  });

  it('says the title alone where nothing else is known, or nothing was watched yet', () => {
    render(<PosterCard {...DUNE} progress={0} />);

    expect(spoken()).toBe('Dune');
  });
});
