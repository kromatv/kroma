import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ComponentType } from 'react';
import { color, KROMA, KROMA_LIGHT } from '#ui/core';
import type { FrostBackdropProps } from '#ui/components/atoms/frost';

type Scheme = 'light' | 'dark' | 'auto';

const WASH = 'surface1/55';

const WASHES: Readonly<Record<Scheme, string | undefined>> = {
  light: color(WASH, KROMA_LIGHT),
  dark: color(WASH, KROMA),
  auto: undefined,
};

function schemeOf(tint: FrostBackdropProps['tint']): Scheme {
  if (tint === 'light') {
    return 'light';
  }
  if (tint === 'dark') {
    return 'dark';
  }
  return 'auto';
}

function LiquidGlass({ tint, style }: Readonly<FrostBackdropProps>) {
  const scheme = schemeOf(tint);
  return (
    <GlassView
      glassEffectStyle="regular"
      colorScheme={scheme}
      tintColor={WASHES[scheme]}
      style={style}
    />
  );
}

function drawsGlass(): boolean {
  return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
}

/** Liquid Glass for the kit's floating surfaces, where the device draws it
 *  (iOS 26 and later): register it as `glass` in `configureKit`. The glass
 *  wears the same ground wash as the frost capsule, so what scrolls under it
 *  never competes with the controls on top. Undefined anywhere else, so those
 *  surfaces keep the frost there. */
export const expoGlass: ComponentType<FrostBackdropProps> | undefined = drawsGlass()
  ? LiquidGlass
  : undefined;
