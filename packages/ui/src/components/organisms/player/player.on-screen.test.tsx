import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '#ui/services/i18n';
import { pressFocused as press } from '#ui/remote-keys.fixture';
import type { OnScreenData } from './lib/on-screen';
import { ON_SCREEN } from './lib/on-screen.fixture';
import { Player } from './player.component';
import { fakeController } from './player.fixture';
import { TV } from './player.fixtures';
import { noTile } from './player-screen.fixture';

function television(data?: OnScreenData) {
  const onPerson = vi.fn();
  const controller = fakeController();
  const over = (answer?: OnScreenData) => (
    <I18nProvider locale="en">
      <Player.Root controller={controller} flags={TV} title="Film" onClose={vi.fn()}>
        <Player.Transport tileAt={noTile} />
        <Player.OnScreen data={answer} onPerson={onPerson} />
      </Player.Root>
    </I18nProvider>
  );
  const { rerender } = render(over(data));
  return { onPerson, answer: (late: OnScreenData) => rerender(over(late)) };
}

const inFocus = () => document.activeElement?.getAttribute('aria-label');
const LINE = 'On screen, Ada Moreau, Tomas Reyes, Paper Boats · The Lanterns';

describe('who is on screen, over the film', () => {
  it('has no line before the answer and for a film nobody was found in', () => {
    television({ cast: [], songs: [] });

    expect(screen.queryByLabelText(/^On screen/)).toBeNull();
  });

  it('is a stop between the seek bar and the back button, when the answer comes late too', () => {
    const { answer } = television();
    answer(ON_SCREEN);

    const stops = ['ArrowUp', 'ArrowUp', 'ArrowUp'].map((key) => {
      press(key);
      return inFocus();
    });

    expect(stops).toEqual(['Seek bar', LINE, 'Back']);
  });

  it('opens the list, and Back returns to where the line is, by way of the settings', () => {
    television(ON_SCREEN);
    press('ArrowUp', 'ArrowUp', 'Enter');
    const listed = inFocus();

    press('Escape', 'Escape', 'ArrowDown');

    expect(listed).toBe('Ada Moreau');
    expect(inFocus()).toBe('Seek bar');
  });

  it('goes into the scenes of somebody, and back to them in the list', () => {
    television(ON_SCREEN);
    press('ArrowUp', 'ArrowUp', 'Enter', 'ArrowDown', 'Enter');
    const inside = inFocus();

    press('Escape');

    expect(inside).toBe('See their page');
    expect(inFocus()).toBe('Tomas Reyes');
  });

  it('leaves for the page of somebody', () => {
    const { onPerson } = television(ON_SCREEN);
    fireEvent.click(screen.getByLabelText(LINE));
    fireEvent.click(screen.getByRole('button', { name: 'Ada Moreau' }));

    fireEvent.click(screen.getByLabelText('See their page'));

    expect(onPerson).toHaveBeenCalledWith(ON_SCREEN.cast[0]);
  });
});
