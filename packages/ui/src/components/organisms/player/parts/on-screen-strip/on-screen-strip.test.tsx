import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ON_SCREEN } from '#ui/components/organisms/player/lib/on-screen.fixture';
import { onScreen } from '#ui/testing';
import { OnScreenStrip } from './on-screen-strip.component';

function strip(cur: number) {
  const onPress = vi.fn();
  render(onScreen(<OnScreenStrip data={ON_SCREEN} cur={cur} onPress={onPress} />));
  return { onPress, line: screen.getByRole('button') };
}

describe('the line that says who is on screen', () => {
  it('names everybody seen at this moment and the song playing', () => {
    const { line } = strip(164);

    expect(line.getAttribute('aria-label')).toBe(
      'On screen, Ada Moreau, Tomas Reyes, Paper Boats · The Lanterns',
    );
    expect(screen.getByText('Ada Moreau, Tomas Reyes')).toBeTruthy();
    expect(screen.getByText('Paper Boats · The Lanterns')).toBeTruthy();
  });

  it('gives the song alone over nobody', () => {
    const { line } = strip(960);

    expect(line.textContent).toBe('Last Ferry');
  });

  it('stays, with its name alone, through a moment with nothing known', () => {
    const { line } = strip(1_190);

    expect(line.textContent).toBe('On screen');
  });

  it('opens the list', () => {
    const { line, onPress } = strip(164);

    fireEvent.click(line);

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
