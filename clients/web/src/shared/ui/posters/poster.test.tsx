// @vitest-environment jsdom
import type { Reaction } from '@kromatv/client/playback';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider, Sidebar } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Poster, PosterRail } from './poster.component';

const inputHost = createInputTestHost();

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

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

function marked(props: Readonly<{ inList: boolean; watched: boolean }>) {
  const onToggleList = vi.fn();
  const onToggleWatched = vi.fn();
  render(
    <I18nProvider locale="en">
      <Poster
        title="Dune"
        {...props}
        onToggleList={onToggleList}
        onToggleWatched={onToggleWatched}
      />
    </I18nProvider>,
  );
  return { onToggleList, onToggleWatched };
}

describe('the list and watched discs', () => {
  it('adds a title to the list and marks it watched', () => {
    const toggles = marked({ inList: false, watched: false });

    fireEvent.click(screen.getByRole('button', { name: 'Add to my list' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark as watched' }));

    expect(toggles.onToggleList).toHaveBeenCalledOnce();
    expect(toggles.onToggleWatched).toHaveBeenCalledOnce();
  });

  it('offers to take back what the title already holds', () => {
    marked({ inList: true, watched: true });

    expect(screen.getByRole('button', { name: 'Remove from my list' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mark as unwatched' })).toBeTruthy();
  });
});

function rateable(reaction: Reaction | null) {
  const onReact = vi.fn();
  inputHost.render(
    <I18nProvider locale="en">
      <KitProvider>
        <Poster title="Dune" reaction={reaction} onReact={onReact} />
      </KitProvider>
    </I18nProvider>,
  );
  return onReact;
}

async function choose(trigger: string, reaction: string) {
  fireEvent.click(await screen.findByRole('button', { name: trigger }));
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('button', { name: reaction }));
}

describe('the rate disc', () => {
  it('says a title is not for the viewer', async () => {
    const onReact = rateable(null);

    await choose('Rate', 'Not for me');

    expect(onReact).toHaveBeenCalledWith('not-for-me');
  });

  it('wears the reaction held and replaces it with another', async () => {
    const onReact = rateable('like');

    await choose('Rate: Like', 'Love');

    expect(onReact).toHaveBeenCalledWith('love');
  });

  it('takes a reaction back when it is chosen again', async () => {
    const onReact = rateable('not-for-me');

    await choose('Rate: Not for me', 'Not for me');

    expect(onReact).toHaveBeenCalledWith(null);
  });

  it('is left out of a tile that cannot rate its title', () => {
    poster({});

    expect(screen.queryByRole('button', { name: /^Rate/ })).toBeNull();
  });
});

function railTile(): string {
  render(
    <Sidebar.Root>
      <PosterRail data={['Dune']} renderItem={(title) => <p>{title}</p>} />
    </Sidebar.Root>,
  );
  const box = screen.getByText('Dune').parentElement;
  if (!box) {
    throw new Error('the poster has no box in the rail');
  }
  return getComputedStyle(box).maxWidth;
}

describe('PosterRail', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('draws a poster a third of a phone wide, as the mobile app does', () => {
    windowWidth(390);

    expect(railTile()).toBe('111px');
  });

  it('keeps a poster at the card width on a wide screen', () => {
    windowWidth(1920);

    expect(railTile()).toBe('208px');
  });
});
