import { fireEvent, screen } from '@testing-library/react';
import { act, createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { activeTheme, styles } from '#ui/core';
import { press } from '#ui/remote-keys.fixture';
import { createInputTestHost } from '#ui/testing-input';

import { FocusRegion, FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared, wearsRing } from '#ui/testing';
import { Focusable, type FocusHandle } from './focusable.component';

const { armPressGuard, clearPressGuard, render } = createInputTestHost({ guarded: true });

const s = styles({
  focused: { ':focus': { bg: 'accentSoft' } },
  hovered: { ':hover': { bg: 'accentSoft' } },
});

const host = (label: string) => screen.getByLabelText(label);

const painted = (label: string) => host(label);

const ringed = (label: string) => wearsRing(painted(label));

function screenWith(children: React.ReactNode) {
  return render(<FocusScope>{children}</FocusScope>);
}

const wash = () => declared(painted('Nu'), 'backgroundColor');

describe('Focusable on react-native-web', () => {
  it('renders an accessible host for every control', () => {
    screenWith(<Focusable label="Play" />);
    expect(host('Play').getAttribute('role')).toBe('button');
  });

  it('takes the screen entry focus where `autoFocus` says, and wears the ring', () => {
    screenWith(
      <>
        <Focusable label="Premier" />
        <Focusable label="Entree" autoFocus />
      </>,
    );
    const entry = painted('Entree');
    expect(declared(entry, 'outlineWidth')).toBe(`${activeTheme().ring.focusLift.outlineWidth}px`);
    expect(declared(entry, 'outlineOffset')).toBe(
      `${activeTheme().ring.focusLift.outlineOffset}px`,
    );
    expect(declared(entry, 'boxShadow')?.replace(/\s+/g, ' ')).toBe(
      activeTheme().ring.focusLift.boxShadow,
    );
    expect(ringed('Premier')).toBe(false);
  });

  it('moves along a declared row on Left and Right', () => {
    screenWith(
      <FocusRegion>
        <Focusable label="Un" autoFocus />
        <Focusable label="Deux" />
      </FocusRegion>,
    );
    expect(ringed('Un')).toBe(true);

    press('ArrowRight');
    expect(ringed('Deux')).toBe(true);
    expect(ringed('Un')).toBe(false);

    press('ArrowLeft');
    expect(ringed('Un')).toBe(true);
  });

  it('takes the focus from code through its focus handle', () => {
    const handle = createRef<FocusHandle>();
    screenWith(
      <>
        <Focusable label="Un" autoFocus />
        <Focusable label="Deux" />
        <Focusable label="Trois" focusHandle={handle} />
      </>,
    );
    expect(ringed('Un')).toBe(true);

    act(() => handle.current?.focus());
    expect(ringed('Trois')).toBe(true);
    expect(ringed('Un')).toBe(false);
  });

  it('moves between rows on Up and Down, and each row remembers its place', () => {
    screenWith(
      <>
        <FocusRegion>
          <Focusable label="A1" autoFocus />
          <Focusable label="A2" />
        </FocusRegion>
        <FocusRegion>
          <Focusable label="B1" />
          <Focusable label="B2" />
        </FocusRegion>
      </>,
    );
    press('ArrowRight');
    expect(ringed('A2')).toBe(true);

    press('ArrowDown');
    expect(ringed('B1')).toBe(true);
    press('ArrowRight');
    expect(ringed('B2')).toBe(true);

    press('ArrowUp');
    expect(ringed('A2')).toBe(true);
    press('ArrowDown');
    expect(ringed('B2')).toBe(true);
  });

  it('stays put when a direction has nowhere to go', () => {
    screenWith(
      <FocusRegion>
        <Focusable label="Seul" autoFocus />
      </FocusRegion>,
    );
    press('ArrowLeft');
    press('ArrowUp');
    expect(ringed('Seul')).toBe(true);
  });

  it('skips a disabled control entirely', () => {
    screenWith(
      <FocusRegion>
        <Focusable label="Actif" autoFocus />
        <Focusable label="Indispo" disabled />
        <Focusable label="Suivant" />
      </FocusRegion>,
    );
    press('ArrowRight');
    expect(ringed('Suivant')).toBe(true);
  });

  it('fires onPress on OK, the key a TV remote sends', () => {
    const onPress = vi.fn();
    screenWith(<Focusable label="OK" autoFocus onPress={onPress} />);
    press('Enter');
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('swallows the press that carried over from the previous screen', () => {
    const onPress = vi.fn();
    screenWith(<Focusable label="OK" autoFocus onPress={onPress} />);
    armPressGuard();
    press('Enter');
    expect(onPress).not.toHaveBeenCalled();
    clearPressGuard();
    press('Enter');
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('scales on focus when the design asks for it, and not otherwise', () => {
    screenWith(
      <FocusRegion>
        <Focusable label="Tuile" autoFocus focusScale={1.06} />
        <Focusable label="Plate" />
      </FocusRegion>,
    );
    expect(declared(painted('Tuile'), 'transform')).toContain('scale(1.06)');
    press('ArrowRight');
    expect(declared(painted('Plate'), 'transform')).toBeNull();
  });

  it('exposes focus state to a render-prop child', () => {
    screenWith(
      <Focusable label="Etat" autoFocus>
        {({ focused }) => <span data-testid="state">{focused ? 'on' : 'off'}</span>}
      </Focusable>,
    );
    expect(screen.getByTestId('state').textContent).toBe('on');
  });

  it('applies a focus state layer from the design tokens', () => {
    screenWith(<Focusable label="Chip" autoFocus style={s.focused} />);
    expect((declared(painted('Chip'), 'backgroundColor') ?? '').replace(/\s+/g, ' ')).toBe(
      'var(--kroma-accent-soft)',
    );
  });

  it('applies a hover state layer while a pointer rests on a navigator node', () => {
    // React derives enter and leave from `pointerover` and `pointerout`.
    screenWith(<Focusable label="Survol" style={s.hovered} />);
    expect(declared(painted('Survol'), 'backgroundColor')).toBe('rgba(0, 0, 0, 0)');

    fireEvent.pointerOver(host('Survol'));
    expect(declared(painted('Survol'), 'backgroundColor')?.replace(/\s+/g, ' ')).toBe(
      'var(--kroma-accent-soft)',
    );

    fireEvent.pointerOut(host('Survol'));
    expect(declared(painted('Survol'), 'backgroundColor')).toBe('rgba(0, 0, 0, 0)');
  });

  it('grows under the pointer by the amount it grows on focus', () => {
    screenWith(
      <>
        <Focusable label="Tuile" focusScale={1.06} />
        <Focusable label="Plate" />
      </>,
    );
    expect(declared(painted('Tuile'), 'transform')).toBe('scale(1)');

    fireEvent.pointerOver(host('Tuile'));
    expect(declared(painted('Tuile'), 'transform')).toContain('scale(1.06)');

    fireEvent.pointerOver(host('Plate'));
    expect(declared(painted('Plate'), 'transform')).toBeNull();

    fireEvent.pointerOut(host('Tuile'));
    expect(declared(painted('Tuile'), 'transform')).toBe('scale(1)');
  });

  it('applies a hover state layer on a page with no navigator at all', () => {
    render(<Focusable label="Nu" style={s.hovered} />);
    expect(wash()).toBe('rgba(0, 0, 0, 0)');

    // A Pressable listens for the hover on the element itself.
    fireEvent.pointerEnter(host('Nu'));
    expect(wash()).toBe('var(--kroma-accent-soft)');

    fireEvent.pointerLeave(host('Nu'));
    expect(wash()).toBe('rgba(0, 0, 0, 0)');
  });
});

describe('focus visibility', () => {
  it('rings a focus the keys drove', () => {
    screenWith(
      <FocusRegion>
        <Focusable autoFocus label="Keyed" />
      </FocusRegion>,
    );
    expect(ringed('Keyed')).toBe(true);
  });

  it('does not park the ring on a control the cursor merely swept', () => {
    const view = screenWith(<Focusable focused={false} label="Swept" />);
    fireEvent.mouseMove(window);
    view.rerender(
      <FocusScope>
        <Focusable focused label="Swept" />
      </FocusScope>,
    );
    expect(ringed('Swept')).toBe(false);
  });

  it('restores the ring as soon as a key moves focus', () => {
    screenWith(
      <FocusRegion>
        <Focusable label="Un" />
        <Focusable autoFocus label="Deux" />
      </FocusRegion>,
    );
    fireEvent.mouseMove(window);
    fireEvent.mouseEnter(host('Un'));
    expect(ringed('Un')).toBe(false);
    press('ArrowRight');
    expect(ringed('Deux')).toBe(true);
  });
});

describe('the cursor a browser draws over a control', () => {
  it('gives a pressable control the hand', () => {
    screenWith(
      <FocusRegion>
        <Focusable label="Press me" onPress={() => {}} />
      </FocusRegion>,
    );
    expect(declared(painted('Press me'), 'cursor')).toBe('pointer');
  });

  it('states the arrow on a disabled control rather than inheriting a hand', () => {
    screenWith(
      <FocusRegion>
        <Focusable label="Outer" onPress={() => {}}>
          <Focusable label="Dead" disabled onPress={() => {}} />
        </Focusable>
      </FocusRegion>,
    );
    expect(declared(painted('Dead'), 'cursor')).toBe('default');
  });

  it('leaves a control that does nothing alone', () => {
    screenWith(
      <FocusRegion>
        <Focusable label="Inert" />
      </FocusRegion>,
    );
    expect(declared(painted('Inert'), 'cursor')).toBeNull();
  });

  it("keeps a control's own cursor over the hand", () => {
    screenWith(
      <FocusRegion>
        <Focusable label="Seam" onPress={() => {}} style={{ cursor: 'col-resize' } as never} />
      </FocusRegion>,
    );
    expect(declared(painted('Seam'), 'cursor')).toBe('col-resize');
  });
});
