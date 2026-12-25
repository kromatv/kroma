// The vocabulary both halves of the a11y split speak (see a11y.ts): what a
// control can claim about itself, and the two prop shapes those claims take.
// Shared rather than declared twice, so the twins cannot drift.

import type {
  AccessibilityActionEvent,
  AccessibilityActionInfo,
  AccessibilityState,
  AccessibilityValue,
} from 'react-native';

/** What a control claims about itself. `pressed` is a toggle button's on state,
 *  which ARIA spells `aria-pressed` and React Native does not have: its
 *  platforms read `selected`, which VoiceOver and TalkBack both announce for a
 *  control that is switched on. */
export interface A11yFlags extends AccessibilityState {
  pressed?: boolean;
  /** The value was refused. Browser targets only: React Native has no such claim. */
  invalid?: boolean;
}

/** Spread onto the control. Only one platform's half is ever filled in; the
 *  type carries both because a caller compiles against whichever resolves. */
export interface A11yProps {
  accessibilityState?: AccessibilityState;
  accessibilityValue?: AccessibilityValue;
  accessibilityActions?: AccessibilityActionInfo[];
  onAccessibilityAction?: (event: Pick<AccessibilityActionEvent, 'nativeEvent'>) => void;
  'aria-busy'?: boolean;
  /** Browser targets only: React Native has no equivalent claim. */
  'aria-current'?: 'page' | 'step';
  'aria-checked'?: boolean | 'mixed';
  'aria-disabled'?: boolean;
  'aria-expanded'?: boolean;
  'aria-invalid'?: boolean;
  'aria-pressed'?: boolean;
  'aria-selected'?: boolean;
  'aria-valuemax'?: number;
  'aria-valuemin'?: number;
  'aria-valuenow'?: number;
  'aria-valuetext'?: string;
  'aria-orientation'?: 'horizontal' | 'vertical';
}

/** One more thing a control does, beside its press. */
export interface A11yAction {
  key: string;
  label: string;
  onSelect: () => void;
}

/** Where an `adjustable` control sits in its range, and which way the range
 *  runs: React Native reads the first four, only a browser reads `orientation`. */
export interface AdjustableValue extends AccessibilityValue {
  orientation?: 'horizontal' | 'vertical';
}
