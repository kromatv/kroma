// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PostPlayItem } from './parts/post-play';
import { fakeController } from './player.fixture';
import { media, player } from './player-screen.fixture';

afterEach(cleanup);

const OFFER: PostPlayItem = {
  id: 'br',
  title: 'Blade Runner',
  subtitle: '1982 · 1h57',
  overview: 'A blade runner hunts four replicants.',
};

describe('<Player.Root> when the film is over', () => {
  it('names the film that just finished, so the screen says where the viewer is', () => {
    const { rerender } = render(player(media, { postPlay: OFFER }));

    rerender(player(media, { postPlay: OFFER, controller: fakeController({ endedNonce: 1 }) }));

    expect(screen.getByText('You finished Blade Runner 2049')).toBeTruthy();
  });

  it('offers the next film instead of leaving', () => {
    const onClose = vi.fn();
    const { rerender } = render(player(media, { onClose, postPlay: OFFER }));
    expect(screen.queryByText('Blade Runner')).toBeNull();

    rerender(
      player(media, { onClose, postPlay: OFFER, controller: fakeController({ endedNonce: 1 }) }),
    );

    expect(screen.getByText('Blade Runner')).toBeTruthy();
    expect(screen.getByText('A blade runner hunts four replicants.')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('takes the up-next peek off the stage: the end screen is the whole screen', () => {
    const upNext = {
      nextEpisodes: [],
      recommendations: [{ id: 'mm', title: 'Memories of Murder' }],
    };
    const { rerender } = render(player(media, { postPlay: OFFER, upNext }));
    expect(screen.getByText('Memories of Murder')).toBeTruthy();

    rerender(
      player(media, { postPlay: OFFER, upNext, controller: fakeController({ endedNonce: 1 }) }),
    );

    expect(screen.queryByText('Memories of Murder')).toBeNull();
    expect(screen.getByText('Blade Runner')).toBeTruthy();
  });

  it('plays the offered film on OK, which opens on the play button', () => {
    const onPlayItem = vi.fn();
    const { rerender } = render(player(media, { postPlay: OFFER, onPlayItem }));
    rerender(
      player(media, { postPlay: OFFER, onPlayItem, controller: fakeController({ endedNonce: 1 }) }),
    );

    fireEvent.keyDown(document, { key: 'Enter' });

    expect(onPlayItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'br' }));
  });

  it('reaches home with one press to the right, and Back goes there too', () => {
    const onGoHome = vi.fn();
    const onPlayItem = vi.fn();
    const props = { postPlay: OFFER, onGoHome, onPlayItem };
    const { rerender } = render(player(media, props));
    rerender(player(media, { ...props, controller: fakeController({ endedNonce: 1 }) }));

    fireEvent.keyDown(document, { key: 'ArrowRight' });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(onGoHome).toHaveBeenCalledTimes(1);
    expect(onPlayItem).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onGoHome).toHaveBeenCalledTimes(2);
  });

  it('leaves as `ended` when there is no film to offer', () => {
    const onClose = vi.fn();
    const { rerender } = render(player(media, { onClose }));

    rerender(player(media, { onClose, controller: fakeController({ endedNonce: 1 }) }));

    expect(onClose).toHaveBeenCalledWith({ reason: 'ended' });
  });
});
