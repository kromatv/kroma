import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ComponentType } from 'react';
import type { GlassBackdropProps } from '#ui/components/atoms/frost';

const STYLE_OF = { pane: 'regular', bar: 'clear', lens: 'clear' } as const;

function LiquidGlass({ kind, tint, wash, style }: Readonly<GlassBackdropProps>) {
  return (
    <GlassView
      glassEffectStyle={STYLE_OF[kind]}
      colorScheme={tint}
      tintColor={wash}
      style={style}
    />
  );
}

function drawsGlass(): boolean {
  return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
}

/** Liquid Glass for the kit's frosted surfaces, where the device draws it (iOS
 *  26 and later): register it as `glass` in `configureKit`. Undefined anywhere
 *  else, so those surfaces keep the blur there. */
export const expoGlass: ComponentType<GlassBackdropProps> | undefined = drawsGlass()
  ? LiquidGlass
  : undefined;
