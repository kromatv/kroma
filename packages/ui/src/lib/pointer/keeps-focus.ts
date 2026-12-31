import type { ViewProps } from 'react-native';

/** For a surface nothing reads aloud: a browser moves the focus to whatever a pointer presses,
 *  hidden from a screen reader or not. */
export const KEEPS_FOCUS: Pick<ViewProps, 'onMouseDown'> = {
  onMouseDown: (event) => event.preventDefault(),
};
