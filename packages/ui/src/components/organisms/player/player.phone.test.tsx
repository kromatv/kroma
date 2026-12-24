// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { declared, windowWidth } from '#ui/testing';
import { Player } from './player.component';
import { media, player } from './player-screen.fixture';

const ACTIONS = (
  <Player.Actions key="actions">
    <button type="button">Play on TV</button>
  </Player.Actions>
);

const settings = () => screen.getByRole('button', { name: 'Settings' });

const follows = (node: Element, other: Element) =>
  Boolean(other.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  windowWidth(390);
});

afterEach(cleanup);

describe('the controls of a player on a phone', () => {
  it('stand the settings at the end of the top bar, the size of the way back', () => {
    render(player([media, ACTIONS]));

    const back = screen.getByRole('button', { name: 'Back' });

    expect(follows(settings(), screen.getByText('Play on TV'))).toBe(true);
    expect(follows(screen.getByRole('button', { name: 'Fullscreen' }), settings())).toBe(true);
    expect(declared(settings(), 'width')).toBe('44px');
    expect(declared(back, 'width')).toBe('44px');
  });

  it('open the panel from there', () => {
    render(player(media));

    fireEvent.click(settings());

    expect(screen.getByText('Speed')).toBeTruthy();
  });

  it('leave the settings in the row of a wide window', () => {
    windowWidth(1280);
    render(player([media, ACTIONS]));

    expect(follows(settings(), screen.getByRole('button', { name: 'Mute' }))).toBe(true);
  });
});
