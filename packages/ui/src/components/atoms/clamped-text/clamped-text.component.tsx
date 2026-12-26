import { useRef } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text, type TextProps } from '#ui/components/atoms/text';
import { cuts, heightOf, TextGhost } from '#ui/components/atoms/text/text-ghost.component';

interface ClampedTextProps extends Pick<TextProps, 'variant' | 'color' | 'style'> {
  children: string;
  /** Defaults to 3. */
  lines?: number;
  /** Hears whether `lines` cuts the text, once both are measured and each time
   *  one is measured again. */
  onCut: (cut: boolean) => void;
}

interface Heights {
  shown: number;
  whole: number;
}

/**
 * A text held to a few lines that says whether they cut it, for a screen that
 * then offers the whole of it somewhere else.
 *
 * ```tsx
 * <ClampedText lines={3} onCut={setCut}>{synopsis}</ClampedText>
 * ```
 */
function ClampedText({ children, lines = 3, onCut, color, ...text }: Readonly<ClampedTextProps>) {
  const heights = useRef<Heights>({ shown: 0, whole: 0 });
  const measured = (part: Partial<Heights>) => {
    heights.current = { ...heights.current, ...part };
    const { shown, whole } = heights.current;
    if (shown > 0 && whole > 0) {
      onCut(cuts(shown, whole));
    }
  };
  return (
    <Box>
      <Text
        {...text}
        color={color}
        lines={lines}
        onLayout={(event) => measured({ shown: heightOf(event) })}
      >
        {children}
      </Text>
      <TextGhost {...text} onHeight={(whole) => measured({ whole })}>
        {children}
      </TextGhost>
    </Box>
  );
}

export type { ClampedTextProps };
export { ClampedText };
