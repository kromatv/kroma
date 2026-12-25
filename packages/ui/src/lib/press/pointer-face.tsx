import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { MovingView } from '#ui/lib/motion/animated-host';
import { NAVIGATED, POINTERLESS } from './control-platform';

/** A native control's painted face, returned by a component as its own element: a plain animated view on a pointerless television, the `renderTouch` pressable elsewhere, told whether it must stay unfocusable. */
export function pointerFace({
  style,
  render,
  renderTouch,
}: Readonly<{
  style: StyleProp<ViewStyle>[];
  render: (pressed: boolean) => ReactNode;
  renderTouch: (unfocusable: boolean) => ReactNode;
}>): ReactNode {
  if (POINTERLESS) {
    return <MovingView style={style}>{render(false)}</MovingView>;
  }
  return renderTouch(NAVIGATED);
}
