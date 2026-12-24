// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PlayerNav } from '#ui/components/organisms/player/hooks/use-player-nav.hook';
import { chromeMetrics } from '#ui/components/organisms/player/lib/metrics';
import { controlOrder } from '#ui/components/organisms/player/lib/nav';
import { fakeController } from '#ui/components/organisms/player/player.fixture';
import { type PlayerController, TV_FLAGS } from '#ui/components/organisms/player/types';
import { onScreen } from '#ui/testing';
import { Transport } from './transport.component';

function transport(over: Partial<PlayerController> = {}) {
  const controls = controlOrder(TV_FLAGS, false);
  const nav: PlayerNav = {
    revealed: true,
    overlay: null,
    controls,
    spot: null,
    handleKey: vi.fn(),
    chromeKey: vi.fn(),
    poke: vi.fn(),
    rearmHide: vi.fn(),
    openOverlay: vi.fn(),
    closeOverlay: vi.fn(),
    activate: vi.fn(),
    focus: vi.fn(),
    blur: vi.fn(),
    exit: vi.fn(),
  };
  render(
    onScreen(
      <Transport
        controller={fakeController({ cur: 60, dur: 3600, ...over })}
        chapters={[{ startMs: 0, endMs: 3_600_000, title: 'The heist', kind: 'chapter' }]}
        tileAt={() => null}
        metrics={chromeMetrics(controls, { width: 1920 })}
        nav={nav}
        onSeekNudge={vi.fn()}
        onVolumeNudge={vi.fn()}
        chromeShown
        bottomInset={0}
        onLayout={vi.fn()}
      />,
      { remote: true },
    ),
  );
  return nav;
}

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('the foot of the player', () => {
  it('tells the chrome when the remote reaches the seek bar and when it leaves it', () => {
    const nav = transport();
    expect(nav.focus).toHaveBeenLastCalledWith('play');

    press('ArrowUp');
    expect(nav.focus).toHaveBeenLastCalledWith('progress');
    press('ArrowDown');

    expect(nav.blur).toHaveBeenLastCalledWith('progress');
  });

  it('reads the moment a scrub is on rather than the one that plays', () => {
    transport({ seekPreview: 1800 });

    expect(screen.getByText('30:00')).toBeTruthy();
    expect(screen.queryByText('1:00')).toBeNull();
  });

  it('gives no hour of ending for a film whose length is not known', () => {
    transport({ dur: 0 });

    expect(screen.queryByText(/ends/i)).toBeNull();
  });
});
