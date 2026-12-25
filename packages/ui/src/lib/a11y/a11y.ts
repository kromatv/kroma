// What a control says about itself beyond its role. The two targets read it in
// different shapes and neither reads the other's: React Native wants the
// `accessibilityState` and `accessibilityValue` OBJECTS, while
// react-native-web forwards flat `aria-*` props and drops both objects on the
// floor, which is how a checked switch, a selected row and a seek bar's
// position all went out with their role and without their state.

import type { A11yAction, A11yFlags, A11yProps, AdjustableValue } from './a11y-props';
import { WEB } from '../platform';

export type { A11yAction, A11yFlags, A11yProps, AdjustableValue };

/** Spread onto the control that HAS the state, never onto a face inside it. */
export function a11yState({ pressed, invalid, ...state }: A11yFlags): A11yProps {
  if (WEB) {
    return {
      'aria-busy': state.busy,
      'aria-checked': state.checked,
      'aria-disabled': state.disabled,
      'aria-expanded': state.expanded,
      'aria-invalid': invalid,
      // The web keeps the role ARIA has for a toggle button, where native falls
      // back to `selected`.
      'aria-pressed': pressed,
      'aria-selected': state.selected,
    };
  }
  return { accessibilityState: pressed === undefined ? state : { ...state, selected: pressed } };
}

/** Spread onto an `adjustable` control: where its value sits in its range,
 *  optionally how to say that in words, and which way the range runs. */
export function a11yValue({ orientation, ...value }: AdjustableValue): A11yProps {
  if (WEB) {
    return {
      'aria-valuemax': value.max,
      'aria-valuemin': value.min,
      'aria-valuenow': value.now,
      'aria-valuetext': value.text,
      'aria-orientation': orientation,
    };
  }
  return { accessibilityValue: value };
}

/** Spread onto a control that does more than its press: VoiceOver and TalkBack
 *  list these in their menu of actions. A browser has no such menu. */
export function a11yActions(actions: readonly A11yAction[]): A11yProps {
  if (WEB || actions.length === 0) {
    return {};
  }
  return {
    accessibilityActions: actions.map(({ key, label }) => ({ name: key, label })),
    onAccessibilityAction: ({ nativeEvent }) =>
      actions.find(({ key }) => key === nativeEvent.actionName)?.onSelect(),
  };
}

/** A column heading's sort claim; native platforms have none, so it is empty there. */
export function a11ySort(sort: 'none' | 'ascending' | 'descending'): {
  'aria-sort'?: 'none' | 'ascending' | 'descending';
} {
  return WEB ? { 'aria-sort': sort } : {};
}
