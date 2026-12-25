// @vitest-environment jsdom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { styles } from '#ui/core';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared } from '#ui/testing';
import { Focusable } from './focusable.component';

interface Tv {
  remote?: (event: { eventType: string; eventKeyAction: number }) => void;
}

const tv = vi.hoisted((): Tv => ({}));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    useTVEventHandler: (handler: Tv['remote']) => {
      tv.remote = handler;
    },
    Platform: { ...actual.Platform, OS: 'ios', isTV: true },
  };
});

const s = styles({ faded: { ':focus': { opacity: 0.5 } } });

const control = (label: string) => screen.getByLabelText(label);

const boxLift = (label: string) => {
  const box = control(label).parentElement;
  return box && declared(box, 'zIndex');
};

function send(eventType: string) {
  act(() => tv.remote?.({ eventType, eventKeyAction: 0 }));
}

function player({ focused }: { focused: boolean }) {
  const onPress = vi.fn();
  render(
    <FocusScope>
      <Focusable
        label="Lecture"
        focused={focused}
        onPress={onPress}
        onLongPress={onPress}
        style={[{ margin: 4, borderRadius: 12, backgroundColor: 'red' }, s.faded]}
      />
    </FocusScope>,
  );
  return onPress;
}

describe('a control whose focus the app decides, on Apple TV', () => {
  it('stands in a box of its own that keeps where it is placed, with the paint on the face', () => {
    player({ focused: true });

    const face = control('Lecture');
    const box = face.parentElement;

    expect(box?.style.marginTop).toBe('4px');
    expect(face.style.marginTop).toBe('');
    expect(declared(face, 'backgroundColor')).toBe('rgb(255, 0, 0)');
  });

  it('lifts that box while it is lit, and lights the face', () => {
    player({ focused: true });

    expect(boxLift('Lecture')).toBe('1');
    expect(declared(control('Lecture'), 'opacity')).toBe('0.5');
  });

  it('leaves both at rest while it is not', () => {
    player({ focused: false });

    expect(boxLift('Lecture')).toBe('0');
    expect(declared(control('Lecture'), 'opacity')).toBeNull();
  });

  it('leaves Select to whoever owns the focus, so one press never acts twice', () => {
    const onPress = player({ focused: true });

    fireEvent.click(control('Lecture'));

    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('a control the navigator drives, on Apple TV', () => {
  it('presses on Select and moves on a direction', () => {
    const onFirst = vi.fn();
    const onSecond = vi.fn();
    render(
      <FocusScope>
        <Focusable label="Un" autoFocus onPress={onFirst} />
        <Focusable label="Deux" onPress={onSecond} />
      </FocusScope>,
    );

    send('select');
    send('down');
    send('select');

    expect(onFirst).toHaveBeenCalledTimes(1);
    expect(onSecond).toHaveBeenCalledTimes(1);
  });
});
