import {
  classes,
  type RingToken,
  sharedStyle,
  useFocusVisible,
  useStyleScope,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { useState } from 'react';

/**
 * The kit's focus ring for an element that cannot be a `<Focusable>`. Spread
 * `bind` on the element and give it `className`, which is `rest`'s classes
 * until the keyboard puts focus on it.
 */
export function useFocusRing(rest: object, token: RingToken = 'focus') {
  const scope = useStyleScope();
  useThemeVersion();

  const [focused, setFocused] = useState(false);
  // A press that opens a menu leaves DOM focus on its trigger, so a ring asks `useFocusVisible`.
  const visible = useFocusVisible(focused);
  return {
    className: classes(rest, visible ? sharedStyle(`ring:${token}`, { ring: token }, scope) : null),
    bind: {
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
    },
  };
}
