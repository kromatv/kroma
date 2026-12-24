import type { ReactElement } from 'react';
import { Pressable } from 'react-native';
import { UNFOCUSABLE } from '#ui/lib/focus/focus-types';
import type { PressHostProps } from './press-host-types';

/** The pressable a touch control renders: plain, so its style array paints as classes and the dip is a CSS transition. */
export function usePressHost({ unfocusable, ...props }: Readonly<PressHostProps>): ReactElement {
  return <Pressable {...(unfocusable ? UNFOCUSABLE : null)} {...props} />;
}
