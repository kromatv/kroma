import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PosterCard } from './poster-card.component';
import { TINT } from './poster-card.fixtures';

describe('PosterCard', () => {
  it('sits the kind above the title rather than beside it', () => {
    render(<PosterCard title="Obsession" overline="Film" art={null} tint={TINT} />);

    const kind = screen.getByText('Film');
    const title = screen.getByText('Obsession');

    expect(kind.parentElement).toBe(title.parentElement);
    expect(getComputedStyle(kind.parentElement as Element).flexDirection).not.toBe('row');
  });

  it('cases the kind itself, so a caller passes it as it reads', () => {
    render(<PosterCard title="Obsession" overline="Film" art={null} tint={TINT} />);

    expect(getComputedStyle(screen.getByText('Film')).textTransform).toBe('uppercase');
  });

  it('leaves the title alone when the tile names no kind', () => {
    render(<PosterCard title="Obsession" art={null} tint={TINT} />);

    expect(screen.getByText('Obsession')).toBeDefined();
    expect(screen.queryByText('Film')).toBeNull();
  });

  it('keeps the words on the art unless asked to set them under it', () => {
    render(<PosterCard title="Season 1" overline="8 episodes" art={null} tint={TINT} />);

    const words = screen.getByText('Season 1').parentElement;

    expect(words?.parentElement).not.toBe(
      screen.getByRole('button', { name: 'Season 1, 8 episodes' }),
    );
    expect(getComputedStyle(screen.getByText('8 episodes')).textTransform).toBe('uppercase');
  });

  it('sets the title and its overline under the art, leaving lettered art clear', () => {
    render(
      <PosterCard title="Season 1" overline="8 episodes" art={null} tint={TINT} caption="under" />,
    );

    const words = screen.getByText('Season 1').parentElement;

    expect(words?.parentElement).toBe(screen.getByRole('button', { name: 'Season 1, 8 episodes' }));
    expect(getComputedStyle(screen.getByText('8 episodes')).textTransform).not.toBe('uppercase');
  });

  it('leaves art that carries its own title clear when asked for the words only as a fallback', () => {
    render(
      <PosterCard
        title="Obsession"
        overline="Film"
        art="obsession.webp"
        tint={TINT}
        caption="fallback"
      />,
    );

    expect(screen.queryByText('Obsession')).toBeNull();
    expect(screen.getByRole('button', { name: 'Obsession, Film' })).toBeDefined();
  });

  it('sets the band over a fallback tile that has no art', () => {
    render(<PosterCard title="Obsession" art={null} tint={TINT} caption="fallback" />);

    expect(screen.getByText('Obsession')).toBeDefined();
  });

  it('sets the band once the art of a fallback tile fails to load', () => {
    const { container } = render(
      <PosterCard title="Obsession" art="missing.webp" tint={TINT} caption="fallback" />,
    );
    const img = container.querySelector('img');
    if (!img) {
      throw new Error('no <img> rendered');
    }

    fireEvent.error(img);

    expect(screen.getByText('Obsession')).toBeDefined();
  });

  it('announces the tile picked among its row', () => {
    render(<PosterCard title="Season 2" art={null} tint={TINT} selected onPress={() => {}} />);

    expect(screen.getByRole('button', { name: 'Season 2' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('says when the focus comes and when it goes', () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    render(
      <PosterCard title="Obsession" art={null} tint={TINT} onFocus={onFocus} onBlur={onBlur} />,
    );
    const tile = screen.getByRole('button', { name: 'Obsession' });

    fireEvent.focus(tile);
    fireEvent.blur(tile);

    expect(onFocus).toHaveBeenCalledOnce();
    expect(onBlur).toHaveBeenCalledOnce();
  });
});
