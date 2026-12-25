import type { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';
import { colors } from '#ui/core/tokens';
import { RAMP } from './ramp';

export interface TopFadeBandProps {
  inset: number;
  active: boolean;
  offset?: number;
  children?: ReactNode;
}

export const FILL: ViewStyle = {
  position: 'absolute',
  top: 0,
  end: 0,
  bottom: 0,
  start: 0,
  pointerEvents: 'none',
};

export const bandStyle = ({ inset, active }: Readonly<TopFadeBandProps>): ViewStyle => ({
  position: 'absolute',
  top: 0,
  start: 0,
  end: 0,
  height: inset + RAMP,
  overflow: 'hidden',
  pointerEvents: 'none',
  opacity: active ? 1 : 0,
});

export const backdropStyle = (height: number, offset: number): ViewStyle => ({
  position: 'absolute',
  top: -offset,
  start: 0,
  end: 0,
  height: height + offset,
  backgroundColor: colors.bg,
});
