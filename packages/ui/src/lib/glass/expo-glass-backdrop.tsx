import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ComponentType } from 'react';
import type { FrostBackdropProps } from '#ui/components/atoms/frost';

function schemeOf(tint: FrostBackdropProps['tint']): 'light' | 'dark' | 'auto' {
  if (tint === 'light') {
    return 'light';
  }
  if (tint === 'dark') {
    return 'dark';
  }
  return 'auto';
}

function LiquidGlass({ tint, style }: Readonly<FrostBackdropProps>) {
  return <GlassView glassEffectStyle="regular" colorScheme={schemeOf(tint)} style={style} />;
}

function drawsGlass(): boolean {
  return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
}

/** Liquid Glass for the kit's floating surfaces, where the device draws it
 *  (iOS 26 and later): register it as `glass` in `configureKit`. Undefined
 *  anywhere else, so those surfaces keep the frost there. */
export const expoGlass: ComponentType<FrostBackdropProps> | undefined = drawsGlass()
  ? LiquidGlass
  : undefined;
