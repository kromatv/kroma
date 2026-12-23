import { useMemo } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useFrostCoat } from '#ui/components/atoms/frost';
import { activeTheme, type CornerValue, radiusValue, useStyleScope, useTheme } from '#ui/core';
import type { Radius } from '#ui/core/tokens/layout';
import { CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import type { GroupMember } from '#ui/lib/parts/group-shape';
import type { IconButtonVariant } from './icon-button-variants';

const FLOATING: ReadonlySet<IconButtonVariant> = new Set(['glass', 'scrim']);
const FROSTED: ReadonlySet<IconButtonVariant> = new Set([...FLOATING, 'danger']);

const boxes = new Map<string, ViewStyle>();

// One object per box, shared by every button that asks for the same one.
function boxOf(side: number, radius?: Radius): ViewStyle {
  const key = `${side}:${radius ?? ''}`;
  const known = boxes.get(key);
  if (known) {
    return known;
  }
  const corner = radius === undefined ? null : { borderRadius: radius };
  const { box } = StyleSheet.create({ box: { width: side, height: side, ...corner } });
  boxes.set(key, box);
  return box;
}

interface Asked {
  diameter?: number;
  control?: ControlSize;
  radius?: CornerValue;
}

/** How wide an icon button is, and its corner when it is not the pill. */
export function useShape({ diameter, control, radius }: Asked, { size }: GroupMember) {
  const { theme } = useStyleScope();
  const defaults = useEntryDefaults();
  const row = control ?? size;
  const shell = CONTROL[row ?? defaults.size];
  const corner = radius ?? (row ? shell.radius : undefined);
  return {
    side: diameter ?? shell.height,
    corner: corner === undefined ? undefined : radiusValue(corner, undefined, activeTheme(theme)),
  };
}

interface Look {
  variant: IconButtonVariant;
  active: boolean;
}

/** The frost under an icon button, and its box: one array until something in it
 *  changes, because <Focusable> keys its own styles on it. */
export function useCoat(
  { side, corner }: ReturnType<typeof useShape>,
  { variant, active }: Look,
  [grouped, asked]: readonly [ViewStyle | null, StyleProp<ViewStyle>],
) {
  const { pill } = useTheme().radius;
  const frost = useFrostCoat(boxOf(side, corner ?? pill), {
    on: active || FROSTED.has(variant),
    floats: FLOATING.has(variant),
  });
  const box = useMemo(
    () => [boxOf(side, corner), frost.style, grouped, asked],
    [side, corner, frost.style, grouped, asked],
  );
  return { layer: frost.layer, box };
}
