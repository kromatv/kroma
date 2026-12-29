import { Platform, Pressable, type PressableProps } from 'react-native';

const UNSEEN = {
  tabIndex: -1,
  focusable: false,
  accessible: false,
  'aria-hidden': true,
} as const;

/** What a view under a `PressArea` takes: nothing from a pointer, though a remote still reaches it. */
export const BEHIND_PRESS_AREA = Platform.isTV ? 'auto' : 'none';

/** A press on what another control already offers: no stop of its own, nothing read aloud. */
export function PressArea(
  props: Readonly<Pick<PressableProps, 'onPress' | 'onPointerEnter' | 'style'>>,
) {
  return Platform.isTV ? null : <Pressable {...UNSEEN} {...props} />;
}
