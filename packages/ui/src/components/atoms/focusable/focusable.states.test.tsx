import { fireEvent, screen } from '@testing-library/react';
import { Activity } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { styles } from '#ui/core';
import { declared } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Focusable } from './focusable.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  clearPressGuard();
});

const s = styles({
  card: {
    bg: 'surface1',
    ':hover': { bg: 'surface2' },
    ':focus': { bg: 'accentSoft' },
    ':press': { bg: 'surface3' },
    ':disabled': { opacity: 0.4 },
  },
  quiet: { bg: 'transparent', ':hover': { bg: 'tint/4' } },
});

const card = () => screen.getByLabelText('Dune');
const fill = () => declared(card(), 'backgroundColor');

const screenIn = (mode: 'visible' | 'hidden') => (
  <Activity mode={mode}>
    <Focusable label="Dune" style={s.card} onPress={vi.fn()} />
  </Activity>
);

describe('a control whose style states what its states change', () => {
  it('paints the hover while the pointer is over it', () => {
    render(<Focusable label="Dune" style={s.card} onPress={vi.fn()} />);
    const still = fill();

    fireEvent.pointerEnter(card());
    const hovered = fill();
    fireEvent.pointerLeave(card());

    expect([still, hovered, fill()]).toEqual([
      'var(--kroma-surface-1)',
      'var(--kroma-surface-2)',
      'var(--kroma-surface-1)',
    ]);
  });

  it('forgets a pointer that never left before its screen gave way to another', () => {
    const { rerender } = render(screenIn('visible'));
    fireEvent.pointerEnter(card());

    rerender(screenIn('hidden'));
    rerender(screenIn('visible'));

    expect(fill()).toBe('var(--kroma-surface-1)');
  });

  it('paints the press over the hover while the button is down', async () => {
    render(<Focusable label="Dune" style={s.card} onPress={vi.fn()} />);

    fireEvent.pointerEnter(card());
    fireEvent.mouseDown(card(), { button: 0, buttons: 1 });
    await vi.waitFor(() => expect(fill()).toBe('var(--kroma-surface-3)'));
    fireEvent.mouseUp(card(), { button: 0 });

    await vi.waitFor(() => expect(fill()).toBe('var(--kroma-surface-2)'));
  });

  it('paints the focus of a control a caller focuses', () => {
    render(<Focusable label="Dune" style={s.card} focused onPress={vi.fn()} />);

    expect(fill()).toBe('var(--kroma-accent-soft)');
  });

  it('paints the press over the focus, as a recipe does', async () => {
    render(<Focusable label="Dune" style={s.card} focused onPress={vi.fn()} />);

    fireEvent.mouseDown(card(), { button: 0, buttons: 1 });

    await vi.waitFor(() => expect(fill()).toBe('var(--kroma-surface-3)'));
  });

  it('paints the disabled state only when it is', () => {
    const { rerender } = render(<Focusable label="Dune" style={s.card} onPress={vi.fn()} />);
    const enabled = declared(card(), 'opacity');

    rerender(<Focusable label="Dune" style={s.card} disabled onPress={vi.fn()} />);

    expect(enabled).not.toBe('0.4');
    expect(declared(card(), 'opacity')).toBe('0.4');
  });

  it('lets the last of several styles have the last word in a state too', () => {
    render(<Focusable label="Dune" style={[s.card, s.quiet]} onPress={vi.fn()} />);

    fireEvent.pointerEnter(card());

    expect(fill()).toBe('var(--kroma-tint-4)');
  });
});
