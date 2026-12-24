// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { layout } from '#ui/testing';
import { PLAYER_ROOT_ID } from './hooks/use-idle-cursor.hook';
import { Player } from './player.component';
import { CHAPTERS, fakeController } from './player.fixture';
import { UP_NEXT } from './player.fixtures';
import { media, noTile, player } from './player-screen.fixture';

afterEach(cleanup);

const withChapters = [media, <Player.Transport key="t" chapters={CHAPTERS} tileAt={noTile} />];

function stage() {
  const root = document.getElementById(PLAYER_ROOT_ID);
  if (!root) {
    throw new Error('no player on screen');
  }
  return root;
}

describe('<Player.Root> and the overlays it owns', () => {
  it('raises the stats overlay from the settings menu, and leaves it up when the panel goes', async () => {
    render(player(media));
    fireEvent.click(screen.getByLabelText('Settings'));
    fireEvent.click(screen.getByLabelText('Statistics'));
    expect(screen.getByText('Direct · HEVC passthrough')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByLabelText('Statistics')).toBeNull());
    expect(screen.getByText('Direct · HEVC passthrough')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Close'));
    expect(screen.queryByText('Direct · HEVC passthrough')).toBeNull();
  });

  it('opens the chapter list from the name of the chapter that plays', () => {
    render(player(withChapters));

    fireEvent.click(screen.getByText(/Act one/));

    expect(screen.getByLabelText(/Act three/)).toBeTruthy();
  });

  it('numbers a chapter the file left without a name', () => {
    const unnamed = CHAPTERS.map((chapter) => ({ ...chapter, title: '' }));
    render(player([media, <Player.Transport key="t" chapters={unnamed} tileAt={noTile} />]));

    expect(screen.getByText(/Chapter 2/)).toBeTruthy();
  });

  it('leaves the name of the chapter as text when there is no list to open', () => {
    render(
      player([media, <Player.Transport key="t" chapters={CHAPTERS.slice(0, 1)} tileAt={noTile} />]),
    );

    expect(screen.queryByText(/›/)).toBeNull();
  });

  it('raises the up-next sheet from its peek, and plays the title pressed in it', () => {
    const onPlayItem = vi.fn();
    render(player(media, { upNext: UP_NEXT, onPlayItem }));
    fireEvent.click(screen.getByLabelText('Up next', { selector: 'button:empty' }));

    fireEvent.click(screen.getByLabelText(/Episode 3/));

    expect(onPlayItem).toHaveBeenCalledWith(UP_NEXT.nextEpisodes[1]);
  });

  it('closes the panel, then runs the control a narrow stage moved into it', async () => {
    const togglePip = vi.fn();
    render(player(media, { controller: fakeController({ togglePip }) }));
    layout(stage(), { width: 420, height: 800 });
    fireEvent.click(screen.getByLabelText('Settings'));

    fireEvent.click(screen.getByLabelText('Picture in picture'));

    expect(togglePip).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByLabelText('Statistics')).toBeNull());
  });

  it('puts the credits card away and lets the film run on', () => {
    const onPlayNext = vi.fn();
    const controller = fakeController({ cur: 9835 });
    render(player(media, { controller, onPlayNext, nextTitle: { title: 'Blade Runner' } }));

    fireEvent.click(screen.getByLabelText('Cancel'));

    expect(screen.queryByLabelText('Play now')).toBeNull();
    expect(onPlayNext).not.toHaveBeenCalled();
  });

  it('plays the next title from the credits card', () => {
    const onPlayNext = vi.fn();
    const controller = fakeController({ cur: 9835 });
    render(player(media, { controller, onPlayNext, nextTitle: { title: 'Blade Runner' } }));

    fireEvent.click(screen.getByLabelText('Play now'));

    expect(onPlayNext).toHaveBeenCalledTimes(1);
  });

  it('keeps the up-next peek from under the pointer on its way to the credits card', () => {
    const controller = fakeController({ cur: 9835 });
    const next = { onPlayNext: vi.fn(), nextTitle: { title: 'Blade Runner' } };
    render(player(media, { controller, upNext: UP_NEXT, ...next }));

    fireEvent.pointerMove(stage(), { clientX: 40, clientY: 40 });

    expect(screen.getByLabelText('Play now')).toBeTruthy();
    expect(screen.queryByLabelText('Up next', { selector: 'button:empty' })).toBeNull();
  });
});

describe('<Player.Panel>, which takes the stage over', () => {
  it('locks the chrome: OK leaves instead of playing', () => {
    const onClose = vi.fn();
    const controller = fakeController();
    const togglePlay = vi.spyOn(controller, 'togglePlay');
    render(
      player([media, <Player.Panel key="stopped">An admin stopped this</Player.Panel>], {
        controller,
        onClose,
      }),
    );
    expect(screen.getByText('An admin stopped this')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(togglePlay).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledWith({ reason: 'back' });
  });

  it('leaves OK on the transport alone while no panel is mounted', () => {
    const onClose = vi.fn();
    const controller = fakeController();
    const togglePlay = vi.spyOn(controller, 'togglePlay');
    render(player(media, { controller, onClose }));
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(togglePlay).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });
});
