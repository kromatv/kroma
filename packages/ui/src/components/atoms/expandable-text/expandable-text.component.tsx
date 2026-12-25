import { useState } from 'react';
import { Pressable } from 'react-native';
import { Text, type TextProps } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { HeightGlide } from '#ui/lib/motion/height-glide.component';
import { GROW_MS, useExpansion } from './use-expansion.hook';

interface ExpandableTextProps extends Pick<TextProps, 'variant' | 'color' | 'style'> {
  children: string;
  /** How many lines the collapsed state shows. */
  lines?: number;
  /** The affordance's text, in the host's language. Drawn alone: a clamped
   *  paragraph already ends in an ellipsis on every platform, and prefixing a
   *  second one reads as two truncations. */
  moreLabel: string;
  /**
   * Grow and shrink between the two heights rather than jumping. On by
   * default: the paragraph moves everything under it, and a jump reads as the
   * page having reloaded. Pass `false` where the surrounding layout animates
   * already, or in a test that would rather not wait.
   */
  animate?: boolean;
}

/** A paragraph clamped to a few lines with a "more" affordance that expands it in
 *  place on a press. A television build renders it clamped: the press is a
 *  pointer's or a thumb's gesture, and a D-pad synopsis wants a screen of its own. */
function ExpandableText({
  children,
  lines = 3,
  moreLabel,
  variant = 'body',
  color = 'textMuted',
  style,
  animate = true,
}: Readonly<ExpandableTextProps>) {
  const [hovered, setHovered] = useState(false);
  const { press, clamped, offered, height, onShown, onFull } = useExpansion({ animate });

  return (
    // A browser draws the button as another element than the plain paragraph, and
    // the hover stays on the element it was first given.
    <Pressable
      key={press.accessibilityRole}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      {...press}
    >
      <HeightGlide height={height} durationMs={GROW_MS}>
        <Text
          variant={variant}
          color={color}
          style={style}
          lines={clamped ? lines : undefined}
          onLayout={onShown}
        >
          {children}
        </Text>
      </HeightGlide>
      {/* The measuring ghost: unclamped, invisible, untouchable. `aria-hidden`
          as well as `accessible={false}`, which react-native-web does not
          implement - without it the paragraph is in the tree twice. */}
      <Text
        accessible={false}
        aria-hidden
        variant={variant}
        style={[style, s.ghost]}
        onLayout={onFull}
      >
        {children}
      </Text>
      {/* The affordance answers the cursor by going amber: it is the one part
          of the paragraph that does anything, and on the web that has to read
          BEFORE the click. The hover callbacks fire on the browser targets
          alone, so the phone and the TV keep the plain label. */}
      {offered ? (
        <Text variant="meta" color={hovered ? 'accent' : 'text'} style={s.more}>
          {moreLabel}
        </Text>
      ) : null}
    </Pressable>
  );
}

const s = styles({
  ghost: { absolute: true, start: 0, end: 0, top: 0, opacity: 0, pointerEvents: 'none' },
  more: { fontWeight: '700', mt: 2 },
});

export type { ExpandableTextProps };
export { ExpandableText };
