import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { open, trail } from './track-sheet.fixture';

const COLORS = ['White', 'Black', 'Red', 'Green', 'Blue', 'Yellow', 'Magenta', 'Cyan'];

beforeEach(() => {
  trail.length = 0;
});

describe('the colours of the subtitles', () => {
  it('has a name for each of them, and says which one is chosen', () => {
    open({ initialView: 'appearance' });

    const named = COLORS.map((color) =>
      screen.getByRole('button', { name: `player.subColor${color}` }),
    );

    expect(named.map((swatch) => swatch.getAttribute('aria-selected'))).toEqual([
      'true',
      ...COLORS.slice(1).map(() => 'false'),
    ]);
  });

  it('takes the one that is pressed', () => {
    open({ initialView: 'appearance' });

    fireEvent.click(screen.getByRole('button', { name: 'player.subColorYellow' }));

    expect(trail).toEqual(['appearance {"color":"#FFFF00"}']);
  });
});
