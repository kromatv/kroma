import { useImperativeHandle, useLayoutEffect, useRef } from 'react';
import type { FocusServices } from '#ui/lib/focus/focus-services';
import { type InputGate, useInputGate } from '#ui/lib/input/input-gate';
import { useKeyPress } from '#ui/lib/keys/key-press.hook';
import type { FocusableProps, FocusRole } from './focusable-types';
import { useEntryFocus } from './use-entry-focus.hook';

type PressProps = Pick<
  FocusableProps,
  'autoFocus' | 'disabled' | 'focusHandle' | 'inert' | 'onLongPress' | 'onPress' | 'tabbable'
>;

// The OK guard lives here, not in the navigator: on native, Select reaches a
// focused control through the platform rather than the navigator, so this is
// the only choke point that can swallow the tail of the press that opened the
// screen.
function answer({ inputHeld, pressGuardActive }: InputGate, act: (() => void) | undefined) {
  if (!inputHeld() && !pressGuardActive()) {
    act?.();
  }
}

/** The presses of a control: `press` for OK and a finger, `longSelect` for OK
 *  held, `pointerPress` for a click, `keys` for the browser's own keys. */
export function useControlPress(
  props: PressProps,
  role: FocusRole,
  mirror: FocusServices['mirror'],
) {
  const { disabled = false, inert = false, onPress, onLongPress } = props;
  const gate = useInputGate();
  const latest = useRef<() => void>(() => {});

  const press = () => answer(gate, disabled ? undefined : onPress);
  const longSelect = onLongPress ? () => answer(gate, onLongPress) : undefined;
  useLayoutEffect(() => {
    latest.current = press;
  });

  const pressable = !disabled && !inert && Boolean(onPress);
  const keys = useKeyPress(pressable, role, latest, mirror, props.tabbable);
  const { entry, isEntry, pointerPress } = useEntryFocus(props.autoFocus, press);
  useImperativeHandle(props.focusHandle, () => ({ focus: () => entry.current?.focus() }), [entry]);

  return { press, longSelect, pointerPress, keys, entry, isEntry };
}
