// @vitest-environment jsdom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { onScreen, wearsRing } from '#ui/testing';
import { CountdownCard, type CountdownCardProps } from './countdown-card.component';

function card(over: Partial<CountdownCardProps> = {}) {
  const cancel = vi.fn();
  const play = vi.fn();
  const view = render(
    onScreen(
      <CountdownCard
        art="/still.jpg"
        eyebrow="Next episode"
        title="Ozymandias"
        secondsLeft={4}
        total={10}
        scale={1}
        secondary={{ label: 'Cancel', onPress: cancel }}
        primary={{ label: 'Play now', onPress: play }}
        {...over}
      />,
      { remote: true },
    ),
  );
  return { ...view, cancel, play };
}

const button = (name: string) => screen.getByRole('button', { name });
const drained = () => screen.getByRole('progressbar').getAttribute('aria-valuenow');

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('the countdown card', () => {
  it('says what comes next and drains its ring with the seconds left', () => {
    card({ subtitle: 'S5 E14' });

    expect(screen.getByText('Next episode')).toBeTruthy();
    expect(screen.getByText('Ozymandias')).toBeTruthy();
    expect(screen.getByText('S5 E14')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
    expect(drained()).toBe('40');
  });

  it('shows an empty ring for a countdown with no length', () => {
    card({ total: 0 });

    expect(drained()).toBe('0');
  });

  it('draws no ring when nothing is counting', () => {
    card({ secondsLeft: null });

    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('keeps the ring and the words when it is compact, and leaves the art out', () => {
    const { container } = card({ compact: true });

    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('Ozymandias')).toBeTruthy();
  });

  it('is only its words and its buttons when it is compact and nothing counts', () => {
    const { container } = card({ compact: true, secondsLeft: null });

    expect(container.textContent).toBe('Next episodeOzymandiasCancelPlay now');
  });

  it('opens on its primary button, with the other one step away', () => {
    const { cancel, play } = card();
    expect(wearsRing(button('Play now'))).toBe(true);

    press('Enter');
    press('ArrowLeft');
    press('Enter');

    expect(play).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('leaves the remote where it was while it is not active, and still takes a click', () => {
    const { play } = card({ active: false });

    press('Enter');
    expect(play).not.toHaveBeenCalled();
    fireEvent.click(button('Play now'));

    expect(play).toHaveBeenCalledTimes(1);
  });
});
