// @vitest-environment jsdom

import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { onScreen } from '#ui/testing';
import { render } from '@testing-library/react';
import { Player } from './player.component';
import { fakeController } from './player.fixture';
import { PlayerClearance, usePlayerClearance } from './player-clearance.component';
import { WEB_FLAGS } from './types';

function Told() {
  const { top, bottom } = usePlayerClearance();
  return <Text>{`top ${top} bottom ${bottom}`}</Text>;
}

function playing({ intro = false } = {}) {
  render(
    onScreen(
      <Player.Root controller={fakeController()} flags={WEB_FLAGS} title="Dune" onClose={vi.fn()}>
        <Player.Media>
          <Text>picture</Text>
        </Player.Media>
        {intro ? <Player.SkipIntro active onSkip={vi.fn()} /> : null}
        <Told />
      </Player.Root>,
    ),
  );
}

const told = () => (screen.getByText(/^top/).textContent ?? '').match(/\d+/g)?.map(Number);

function hideControls(): void {
  act(() => {
    fireEvent.keyDown(window, { key: 'Escape' });
  });
}

beforeEach(() => {
  vi.stubGlobal('innerWidth', 1920);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('what the controls of a player cover', () => {
  it('is nothing outside a player', () => {
    render(onScreen(<Told />));

    expect(told()).toEqual([0, 0]);
  });

  it('is what a player with controls of its own says', () => {
    render(
      onScreen(
        <PlayerClearance top={64} bottom={130}>
          <Told />
        </PlayerClearance>,
      ),
    );

    expect(told()).toEqual([64, 130]);
  });

  it('is both bars while they show, and nothing once they are hidden', () => {
    playing();
    const [top = 0, bottom = 0] = told() ?? [];

    hideControls();

    expect(top).toBeGreaterThan(70);
    expect(bottom).toBeGreaterThan(150);
    expect(told()).toEqual([0, 0]);
  });

  it('leaves room for the skip pill, which stays up with the controls hidden', () => {
    playing({ intro: true });

    hideControls();

    const [top, bottom = 0] = told() ?? [];
    expect(top).toBe(0);
    expect(bottom).toBeGreaterThan(100);
  });
});
