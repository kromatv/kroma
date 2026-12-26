import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { ShelfTile } from './shelf-tile.component';

describe('<ShelfTile>', () => {
  it('opens from the mark and the words, and leaves its action a control of its own', () => {
    const onOpen = vi.fn();
    const onInstall = vi.fn();
    render(
      <ShelfTile.Root onPress={onOpen}>
        <ShelfTile.Media src={null} />
        <ShelfTile.Label>Lights</ShelfTile.Label>
        <ShelfTile.Hint>The room dims when the film starts.</ShelfTile.Hint>
        <ShelfTile.Trailing>
          <Button label="Install" onPress={onInstall} />
        </ShelfTile.Trailing>
      </ShelfTile.Root>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Install' }));

    expect(onInstall).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Lights' }));

    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('is a link where it is given an address', () => {
    render(
      <ShelfTile.Root href="/module/tv.kroma.lights" role="link">
        <ShelfTile.Label>Lights</ShelfTile.Label>
      </ShelfTile.Root>,
    );

    const tile = screen.getByRole('link', { name: 'Lights' });

    expect(tile.getAttribute('href')).toBe('/module/tv.kroma.lights');
  });
});
