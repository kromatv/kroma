// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { declared } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const s = styles({
  title: {
    color: 'text',
    'group:hover': { color: 'accent' },
    'group:focus': { color: 'accentHover' },
    'group:press': { color: 'danger' },
  },
  bar: { opacity: 0.2, 'group:hover': { opacity: 1 } },
  glyph: { color: 'textMuted', 'group:hover': { color: 'text' } },
});

const card = () => screen.getByLabelText('Dune');
const ink = (text = 'Play') => declared(screen.getByText(text), 'color');

function Card({ focused }: Readonly<{ focused?: boolean }>) {
  return (
    <Focusable label="Dune" focused={focused} onPress={vi.fn()}>
      <Box>
        <Text style={s.title}>Play</Text>
      </Box>
      <Box testID="bar" style={s.bar} />
      <Icon name="player-play" style={s.glyph} />
    </Focusable>
  );
}

describe('a style that follows the control around', () => {
  it('changes a string, a box and an icon while the pointer is over the control', () => {
    const { container } = render(<Card />);
    const look = () => [
      ink(),
      declared(screen.getByTestId('bar'), 'opacity'),
      container.querySelector('svg')?.getAttribute('stroke'),
    ];
    const still = look();

    fireEvent.pointerEnter(card());
    const hovered = look();
    fireEvent.pointerLeave(card());

    expect(still).toEqual(['var(--kroma-text)', '0.2', 'var(--kroma-text-muted)']);
    expect(hovered).toEqual(['var(--kroma-accent)', '1', 'var(--kroma-text)']);
    expect(look()).toEqual(still);
  });

  it('changes with the focus of the control', () => {
    render(<Card focused />);

    expect(ink()).toBe('var(--kroma-accent-hover)');
  });

  it('changes with a press, over the hover', async () => {
    render(<Card />);

    fireEvent.pointerEnter(card());
    fireEvent.mouseDown(card(), { button: 0, buttons: 1 });
    await vi.waitFor(() => expect(ink()).toBe('var(--kroma-danger)'));
    fireEvent.mouseUp(card(), { button: 0 });

    await vi.waitFor(() => expect(ink()).toBe('var(--kroma-accent)'));
  });

  it('follows the nearest control, not one further out', () => {
    render(
      <Focusable label="Dune" role="gridcell">
        <Text style={s.title}>Outer</Text>
        <Focusable label="More" onPress={vi.fn()}>
          <Text style={s.title}>Inner</Text>
        </Focusable>
      </Focusable>,
    );

    fireEvent.pointerEnter(card());

    expect([ink('Outer'), ink('Inner')]).toEqual(['var(--kroma-accent)', 'var(--kroma-text)']);
  });

  it('stays at rest outside of any control', () => {
    render(<Text style={s.title}>Play</Text>);

    expect(ink()).toBe('var(--kroma-text)');
  });
});
