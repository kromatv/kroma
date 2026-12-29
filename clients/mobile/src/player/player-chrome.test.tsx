import { windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  button,
  doubleTapPicture,
  dragBar,
  FILM,
  filmEngine,
  NEXT,
  openChrome,
  press,
  wait,
} from './player-chrome.fixture';

beforeEach(() => {
  vi.useFakeTimers();
});

describe('the controls of a film', () => {
  it('stand over it in fullscreen until nobody has touched it for a while', () => {
    openChrome();
    const shown = button('player.pause');

    wait(4000);

    expect(shown).not.toBeNull();
    expect(button('player.settings')).toBeNull();
    expect(button('player.pause')).toBeNull();
  });

  it('stay as long as a finger rests on them', () => {
    openChrome();
    const settings = screen.getByRole('button', { name: 'player.settings' });
    const finger = { identifier: 0, target: settings };
    const changedTouches = [finger];

    fireEvent.touchStart(settings, { touches: [finger, finger], changedTouches });
    fireEvent.touchEnd(settings, { touches: [finger], changedTouches });
    wait(60_000);
    const held = button('player.settings');
    fireEvent.touchEnd(settings, { touches: [], changedTouches });
    wait(4000);

    expect(held).not.toBeNull();
    expect(button('player.settings')).toBeNull();
  });

  it('move the film to where the bar is let go', () => {
    const { engine } = openChrome();

    dragBar();

    expect(engine.seekTo).toHaveBeenCalledExactlyOnceWith(0);
  });

  it('are the transport alone over the picture of an upright phone', () => {
    openChrome({ compact: true });

    expect(button('player.pause')).not.toBeNull();
    expect(button('player.settings')).toBeNull();
  });

  it('leave the picture of a folded phone clean', () => {
    openChrome({ compact: true, folded: true });

    expect(button('player.pause')).toBeNull();
  });
});

describe('what a film says over its picture', () => {
  it('draws the line being spoken', () => {
    openChrome({ cue: 'Je suis seul.' });

    expect(screen.getByText('Je suis seul.')).toBeTruthy();
  });

  it('reads the pictures of a disc for the minute being played', () => {
    const read = vi.fn(async () => '{"shown":[]}');
    const track = { url: 'disc/{nth}', seconds: 60, read, onFailed: vi.fn() };

    openChrome({ pictures: track });

    expect(read).toHaveBeenCalledWith('disc/10');
  });

  it('says the picture is on another screen', () => {
    openChrome({ external: true });

    expect(screen.getByText('on another screen')).toBeTruthy();
  });

  it('shows the playback statistics until they are closed', () => {
    const { onToggleStats } = openChrome({ statsOn: true });

    press('Close');

    expect(onToggleStats).toHaveBeenCalledOnce();
  });
});

const inIntro = () => filmEngine({ cur: 60 });
const inCredits = () => filmEngine({ cur: 7000 });

describe('skipping the intro', () => {
  it('goes to the end of it, once the controls have left', () => {
    const { engine } = openChrome({ engine: inIntro() });
    const underControls = button('player.skipIntro');
    wait(4000);

    press('player.skipIntro');

    expect(underControls).toBeNull();
    expect(engine.seekTo).toHaveBeenCalledExactlyOnceWith(90);
  });

  it.each([
    ['before it', { engine: filmEngine({ cur: 59.9 }) }],
    ['after it', { engine: filmEngine({ cur: 90 }) }],
    ['in a film without markers', { engine: inIntro(), item: { ...FILM, markers: null } }],
  ])('is not offered %s', (_when, props) => {
    openChrome(props);

    wait(4000);

    expect(button('player.skipIntro')).toBeNull();
  });

  it('waits for the choice between resuming and starting over', () => {
    openChrome({ engine: inIntro(), resumedAt: 60 });

    wait(4000);

    expect(button('Restart')).not.toBeNull();
    expect(button('player.skipIntro')).toBeNull();
  });
});

describe('a double tap on the picture', () => {
  it('skips ten seconds back from its left third', () => {
    windowWidth(390);
    const { engine } = openChrome();

    doubleTapPicture(0);

    expect(engine.skip).toHaveBeenCalledExactlyOnceWith(-10);
  });
});

describe('a film opened where it was left', () => {
  it('goes back to its beginning when asked', () => {
    const { engine } = openChrome({ resumedAt: 600 });

    press('Restart');

    expect(engine.seekTo).toHaveBeenCalledExactlyOnceWith(0);
  });

  it('keeps playing when asked', () => {
    const { engine } = openChrome({ resumedAt: 600 });

    press('Resume');

    expect(engine.seekTo).not.toHaveBeenCalled();
  });

  it.each([undefined, 0])('asks nothing when it opens on its beginning (%s)', (resumedAt) => {
    openChrome({ resumedAt });

    expect(button('Restart')).toBeNull();
  });
});

describe('what follows a film', () => {
  it('is offered over its credits', () => {
    const onPlayNext = vi.fn();
    openChrome({ engine: inCredits(), next: NEXT, onPlayNext });

    fireEvent.click(screen.getByText('Heat 2'));

    expect(onPlayNext).toHaveBeenCalledOnce();
  });

  it.each([
    ['before the credits', { next: NEXT, onPlayNext: vi.fn() }],
    ['when nothing follows', { engine: inCredits(), next: null, onPlayNext: vi.fn() }],
    ['when it cannot be played', { engine: inCredits(), next: NEXT }],
  ])('is not offered %s', (_when, props) => {
    openChrome(props);

    expect(screen.queryByText('Heat 2')).toBeNull();
  });
});
