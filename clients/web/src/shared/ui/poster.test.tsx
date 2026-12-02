// @vitest-environment jsdom
import { I18nProvider } from '@kromatv/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Poster } from './poster.component';

afterEach(cleanup);

// Unscoped, like the web client: see poster-tile.test.tsx.
function poster(props: { poster?: string | null; caption?: boolean }) {
  return render(
    <I18nProvider locale="en">
      <Poster title="Dune" genre="Sci-fi" {...props} />
    </I18nProvider>,
  );
}

function caption(): Element {
  const box = screen.getByText('Sci-fi').parentElement;
  if (!box) {
    throw new Error('the caption has no box to fade');
  }
  return box;
}

describe('Poster', () => {
  it('hides the caption over artwork worth seeing until the tile is engaged', () => {
    poster({ poster: '/dune.jpg' });

    expect(getComputedStyle(caption()).opacity).toBe('0');
  });

  it('reveals the caption once the tile is engaged', () => {
    poster({ poster: '/dune.jpg' });

    fireEvent.focus(screen.getByLabelText('Dune'));

    expect(getComputedStyle(caption()).opacity).toBe('1');
  });

  it('keeps the caption up with no artwork, since the title is all there is', () => {
    poster({ poster: null });

    expect(getComputedStyle(caption()).opacity).toBe('1');
  });

  it('paints no caption for a grid that captions its tiles underneath', () => {
    poster({ poster: '/dune.jpg', caption: false });

    expect(screen.queryByText('Sci-fi')).toBeNull();
  });
});

function refusable(props: Readonly<{ notInterested: boolean }>) {
  const toggle = vi.fn();
  render(
    <I18nProvider locale="en">
      <Poster title="Dune" {...props} onToggleNotInterested={toggle} />
    </I18nProvider>,
  );
  return toggle;
}

describe('the not interested disc', () => {
  it('offers to turn the title down, and does when pressed', () => {
    const toggle = refusable({ notInterested: false });

    fireEvent.click(screen.getByRole('button', { name: 'Not interested' }));

    expect(toggle).toHaveBeenCalledOnce();
  });

  it('offers to recommend a title turned down again', () => {
    refusable({ notInterested: true });

    expect(screen.getByRole('button', { name: 'Recommend it again' })).toBeTruthy();
  });

  it('is left out of a tile that cannot turn its title down', () => {
    poster({});

    expect(screen.queryByRole('button', { name: 'Not interested' })).toBeNull();
  });
});
