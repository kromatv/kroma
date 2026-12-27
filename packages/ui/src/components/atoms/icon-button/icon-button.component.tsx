import type { ReactNode } from 'react';
import { delegateOf, Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import type { CornerValue } from '#ui/core';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { groupedScale, useGroupMember } from '#ui/lib/parts/group-shape';
import { ClosesSurfaceAs } from '#ui/lib/surface/way-out';
import { useCoat, useShape } from './icon-button-box.hook';
import { type IconButtonVariant, iconButtonVariants } from './icon-button-variants';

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
 *  transport key. The same focus behaviour as <Button>, with no label. An `x`
 *  named Close is the way out of the <Dialog> or <Drawer> it stands in, which
 *  then draws no close button of its own. */
function IconButton({
  icon,
  diameter,
  control,
  glyph,
  variant = 'glass',
  active = false,
  focusFill = false,
  radius,
  style,
  focusScale,
  asChild,
  children,
  onFocus,
  onBlur,
  ...focusProps
}: Readonly<IconButtonProps>) {
  const delegate = delegateOf(asChild, children);
  const group = useGroupMember(onFocus, onBlur);
  const shape = useShape({ diameter, control, radius }, group);
  const coat = useCoat(shape, { variant, active }, [group.style, style]);
  const size = glyph ?? Math.round(shape.side * 0.4);
  return (
    <Focusable
      {...focusProps}
      asChild={asChild}
      onFocus={group.onFocus}
      onBlur={group.onBlur}
      focusScale={groupedScale(group, focusScale)}
      sv={iconButtonVariants}
      vars={{ variant, active, focusFill }}
      style={coat.box}
    >
      {({ slots }) =>
        delegate.wrap(
          <>
            {coat.layerFor(slots.root)}
            {icon === 'x' ? <ClosesSurfaceAs label={focusProps.label} /> : null}
            {delegate.content ?? (icon ? <Icon name={icon} size={size} {...slots.icon} /> : null)}
          </>,
        )
      }
    </Focusable>
  );
}

export type { IconButtonProps };
export type { IconButtonVariant } from './icon-button-variants';
export { iconButtonVariants } from './icon-button-variants';
export { IconButton };
