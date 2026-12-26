import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';
import { View, type ViewProps } from 'react-native';
import { motion } from '#ui/core/tokens';
import { type EasedStop, easedStops } from './eased';
import type { RowClipProps } from './row-fade';
import { useRowSides } from './row-sides.hook';

interface FadedEndsProps extends ViewProps {
  stops: EasedStop[];
  fadesLeft: boolean;
  fadesRight: boolean;
  ms: number;
}

const FadedEnds: ComponentType<FadedEndsProps> | null = requireOptionalNativeModule('FadedEnds')
  ? requireNativeView<FadedEndsProps>('FadedEnds')
  : null;

/** A row in the box that clips it, its ends dissolved by KROMA's own native view: the masked view of the other platforms copies its mask through a bitmap here. */
export function RowMask({ fade, style, children }: Readonly<RowClipProps>) {
  const { left, right } = useRowSides(fade);
  if (!FadedEnds) {
    return <View style={style}>{children}</View>;
  }
  return (
    <FadedEnds
      style={style}
      stops={easedStops(fade.reach, fade.reach + fade.ramp)}
      fadesLeft={left}
      fadesRight={right}
      ms={motion.duration.fast}
    >
      {children}
    </FadedEnds>
  );
}
