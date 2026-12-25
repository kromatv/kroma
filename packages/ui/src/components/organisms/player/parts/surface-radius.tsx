// The radius must reach the surface itself: on Apple TV it is a native view that a rounded parent
// does not clip. The provider renders no element, as the stylesheet sizes the <video> through a
// direct-child selector.

import { createContext, type ReactNode, useContext } from 'react';
import type { Animated } from 'react-native';

export type SurfaceRadius = number | Animated.AnimatedInterpolation<number>;

const SurfaceRadiusContext = createContext<SurfaceRadius>(0);

export function SurfaceRadiusProvider({
  radius,
  children,
}: Readonly<{ radius: SurfaceRadius; children: ReactNode }>) {
  return <SurfaceRadiusContext value={radius}>{children}</SurfaceRadiusContext>;
}

/** The radius the surface should round itself to; 0 when fullscreen. */
export function useSurfaceRadius(): SurfaceRadius {
  return useContext(SurfaceRadiusContext);
}
