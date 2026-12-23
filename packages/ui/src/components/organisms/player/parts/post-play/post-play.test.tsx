// @vitest-environment jsdom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { onScreen, wearsRing } from '#ui/testing';
import { PostPlay, type PostPlayItem } from './post-play.component';

function ending(item: Partial<PostPlayItem> = {}) {
  const onPlay = vi.fn();
  const onHome = vi.fn();
  const view = render(
    onScreen(
      <PostPlay
        item={{ id: 'dune-2', title: 'Dune: Part Two', ...item }}
        finished="Dune"
        stageWidth={1920}
        onPlay={onPlay}
        onHome={onHome}
      />,
      { remote: true },
    ),
  );
  return { ...view, onPlay, onHome };
}

const button = (name: string) => screen.getByRole('button', { name });

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('the end of a film', () => {
  it('names the film that ended and the one that comes next', () => {
    ending({ rating: 8.25, subtitle: '2024 · 2 h 46', overview: 'Paul rides on.' });

    expect(screen.getByText(/Dune$/)).toBeTruthy();
    expect(screen.getByText('Dune: Part Two')).toBeTruthy();
    expect(screen.getByText('8.3★')).toBeTruthy();
    expect(screen.getByText('2024 · 2 h 46')).toBeTruthy();
    expect(screen.getByText('Paul rides on.')).toBeTruthy();
  });

  it('draws no mark for a film nobody rated', () => {
    const { container } = ending({ rating: null, subtitle: '2024' });

    expect(screen.getByText('2024')).toBeTruthy();
    expect(container.textContent).not.toContain('★');
  });

  it('draws the mark alone when nothing else is known of the film', () => {
    ending({ rating: 7 });

    expect(screen.getByText('7.0★')).toBeTruthy();
  });

  it('puts the remote on play, with the way home beside it', () => {
    const { onPlay, onHome } = ending();
    expect(wearsRing(button('Play'))).toBe(true);

    press('Enter');
    press('ArrowRight');

    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(wearsRing(button('Home'))).toBe(true);

    fireEvent.click(button('Home'));

    expect(onHome).toHaveBeenCalledTimes(1);
  });
});
