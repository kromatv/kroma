import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import type { ReactElement } from 'react';
// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type GridCard, PosterGrid } from '#tv/features/catalog/home/poster-grid.component';

const inputHost = createInputTestHost();

// Every kit control is a node of the spatial navigator; render inside the
// same scope the router gives a real screen.
const render = (ui: ReactElement) => inputHost.render(onScreen(ui));

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

function cards(n: number, over: Partial<GridCard> = {}): GridCard[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `id-${i}`,
    title: `Film ${i}`,
    poster: (width: number) => `/art/${i}.jpg?w=${width}`,
    colors: ['#3A2E4F', '#1B1524'] as [string, string],
    onClick: () => {},
    ...over,
  }));
}

describe('PosterGrid', () => {
  it('renders one focusable poster per card', () => {
    const { container } = render(<PosterGrid cards={cards(8)} />);
    expect(container.querySelectorAll('[role="button"]')).toHaveLength(8);
    expect(screen.getByLabelText('Film 0')).toBeTruthy();
  });

  // What a 2000-title library costs is what a screenful costs; this pins
  // that the mounted window is bounded and far below the data, not its exact size.
  it('renders a bounded window, not the whole library', () => {
    const { container } = render(<PosterGrid cards={cards(500)} />);
    const mounted = container.querySelectorAll('[role="button"]').length;
    expect(mounted).toBeGreaterThan(0);
    expect(mounted).toBeLessThan(100);
  });

  it('mounts no more for a huge library than for a small one', () => {
    const { container: small } = render(<PosterGrid cards={cards(200)} />);
    const smallCount = small.querySelectorAll('[role="button"]').length;
    cleanup();
    const { container: huge } = render(<PosterGrid cards={cards(2000)} />);
    expect(huge.querySelectorAll('[role="button"]')).toHaveLength(smallCount);
  });

  it('activates a tile on press', () => {
    const onClick = vi.fn();
    render(<PosterGrid cards={cards(1, { onClick })} />);
    fireEvent.click(screen.getByLabelText('Film 0'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('leaves a poster that has art to its own lettering', () => {
    render(<PosterGrid cards={cards(1)} />);
    expect(screen.queryByText('Film 0')).toBeNull();
  });

  it('names a tile whose art fails to load', () => {
    const { container } = render(<PosterGrid cards={cards(1)} />);
    const img = container.querySelector('img');
    if (!img) {
      throw new Error('no <img> rendered');
    }

    fireEvent.error(img);

    expect(screen.getByText('Film 0')).toBeTruthy();
  });

  it('converts the percentage progress the card carries into a 0..1 bar', () => {
    const { container } = render(<PosterGrid cards={cards(1, { progress: 40 })} />);
    const fill = container.querySelector('[role="progressbar"] > *') as HTMLElement;
    expect(getComputedStyle(fill).right).toBe('60%');
  });

  it('lays the tiles out at the design column width until it has measured a box', () => {
    const { container } = render(<PosterGrid cards={cards(3)} />);
    // 1792px of content, 8 columns, 24px gaps -> 203px tiles.
    const tile = container.querySelector('[role="button"]') as HTMLElement;
    expect(getComputedStyle(tile).width).toBe('203px');
  });

  it('asks for artwork at the width of the cell the tile lands in', () => {
    const { container } = render(<PosterGrid cards={cards(1)} />);
    const art = container.querySelector('img') as HTMLImageElement;
    expect(art.getAttribute('src')).toBe('/art/0.jpg?w=203');
  });
});
