import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { type CornerValue, sharedStyle, type StyleScope, useStyleScope, useSv } from '#ui/core';
import { delegateOf, Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { useFrostCoat } from '#ui/components/atoms/frost';
import type { IconName } from '#ui/components/atoms/icon';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { groupedScale, type GroupMember, useGroupMember } from '#ui/lib/parts/group-shape';
import { ButtonContent, Dimmable } from './button-content.component';
import {
  type ButtonSize,
  type ButtonVariant,
  buttonVariants,
  FROSTED,
  UNFILLED,
} from './button-variants';

interface ButtonProps extends Omit<
  FocusableProps,
  'children' | 'style' | 'focusScale' | 'label' | 'ring' | 'busy'
> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Stretch to the width of the parent. */
  block?: boolean;
  /** Corner by token or px, `pill` to round it off; a <ButtonGroup> still shapes a member. */
  radius?: CornerValue;
  /** The active coat, which only the `outline` variant paints. It is paint and
   *  nothing else: a button that toggles something says so with `pressed`,
   *  which is what assistive tech hears. */
  active?: boolean;
  /** Leading glyph. */
  icon?: IconName;
  /** Trailing glyph (a chevron on a settings row, for instance). */
  iconRight?: IconName;
  /** Text label. It is also the accessibility name. Pass `children` instead for
   *  anything richer than a string. */
  label?: string;
  /** Busy: a spinner takes the leading glyph's place and presses are ignored.
   *  The control stays focusable - a submit that dropped out of the navigator
   *  mid-spin would strand the remote on nothing. */
  loading?: boolean;
  /** Anything richer than `label`. Under `asChild` it is instead the one element
   *  the button renders as, whose own children take this place. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Focus scale. Defaults to the design's 1.04 for the primary action, and to
   *  1 inside a <ButtonGroup>, where a member that grows tears the line it
   *  shares with its neighbours. */
  focusScale?: number;
}

function cornerOf(radius: CornerValue | undefined, scope: StyleScope) {
  return radius === undefined ? null : sharedStyle(`button:radius:${radius}`, { radius }, scope);
}

type Look = Pick<ButtonProps, 'variant' | 'size' | 'block' | 'active'>;

function useLook(look: Look, group: GroupMember) {
  const { variant = 'primary', size = group.size, block, active } = look;
  const defaults = useEntryDefaults();
  return { variant, size: size ?? defaults.size, block, active };
}

interface Worn extends Pick<ButtonProps, 'radius' | 'style'> {
  disabled: boolean;
  group: GroupMember;
}

function useCoat(look: ReturnType<typeof useLook>, { radius, style, disabled, group }: Worn) {
  const { variant } = look;
  const { root } = useSv(buttonVariants)(look, { disabled });
  const corner = cornerOf(radius, useStyleScope());
  const asked = [corner, group.style, style];
  const frost = useFrostCoat([root, asked], {
    on: FROSTED.has(variant) || (disabled && !UNFILLED.has(variant)),
  });
  return {
    layerFor: (painted: ViewStyle) => frost.layerFor([painted, asked]),
    box: [asked, frost.style],
  };
}

const pressOf = ({ loading, onPress }: Pick<ButtonProps, 'loading' | 'onPress'>) =>
  loading ? { inert: true, busy: true } : { onPress };

/** The action primitive: a <Focusable>, so it is a mouse button in the browser and
 *  a D-pad target on a TV, with the amber ring and the design's 1.04 press scale
 *  already wired. The design itself lives in button-variants.ts. */
function Button({
  variant,
  size,
  block,
  active,
  radius,
  icon,
  iconRight,
  label,
  loading = false,
  asChild,
  children,
  style,
  disabled = false,
  focusScale,
  onPress,
  onFocus,
  onBlur,
  ...focusProps
}: Readonly<ButtonProps>) {
  const group = useGroupMember(onFocus, onBlur);
  const look = useLook({ variant, size, block, active }, group);
  const coat = useCoat(look, { radius, style, disabled, group });
  const delegate = delegateOf(asChild, children);
  return (
    <Focusable
      {...focusProps}
      {...pressOf({ loading, onPress })}
      asChild={asChild}
      onFocus={group.onFocus}
      onBlur={group.onBlur}
      disabled={disabled}
      focusScale={groupedScale(group, focusScale)}
      label={label}
      sv={buttonVariants}
      vars={look}
      style={coat.box}
    >
      {({ slots }) =>
        delegate.wrap(
          <>
            {coat.layerFor(slots.root)}
            <Dimmable dim={disabled}>
              <ButtonContent {...{ slots, icon, iconRight, label, loading }}>
                {delegate.content}
              </ButtonContent>
            </Dimmable>
          </>,
        )
      }
    </Focusable>
  );
}

export type { ButtonProps, ButtonSize, ButtonVariant };
export { Button, buttonVariants };
