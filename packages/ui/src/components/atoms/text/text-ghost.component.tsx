import type { LayoutChangeEvent } from 'react-native';
import { styles } from '#ui/core';
import { Text, type TextProps } from './text.component';

interface TextGhostProps extends Pick<TextProps, 'variant' | 'style'> {
  onHeight: (height: number) => void;
  children: string;
}

/** The whole of a clamped text, laid over it unseen and unheard for its height:
 *  react-native-web never fires `onTextLayout`. */
export function TextGhost({ style, onHeight, ...text }: Readonly<TextGhostProps>) {
  return (
    // `aria-hidden` as well, because react-native-web does not implement `accessible={false}`.
    <Text
      {...text}
      accessible={false}
      aria-hidden
      style={[style, s.ghost]}
      onLayout={(event) => onHeight(heightOf(event))}
    />
  );
}

export const heightOf = (event: LayoutChangeEvent) => event.nativeEvent.layout.height;

/** Whether the lines a text is held to cut it. One pixel of slack for sub-pixel
 *  lines. */
export const cuts = (shown: number, whole: number) => whole > shown + 1;

const s = styles({
  ghost: { absolute: true, start: 0, end: 0, top: 0, opacity: 0, pointerEvents: 'none' },
});
