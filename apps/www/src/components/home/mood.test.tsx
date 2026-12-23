// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { filmsByHand } from '#site/components/cinema/films.fixture';
import type { LiveMoodProps } from '#site/components/mood/live-mood.component';
import { deviceByHand } from '#site/lib/device.fixture';
import { watchByHand } from '#site/lib/watcher.fixture';
import { m } from '#site/paraglide/messages';
import { Mood } from './mood.component';

let start: LiveMoodProps['begin'] | undefined;

vi.mock('#site/components/mood/live-mood.component', () => ({
  LiveMood: ({ begin, isPlaying }: LiveMoodProps) => {
    start = begin;
    return <p>lamps {isPlaying ? 'down' : 'up'}</p>;
  },
}));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  deviceByHand();
  filmsByHand();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Mood', () => {
  it('has nothing to stop before the room is there', () => {
    watchByHand();

    render(<Mood />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('brings the lamps back when the reader stops the film', async () => {
    const { enter } = watchByHand();
    render(<Mood />);
    act(() => enter());
    await screen.findByText('lamps up');
    await act(async () => start?.());
    expect(screen.getByText('lamps down')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: m.home_hero_pause() }));

    expect(screen.getByText('lamps up')).toBeDefined();
    expect(screen.getByRole('button', { name: m.home_hero_play() })).toBeDefined();
  });
});
