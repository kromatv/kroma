import { type StyleDecl, svFor } from '#ui/core';
import { typeSpec as textRoles, fontSizes as textSizes } from '#ui/core/tokens';

import type { TextStyle, ViewStyle } from 'react-native';
import { Focusable } from '#ui/components/atoms/focusable';
import { useFrostCoat } from '#ui/components/atoms/frost';
import { Icon, type IconName, type IconProps } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';

import { CONTROL, keyFace } from '#ui/lib/field/field-shell';

/** A keyboard's scale: `sm` is arm's length, `tv` is across a room. */
type KeyboardSize = 'sm' | 'tv';

/** Fixed, not flex: a flex-sized key would be wider in a short row than the digits above it. */
const KEY_SIZES = {
  sm: { width: 44, height: 48, gap: 8, fontSize: textSizes.controlTitle, glyph: 22 },
  tv: { width: 78, height: 74, gap: 12, fontSize: textRoles.heading.size, glyph: 34 },
} as const satisfies Record<KeyboardSize, Readonly<Record<string, number>>>;

function keyMetrics(size: KeyboardSize) {
  return KEY_SIZES[size];
}

/** The width of a ten-key row: what a grid measures itself against. */
function keyRowWidth(size: KeyboardSize): number {
  const { width, gap } = KEY_SIZES[size];
  return width * 10 + gap * 9;
}

const face = svFor<{
  root: StyleDecl;
  glyph: Pick<IconProps, 'color' | 'thickness'>;
  label: StyleDecl;
}>()({
  slots: keyFace,
  variants: {
    size: {
      sm: { root: { radius: CONTROL.sm.radius } },
      tv: { root: { radius: CONTROL.tv.radius } },
    },
  },
});

interface KeyProps {
  label?: string;
  icon?: IconName;
  iconSize?: number;
  /** What the key stands for, handed back to `onPress`. Defaults to `label`,
   *  which is enough for a key whose face is the character it types. */
  value?: string;
  /** Takes the key's `value`, so one handler serves a whole grid rather than a
   *  closure per key: that is what keeps the keys out of a keystroke's render. */
  onPress: (value: string) => void;
  style?: ViewStyle;
  textStyle?: TextStyle;
  /** The grid's scale, which is what the corner is taken from. */
  size: KeyboardSize;
  autoFocus?: boolean;
}

function Key({
  label,
  icon,
  iconSize,
  value,
  onPress,
  style,
  textStyle,
  size,
  autoFocus,
}: Readonly<KeyProps>) {
  const frost = useFrostCoat(face({ size }).root, { on: size !== 'tv' });
  return (
    <Focusable
      onPress={() => onPress(value ?? label ?? '')}
      label={label}
      autoFocus={autoFocus}
      focusScale={1.08}
      sv={face}
      vars={{ size }}
      style={[style, frost.style]}
    >
      {({ slots }) => (
        <>
          {/* Not on a television: each Frost is its own native blur surface there, and a grid of
              them drops rows on every focus move. */}
          {frost.layerFor([slots.root, style])}
          {icon ? (
            <Icon name={icon} size={iconSize ?? 24} {...slots.glyph} />
          ) : (
            <Text style={[slots.label, textStyle]}>{label}</Text>
          )}
        </>
      )}
    </Focusable>
  );
}

export type { KeyboardSize, KeyProps };
export { face as keyVariants, Key, keyMetrics, keyRowWidth };
