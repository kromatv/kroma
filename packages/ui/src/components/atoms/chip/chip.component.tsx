import { typeSpec as textRoles } from '#ui/core/tokens';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Icon, type IconName, type IconProps } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { type ColorValue, type StyleDecl, svFor } from '#ui/core';
import { formatCount } from '#ui/lib/language/intl';
import { useLocaleDefault, useTDefault } from '#ui/services/i18n';

const INKED = {
  root: { bg: 'text', borderColor: 'text', ':hover': { bg: 'text/88' } },
  label: { color: 'bg' },
  count: { color: 'bg' },
  icon: { color: 'bg' },
  dot: { bg: 'bg' },
} as const;

/**
 * The whole design, including every state it can be in.
 *
 * A chip carries no focus scale, so the hover wash each variant declares is all
 * a cursor has to go on where there is no focus scope.
 */
const chipVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  dot: StyleDecl;
  count: StyleDecl;
  icon: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: {
      row: true,
      align: 'center',
      gap: 8,
      py: 6,
      px: 14,
      radius: 'pill',
      border: 'border',
      shrink: 0,
    },
    label: { font: 'ui', fontWeight: '600' },
    dot: { w: 7, h: 7, radius: 'circle', shrink: 0 },
    count: { font: 'ui', fontWeight: '600', opacity: 0.6 },
    icon: { color: 'text' },
  },
  variants: {
    variant: {
      solid: {
        root: { bg: 'tint/7', ':hover': { bg: 'tint/13' } },
        label: { color: 'text' },
        count: { color: 'text' },
      },
      subtle: {
        root: { bg: 'tint/8', borderWidth: 0, ':hover': { bg: 'tint/14' } },
        label: { color: 'textMuted' },
        count: { color: 'textMuted' },
        icon: { color: 'textMuted' },
      },
      surface: {
        root: { bg: 'surface2', borderWidth: 0, ':hover': { bg: 'surface3' } },
        label: { color: 'textMuted' },
        count: { color: 'textMuted' },
        icon: { color: 'textMuted' },
      },
      outline: {
        root: { bg: 'transparent', border: 'tint/14', minH: 36, ':hover': { bg: 'tint/8' } },
        label: { text: 'label', color: 'text' },
        count: { color: 'text' },
      },
      scrim: {
        root: { bg: 'bg/60', border: 'tint/16', minH: 36, ':hover': { bg: 'surface3/70' } },
        label: { text: 'label', color: 'text' },
        count: { color: 'text' },
      },
    },
    active: {
      true: {
        root: { bg: 'accent', ':hover': { bg: 'accentHover' } },
        label: { color: 'accentInk' },
        count: { color: 'accentInk' },
        icon: { color: 'accentInk' },
        dot: { bg: 'accentInk' },
      },
    },
    size: {
      sm: {
        label: { fontSize: textRoles.meta.size },
        count: { fontSize: textRoles.meta.size },
        icon: { size: 15 },
      },
      tv: {
        root: { py: 10, px: 22 },
        label: { fontSize: textRoles.metaTv.size },
        count: { fontSize: textRoles.metaTv.size },
        dot: { w: 11, h: 11 },
        icon: { size: 24 },
      },
    },
  },
  compound: [
    { when: { variant: 'outline', active: true }, style: INKED },
    { when: { variant: 'scrim', active: true }, style: INKED },
  ],
  defaults: { variant: 'solid', active: false, size: 'sm' },
});

interface ChipProps extends Omit<FocusableProps, 'children' | 'style' | 'label'> {
  /** The accent fill, and the on state assistive tech hears with it: a chip
   *  that can be pressed claims `pressed` unless the call site states `pressed`
   *  or `selected` itself. A chip that only reports claims nothing. */
  active?: boolean;
  size?: 'sm' | 'tv';
  /** `scrim` brings its own ground, for a chip over a picture. */
  variant?: 'solid' | 'subtle' | 'surface' | 'outline' | 'scrim';
  /** Leading glyph, before the label. */
  icon?: IconName;
  /** A status colour as a dot before the label. An active chip paints it in
   *  ink, so it stays visible on the accent fill. */
  dot?: ColorValue;
  /** A trailing count, in the label's colour at lower emphasis. */
  count?: number;
  label?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

function pressedOf({ pressed, selected, onPress, active }: Readonly<ChipProps>) {
  const toggles = onPress !== undefined && selected === undefined;
  return pressed ?? (toggles ? active : undefined);
}

/** The pill filter or selector: language codes, audio formats, genres, recent
 *  searches. A click target in the browser and a D-pad stop on a TV. */
function Chip({
  active = false,
  size = 'sm',
  variant = 'solid',
  icon,
  dot,
  count,
  label,
  children,
  style,
  pressed,
  selected,
  onPress,
  ...focusProps
}: Readonly<ChipProps>) {
  const language = { locale: useLocaleDefault(), t: useTDefault() };
  const counted = count === undefined ? undefined : formatCount(language, count);
  return (
    <Focusable
      {...focusProps}
      onPress={onPress}
      label={label && counted ? `${label}, ${counted}` : label}
      pressed={pressedOf({ pressed, selected, onPress, active })}
      selected={selected}
      sv={chipVariants}
      vars={{ active, size, variant }}
      style={style}
    >
      {(state) => (
        <>
          {icon ? <Icon name={icon} thickness={2} {...state.slots.icon} /> : null}
          {dot ? <Box bg={active ? undefined : dot} style={state.slots.dot} /> : null}
          {label === undefined ? null : (
            <Text lines={1} style={state.slots.label}>
              {label}
            </Text>
          )}
          {counted === undefined ? null : <Text style={state.slots.count}>{counted}</Text>}
          {children}
        </>
      )}
    </Focusable>
  );
}

export type { ChipProps };
export { Chip, chipVariants };
