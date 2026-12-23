// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { createRef } from 'react';
import { type StyleProp, StyleSheet, type View, type ViewStyle } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sv } from '#ui/core';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared, layout } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Focusable } from './focusable.component';

const { clearPressGuard, holdInput, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const recipe = sv({
  base: { bg: 'surface1', _hover: { bg: 'surface2' }, _press: { bg: 'surface3' } },
});

const host = (label: string) => screen.getByLabelText(label);

const fillOf = (root: StyleProp<ViewStyle>) => StyleSheet.flatten(root)?.backgroundColor;

const fill = (label: string) => declared(host(label), 'backgroundColor');

describe('a tap on a Focusable with no navigator above it', () => {
  it('presses it', () => {
    const onPress = vi.fn();
    render(<Focusable label="Lire" onPress={onPress} />);

    fireEvent.click(host('Lire'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is ignored while something full-screen holds the input', () => {
    const onPress = vi.fn();
    render(<Focusable label="Lire" onPress={onPress} />);
    const release = holdInput();

    fireEvent.click(host('Lire'));

    release();
    expect(onPress).not.toHaveBeenCalled();
  });

  it('is ignored by a disabled control, which is no tab stop either', () => {
    const onPress = vi.fn();
    render(<Focusable label="Lire" disabled onPress={onPress} />);

    fireEvent.click(host('Lire'));

    expect(onPress).not.toHaveBeenCalled();
    expect(host('Lire').getAttribute('tabindex')).toBeNull();
  });

  it('paints the press and tells the content while the button is down', async () => {
    render(
      <Focusable label="Lire" sv={recipe} onPress={vi.fn()}>
        {({ pressed, slots }) => (
          <span data-testid="face">{`${pressed} ${String(fillOf(slots.root))}`}</span>
        )}
      </Focusable>,
    );

    fireEvent.mouseDown(host('Lire'), { button: 0, buttons: 1 });
    await vi.waitFor(() => expect(fill('Lire')).toBe('var(--kroma-surface-3)'));
    const face = screen.getByTestId('face').textContent;
    fireEvent.mouseUp(host('Lire'), { button: 0 });

    expect(face).toBe('true var(--kroma-surface-3)');
    await vi.waitFor(() => expect(fill('Lire')).toBe('var(--kroma-surface-1)'));
  });
});

describe('the keys a browser presses a Focusable with', () => {
  it('are Space and Enter on a role the browser does not press itself', () => {
    const onPress = vi.fn();
    render(<Focusable label="Suivre" role="tab" selected onPress={onPress} />);

    fireEvent.keyDown(host('Suivre'), { key: ' ' });
    const spaced = onPress.mock.calls.length;
    fireEvent.keyDown(host('Suivre'), { key: 'Enter' });
    fireEvent.keyUp(host('Suivre'), { key: 'Enter' });

    expect(spaced).toBe(1);
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('press the control as it was last drawn', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Focusable label="Suivre" role="tab" onPress={first} />);

    rerender(<Focusable label="Suivre" role="tab" onPress={second} />);
    fireEvent.keyDown(host('Suivre'), { key: ' ' });

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('reach one of a roving set only through its group', () => {
    render(
      <>
        <Focusable label="Un" onPress={vi.fn()} />
        <Focusable label="Deux" tabbable={false} onPress={vi.fn()} />
      </>,
    );

    expect([host('Un'), host('Deux')].map((el) => el.getAttribute('tabindex'))).toEqual([
      '0',
      '-1',
    ]);
  });
});

describe('a pointer over a Focusable', () => {
  it('reports the way in and the way out', () => {
    const onHoverIn = vi.fn();
    const onHoverOut = vi.fn();
    render(<Focusable label="Affiche" onHoverIn={onHoverIn} onHoverOut={onHoverOut} />);

    fireEvent.pointerEnter(host('Affiche'));
    fireEvent.pointerLeave(host('Affiche'));

    expect(onHoverIn).toHaveBeenCalledTimes(1);
    expect(onHoverOut).toHaveBeenCalledTimes(1);
  });

  it('is never a finger, which reports neither', () => {
    const onHoverIn = vi.fn();
    const onHoverOut = vi.fn();
    render(
      <FocusScope>
        <Focusable label="Affiche" sv={recipe} onHoverIn={onHoverIn} onHoverOut={onHoverOut} />
      </FocusScope>,
    );

    fireEvent.pointerOver(host('Affiche'), { pointerType: 'touch' });
    fireEvent.pointerOut(host('Affiche'), { pointerType: 'touch' });

    expect(onHoverIn).not.toHaveBeenCalled();
    expect(onHoverOut).not.toHaveBeenCalled();
    expect(fill('Affiche')).toBe('var(--kroma-surface-1)');
  });

  it('lights nothing on a control that is busy', () => {
    render(<Focusable label="Envoi" inert sv={recipe} onPress={vi.fn()} />);

    fireEvent.pointerEnter(host('Envoi'));

    expect(fill('Envoi')).toBe('var(--kroma-surface-1)');
  });
});

describe('what a Focusable hands its caller', () => {
  it('is its element, through a ref object and through a callback', () => {
    const object = createRef<View>();
    const callback = vi.fn();
    render(
      <>
        <Focusable label="Un" ref={object} />
        <Focusable label="Deux" ref={callback} />
      </>,
    );

    expect(object.current).toBe(host('Un'));
    expect(callback).toHaveBeenCalledWith(host('Deux'));
  });

  it('is its own measured box', () => {
    const widths: number[] = [];
    render(
      <Focusable
        label="Onglet"
        onLayout={(event) => widths.push(event.nativeEvent.layout.width)}
      />,
    );

    layout(host('Onglet'), { width: 96 });

    expect(widths).toEqual([96]);
  });

  it('is its live state when it is disabled too', () => {
    render(
      <Focusable label="Indispo" disabled focused states={{ focus: { bg: 'accentSoft' } }}>
        {({ focused, pressed, hovered }) => <span>{`${focused} ${pressed} ${hovered}`}</span>}
      </Focusable>,
    );

    expect(host('Indispo').textContent).toBe('true false false');
    expect(fill('Indispo')).toBe('var(--kroma-accent-soft)');
  });
});

describe('a Focusable that leaves the app', () => {
  it('is a real anchor, named as a link', () => {
    render(<Focusable label="Notes" href="https://kroma.tv" />);

    expect(host('Notes').tagName).toBe('A');
    expect(host('Notes').getAttribute('href')).toBe('https://kroma.tv');
    expect(screen.getByRole('link', { name: 'Notes' })).toBe(host('Notes'));
  });
});
