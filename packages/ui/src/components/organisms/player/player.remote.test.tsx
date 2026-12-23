// @vitest-environment jsdom

import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '#ui/services/i18n';
import { Player } from './player.component';
import { CHAPTERS, fakeController } from './player.fixture';
import { TV, UP_NEXT } from './player.fixtures';
import type { PlayerController } from './types';

afterEach(cleanup);

const noTile = () => null;

function television(slots: ReactNode = null, over: Partial<PlayerController> = {}) {
  const onClose = vi.fn();
  const screenOf = (inside: ReactNode, state: Partial<PlayerController>) => (
    <I18nProvider locale="en">
      <Player.Root controller={fakeController(state)} flags={TV} title="Film" onClose={onClose}>
        <Player.Transport chapters={CHAPTERS} tileAt={noTile} />
        {inside}
      </Player.Root>
    </I18nProvider>
  );
  const view = render(screenOf(slots, over));
  const become = (inside: ReactNode, state: Partial<PlayerController> = {}) =>
    view.rerender(screenOf(inside, state));
  return { onClose, become };
}

function press(...keys: string[]) {
  for (const key of keys) {
    act(() => {
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
    });
  }
}

const inFocus = () => document.activeElement?.getAttribute('aria-label');

function walk(key: string, steps: number) {
  return Array.from({ length: steps }, () => {
    press(key);
    return inFocus();
  });
}

describe('the remote on a television', () => {
  it('opens on play and walks the controls to the right, one a press', () => {
    television();
    const opened = inFocus();

    const stops = walk('ArrowRight', 5);

    expect(opened).toBe('Play');
    expect(stops).toEqual(['Forward 10 s', 'Subtitles', 'Audio track', 'Settings', 'Settings']);
  });

  it('climbs from the controls to the bar, then to the back button', () => {
    television();

    const stops = walk('ArrowUp', 2);

    expect(stops).toEqual(['Seek bar', 'Back']);
  });

  it('seeks with Left and Right on the bar, and keeps the ring there', () => {
    const scrubPreview = vi.fn();
    television(null, { scrubPreview });
    press('ArrowUp');

    const stops = walk('ArrowRight', 1).concat(walk('ArrowLeft', 1));

    expect(scrubPreview.mock.calls).toEqual([[174], [164]]);
    expect(stops).toEqual(['Seek bar', 'Seek bar']);
  });

  it('puts the chrome away with Up from the back button', () => {
    const { onClose } = television();
    press('ArrowUp', 'ArrowUp', 'ArrowUp');

    press('Escape');

    expect(onClose).toHaveBeenCalledWith({ reason: 'back' });
  });

  it('brings a hidden chrome back on the first press and moves on the second', () => {
    television();
    press('Escape');

    const stops = walk('ArrowRight', 2);

    expect(stops).toEqual(['Play', 'Forward 10 s']);
  });

  it('leaves as `close` from OK on the back button', () => {
    const { onClose } = television();
    press('ArrowUp', 'ArrowUp');

    press('Enter');

    expect(onClose).toHaveBeenCalledWith({ reason: 'close' });
  });

  it('takes the next key with no next title, and plays on', () => {
    const { onClose } = television();

    press('MediaTrackNext');

    expect(inFocus()).toBe('Play');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves the pointer alone while the chrome is away, having none to hide', () => {
    television();

    press('Escape');

    expect(document.getElementById('kroma-player-idle-cursor')).toBeNull();
  });

  it('raises the up-next sheet with Down from the controls', () => {
    television(<Player.UpNext data={UP_NEXT} />);

    press('ArrowDown');

    expect(inFocus()).toBe('Episode 2');
  });

  it('lowers the up-next sheet with Back, and keeps the film', () => {
    const { onClose } = television(<Player.UpNext data={UP_NEXT} />);
    press('ArrowDown');

    press('Escape');

    expect(inFocus()).toBe('Up next');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('puts the ring on the skip pill as the intro starts, and OK skips it', () => {
    const onSkip = vi.fn();
    const { become } = television(<Player.SkipIntro onSkip={onSkip} />);
    become(<Player.SkipIntro active onSkip={onSkip} />);
    const landed = inFocus();

    press('Enter');

    expect(landed).toBe('Skip Intro');
    expect(onSkip).toHaveBeenCalledOnce();
  });

  it('climbs from the skip pill to the controls, the bar and the back button', () => {
    const { become } = television(<Player.SkipIntro onSkip={noTile} />);
    become(<Player.SkipIntro active onSkip={noTile} />);

    const stops = walk('ArrowUp', 3);

    expect(stops).toEqual(['Play', 'Seek bar', 'Back']);
  });

  it('gives the ring to the resume card, and to the skip pill once Back put it away', () => {
    const slots = [
      <Player.Resume key="resume" at={164} />,
      <Player.SkipIntro key="skip" active onSkip={noTile} />,
    ];
    const { become } = television(slots);
    become(slots, { playing: true });
    const landed = inFocus();

    press('Escape');

    expect(landed).toBe('Resume');
    expect(inFocus()).toBe('Skip Intro');
  });

  it('starts the film over from the resume card', () => {
    const seekTo = vi.fn();
    const resume = <Player.Resume at={164} />;
    const { become } = television(resume);
    become(resume, { playing: true, seekTo });
    press('ArrowLeft');

    press('Enter');

    expect(seekTo).toHaveBeenCalledWith(0);
  });
});
