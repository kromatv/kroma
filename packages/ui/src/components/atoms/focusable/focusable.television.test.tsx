// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { afterEach, describe, expect, it } from 'vitest';
import { type FormFactor, KitProvider } from '#ui/configure';
import { sv, styles } from '#ui/core';
import { Box } from '#ui/components/atoms/box';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared } from '#ui/testing';
import { Focusable } from './focusable.component';

afterEach(cleanup);

const recipe = sv({
  base: {
    bg: 'surface1',
    ':hover': { bg: 'surface2' },
    ':focus': { bg: 'accent' },
    ':press': { bg: 'surface3' },
  },
});

const s = styles({ part: { bg: 'surface1', 'group:press': { bg: 'surface3' } } });

const fillOf = (root: StyleProp<ViewStyle>) => StyleSheet.flatten(root)?.backgroundColor;

function held({ formFactor, focusScale }: { formFactor: FormFactor; focusScale?: number }) {
  render(
    <KitProvider config={{ formFactor }}>
      <FocusScope>
        <Focusable label="Lire" autoFocus sv={recipe} focusScale={focusScale} onPress={() => {}}>
          {({ slots }) => (
            <>
              <span data-testid="face">{String(fillOf(slots.root))}</span>
              <Box testID="part" style={s.part} />
            </>
          )}
        </Focusable>
      </FocusScope>
    </KitProvider>,
  );
  const host = screen.getByLabelText('Lire');
  const width = 600;
  host.getBoundingClientRect = () => new DOMRect(0, 0, width, 60);
  fireEvent.pointerEnter(host, { pointerType: 'mouse' });
  const pointed = declared(host, 'background-color');
  fireEvent.pointerDown(host, { pointerType: 'mouse' });
  return { host, pointed };
}

describe('a control of a television held down with the pointer', () => {
  it('keeps the colours it had, inside and out', () => {
    const { host, pointed } = held({ formFactor: 'tv' });

    expect(declared(host, 'background-color')).toBe(pointed);
    expect(screen.getByTestId('face').textContent).toBe(pointed);
    expect(declared(screen.getByTestId('part'), 'background-color')).toBe('var(--kroma-surface-1)');
  });

  it('sinks by the same few pixels whatever its width', () => {
    const { host } = held({ formFactor: 'tv' });

    expect(declared(host, 'transform')).toBe('scale(0.99)');
  });

  it('sinks from the size the focus gave it', () => {
    const { host } = held({ formFactor: 'tv', focusScale: 1.1 });

    expect(declared(host, 'transform')).toBe('scale(1.089)');
  });

  it('comes back up when it is let go', () => {
    const { host } = held({ formFactor: 'tv' });

    fireEvent.pointerUp(host, { pointerType: 'mouse' });

    expect(declared(host, 'transform')).toBe('scale(1)');
  });
});

describe('the same control in a browser', () => {
  it('takes the fill of a press', () => {
    const { host } = held({ formFactor: 'browser' });

    expect(declared(host, 'background-color')).toBe('var(--kroma-surface-3)');
    expect(screen.getByTestId('face').textContent).toBe('var(--kroma-surface-3)');
    expect(declared(screen.getByTestId('part'), 'background-color')).toBe('var(--kroma-surface-3)');
  });
});
