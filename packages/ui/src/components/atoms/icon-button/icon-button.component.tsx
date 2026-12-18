import {
  activeTheme,
  type CornerValue,
  radiusValue,
  type StyleDecl,
  svFor,
  useStyleScope,
  useTheme,
  type Variant,
} from '#ui/core';

import { type ReactNode, useMemo } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import { delegateOf, Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { useFrostCoat } from '#ui/components/atoms/frost';
import { Icon, type IconName, type IconProps } from '#ui/components/atoms/icon';

import type { Radius } from '#ui/core/tokens/layout';
import { CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { useGroupMember } from '#ui/lib/parts/group-shape';

/** How the button is filled. */
export type IconButtonVariant = Variant<typeof iconButtonVariants, 'variant'>;

/**
 * The whole design, including every state it can be in.
 *
 * The hover fill is one step short of the press fill throughout, so hover ->
 * press reads as a single escalation; on a page with no focus scope, hover is
 * the only feedback a cursor gets. Because both live in the option they belong
 * to, a variant cannot be given a rest fill and forgotten in the state tables.
 */
const iconButtonVariants = svFor<{ root: StyleDecl; icon: Pick<IconProps, 'color'> }>()({
  slots: {
    root: { center: true, radius: 'pill' },
    icon: { color: 'text' },
  },
  variants: {
    variant: {
      /** Translucent fill with a hairline border: the default over artwork. */
      glass: {
        root: {
          bg: 'tint/12',
          border: 'tint/20',
          _hover: { bg: 'tint/18' },
          _press: { bg: 'tint/22' },
        },
      },
      ghost: {
        root: {
          bg: 'transparent',
          _hover: { bg: 'tint/6' },
          _focus: { bg: 'tint/6' },
          _press: { bg: 'tint/8' },
        },
      },
      primary: {
        root: { bg: 'accent', _hover: { bg: 'accentHover' }, _press: { bg: 'accentHover' } },
        icon: { color: 'accentInk' },
      },
      /** The destructive control (a row's delete): a red-tinted wash that
       *  deepens as it is pressed. */
      danger: {
        root: {
          bg: 'danger/10',
          border: 'danger/25',
          _hover: { bg: 'danger/20' },
          _press: { bg: 'danger/26' },
        },
        icon: { color: 'danger' },
      },
      /** A dark wash instead of a light one: the control that floats OVER
       *  artwork it must not brighten (a back button on a detail hero, the
       *  skip-intro corner of the player). */
      scrim: {
        root: {
          bg: 'bg/55',
          border: 'tint/12',
          _hover: { bg: 'surface3/60' },
          _press: { bg: 'playerRaised/65' },
        },
      },
    },
    /** The pressed state of a toggle: the same recipe as
     *  <Button variant="outline" active>. */
    active: {
      true: {
        root: { bg: 'accentSoft', borderColor: 'accentWash/45', _hover: { bg: 'accentSoftHover' } },
        icon: { color: 'accentText' },
      },
    },
    /** The 10-foot treatment for a bare corner control (a back button) whose
     *  focus has to read from three metres: fills solid accent and flips the
     *  glyph to ink. */
    focusFill: {
      true: {
        root: { _focus: { bg: 'accent', border: 'accent' } },
        icon: { _focus: { color: 'accentInk' } },
      },
    },
  },
  compound: [
    {
      /** A toggle over artwork fills SOLID rather than taking the soft wash the
       *  other surfaces use: a 16% tint reads as nothing against a bright
       *  poster. */
      when: { variant: 'scrim', active: true },
      style: {
        root: { bg: 'accent', borderColor: 'accent', _hover: { bg: 'accentHover' } },
        icon: { color: 'accentInk' },
      },
    },
  ],
  defaults: { variant: 'glass', active: false, focusFill: false },
});

interface IconButtonProps extends Omit<FocusableProps, 'children' | 'focusScale'> {
  /** The glyph. Omit it and pass `children` instead for richer content (a
   *  spinner while loading, a stateful glyph). */
  icon?: IconName;
  /** Diameter in px. Defaults to the control shell's height, so an icon button
   *  beside a <Button> is the same box; pass one only for an outlier. */
  diameter?: number;
  /** Sit on a control row: square at the shell's height, with the shell's
   *  corner rather than the pill, so an icon button beside a field or a
   *  button is the same box. A `diameter`/`radius` still wins, and a
   *  <ButtonGroup> supplies it when the caller does not. */
  control?: ControlSize;
  /** Glyph size. Defaults to 40% of the diameter. */
  glyph?: number;
  variant?: IconButtonVariant;
  /** The accent's soft fill and accent glyph. It is paint and nothing else: a
   *  button that toggles something says so with `pressed`, which is what
   *  assistive tech hears. */
  active?: boolean;
  /** Fill solid accent while focused and flip the glyph to ink. */
  focusFill?: boolean;
  /** Corner override, by token name or in px. The default is the pill; a
   *  workbench tool or a square tile passes its own. */
  radius?: CornerValue;
  /** Focus scale. Defaults to the design's 1.04, and to 1 inside a
   *  <ButtonGroup>, where a member that grows tears the line it shares with
   *  its neighbours. */
  focusScale?: number;
  /** Richer content in place of `icon`. Under `asChild` it is instead the one
   *  element the button renders as, whose own children take this place. */
  children?: ReactNode;
}

/** A round, icon-only control: the theme-song mute, a close button, a player
 *  transport key. The same focus behaviour as <Button>, with no label. */
function IconButton({
  icon,
  diameter,
  control,
  glyph,
  variant = 'glass',
  active = false,
  focusFill = false,
  radius: cornerRadius,
  style,
  states,
  focusScale,
  asChild = false,
  children,
  onFocus,
  onBlur,
  ...focusProps
}: Readonly<IconButtonProps>) {
  const scope = useStyleScope();

  const entryDefaults = useEntryDefaults();
  const delegate = delegateOf(asChild, children);
  const group = useGroupMember(onFocus, onBlur);
  const row = control ?? group.size;
  const shell = CONTROL[row ?? entryDefaults.size];
  const box$ = diameter ?? shell.height;
  const asked = cornerRadius ?? (row ? shell.radius : undefined);
  const corner =
    asked === undefined ? undefined : radiusValue(asked, undefined, activeTheme(scope.theme));
  const glyphSize = glyph ?? Math.round(box$ * 0.4);
  const theme = useTheme();
  const frost = useFrostCoat(metrics(box$, corner ?? theme.radius.pill), {
    on: active || variant === 'glass' || variant === 'scrim' || variant === 'danger',
    floats: FLOATING.has(variant),
  });
  // Memoised, not inlined: <Focusable> keys its own style memo on this value,
  // and a fresh array per render re-runs the box/face split on every frame of
  // every icon button on screen.
  const box = useMemo(
    () => [metrics(box$, corner), frost.style, group.style, style],
    [box$, corner, frost.style, group.style, style],
  );
  return (
    <Focusable
      {...focusProps}
      asChild={asChild}
      onFocus={group.onFocus}
      onBlur={group.onBlur}
      focusScale={focusScale ?? (group.grouped ? 1 : 1.04)}
      states={states}
      sv={iconButtonVariants}
      vars={{ variant, active, focusFill }}
      style={box}
    >
      {(state) =>
        delegate.wrap(
          <>
            {frost.layer}
            {delegate.content ??
              (icon ? <Icon name={icon} size={glyphSize} {...state.slots.icon} /> : null)}
          </>,
        )
      }
    </Focusable>
  );
}

/** One object per (diameter, radius) pair, shared by identity across every icon
 *  button asking for the same box. */
const FLOATING: ReadonlySet<IconButtonVariant> = new Set(['glass', 'scrim']);

const boxes = new Map<string, ViewStyle>();

function metrics(size: number, radius?: Radius): ViewStyle {
  const key = `${size}:${radius ?? ''}`;
  const hit = boxes.get(key);
  if (hit) {
    return hit;
  }
  const made = StyleSheet.create({
    box:
      radius === undefined
        ? { width: size, height: size }
        : { width: size, height: size, borderRadius: radius },
  }).box as ViewStyle;
  boxes.set(key, made);
  return made;
}

export type { IconButtonProps };
export { IconButton, iconButtonVariants };
