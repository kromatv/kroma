import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type ReactNode, useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KitProvider } from '#ui/configure';
import { declared, windowWidth, writtenSize } from '#ui/testing';
import { Player } from './player.component';
import { fakeController } from './player.fixture';
import { UP_NEXT } from './player.fixtures';
import { media, type PlayerSetup, player } from './player-screen.fixture';
import { TV_FLAGS } from './types';

const SMALLEST_READ_ACROSS_A_ROOM = 23;

const SLOTS = [
  media,
  <Player.Subtitle key="subtitle">2017 · 2h44</Player.Subtitle>,
  <Player.Warning key="warning">This film is converted</Player.Warning>,
];

const RESUME = <Player.Resume key="resume" at={164} />;

const PLAYING = { controller: fakeController({ playing: true }), upNext: UP_NEXT };

const television = (children: ReactNode, over: PlayerSetup = {}) => (
  <KitProvider config={{ formFactor: 'tv' }}>{player(children, over)}</KitProvider>
);

const settings = () => screen.queryByRole('button', { name: 'Settings' });
const button = (name: string) => screen.getByRole('button', { name });

const holdsWords = (el: Element) =>
  [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());

const tooSmall = () =>
  [...document.body.querySelectorAll('*')]
    .filter((el) => holdsWords(el) && writtenSize(el) < SMALLEST_READ_ACROSS_A_ROOM)
    .map((el) => el.textContent);

function dimmed(el: Element | null): string[] {
  const opacity = el && declared(el, 'opacity');
  return el ? [...(opacity ? [opacity] : []), ...dimmed(el.parentElement)] : [];
}

beforeEach(() => windowWidth(1920));

describe('the player on a television', () => {
  it('sets every word of its controls at a size read across a room', () => {
    render(television([...SLOTS, RESUME], { upNext: UP_NEXT }));

    expect(screen.getByText('This film is converted')).toBeTruthy();
    expect(tooSmall()).toEqual([]);
  });

  it('sets the statistics at such a size too', async () => {
    render(television(SLOTS));
    fireEvent.click(button('Settings'));

    fireEvent.click(screen.getByRole('switch', { name: 'Statistics' }));

    expect(await screen.findByText('Buffer')).toBeTruthy();
    expect(tooSmall()).toEqual([]);
  });

  it('draws its buttons larger than in a window', () => {
    const { unmount } = render(player(SLOTS));
    const inWindow = declared(button('Forward 10 s'), 'width');
    unmount();

    render(television(SLOTS));

    expect([inWindow, declared(button('Forward 10 s'), 'width')]).toEqual(['56px', '73px']);
    expect(declared(button('Back'), 'width')).toBe('57px');
  });

  it('dims the controls while the resume card has the remote', () => {
    const { rerender } = render(television([...SLOTS, RESUME]));
    const before = dimmed(button('Settings'));

    rerender(television([...SLOTS, RESUME], PLAYING));

    expect(before).not.toContain('0.4');
    expect(dimmed(button('Settings'))).toContain('0.4');
    expect(dimmed(button('Resume'))).not.toContain('0.4');
  });

  it('leaves them lit behind the card in a window, where a pointer still reaches them', () => {
    const { rerender } = render(player([...SLOTS, RESUME]));

    rerender(player([...SLOTS, RESUME], PLAYING));

    expect(button('Resume')).toBeTruthy();
    expect(dimmed(button('Settings'))).not.toContain('0.4');
  });

  it('puts its picture up before its controls, so the film is asked for first', async () => {
    const besideTheFilm = vi.fn<(control: HTMLElement | null) => void>();
    const Film = () => {
      useEffect(() => besideTheFilm(settings()), []);
      return null;
    };
    const film = (
      <Player.Media key="media">
        <Film />
      </Player.Media>
    );

    render(television([film], { flags: TV_FLAGS }));

    await waitFor(() => expect(settings()).not.toBeNull());
    expect(besideTheFilm.mock.calls).toEqual([[null]]);
  });
});
