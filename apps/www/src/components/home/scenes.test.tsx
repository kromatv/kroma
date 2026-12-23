// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchByHand } from '#site/lib/watcher.fixture';
import { m } from '#site/paraglide/messages';
import { Library } from './library.component';
import { Mood } from './mood.component';
import { OneContainer } from './one-container.component';
import { Subtitles } from './subtitles.component';

const play = vi.fn(async () => undefined);
let watcher: ReturnType<typeof watchByHand>;
const seen = () => act(() => watcher.enter());
const wait = () =>
  act(() => {
    vi.runAllTimers();
  });

beforeEach(() => {
  watcher = watchByHand();
  play.mockClear();
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Library', () => {
  it('turns its files into films once they are in sight', () => {
    render(<Library />);
    const cards = screen.getByRole('list');
    expect(cards.classList.contains('film-cards-known')).toBe(false);

    seen();

    expect(cards.classList.contains('film-cards-known')).toBe(true);
    expect(screen.getByAltText('Sintel')).toBeDefined();
    expect(screen.getByText('Sintel.2010.4K.mkv')).toBeDefined();
  });

  it('turns them one after another', () => {
    render(<Library />);

    const waits = screen.getAllByRole('listitem').map(({ style }) => style.transitionDelay);

    expect(waits.slice(0, 3)).toEqual(['0ms', '90ms', '180ms']);
  });
});

describe('Mood', () => {
  it('starts the film a moment after the room is in sight', () => {
    render(<Mood />);
    wait();
    expect(screen.getByRole('button').textContent).toBe(m.home_hero_play());

    seen();
    wait();

    expect(screen.getByRole('button').textContent).toBe(m.home_hero_pause());
  });

  it('brings the lamps back when the reader stops the film', () => {
    const { container } = render(<Mood />);
    const isLit = () => container.querySelector('.room-dim')?.classList.contains('opacity-0');
    fireEvent.click(screen.getByRole('button'));
    expect(isLit()).toBe(false);

    fireEvent.click(screen.getByRole('button'));

    expect(isLit()).toBe(true);
  });
});

describe('OneContainer', () => {
  it('plays the seven programs once they are in sight', () => {
    render(<OneContainer />);
    expect(play).not.toHaveBeenCalled();

    seen();

    expect(play).toHaveBeenCalledTimes(1);
  });

  it('stays still for the reader who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<OneContainer />);

    seen();

    expect(play).not.toHaveBeenCalled();
  });
});

describe('Subtitles', () => {
  it('writes the line once the film is heard', () => {
    const { container } = render(<Subtitles />);
    expect(container.querySelector('.voice-heard')).toBeNull();

    seen();

    expect(container.querySelector('.voice-heard')?.textContent).toContain(
      'This blade has a dark past.',
    );
  });

  it('writes each word after the one before, while the voice lasts', () => {
    const { container } = render(<Subtitles />);
    const waits = (part: string) =>
      [...container.querySelectorAll<HTMLElement>(part)].map(({ style }) =>
        Number.parseFloat(style.transitionDelay),
      );
    const words = waits('.voice-word');
    const bars = waits('.voice-bar');

    expect(words[0]).toBeCloseTo(0.3);
    expect(words).toEqual([...words].sort((a, b) => a - b));
    expect(words.at(-1)).toBeGreaterThan(1);
    expect(words.at(-1)).toBeLessThan((bars.at(-1) ?? 0) + 0.3);
  });
});
