import { Box, shade, type StyleScope, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { groundAt } from '#mobile/lib/theme';

export type ArtFadeTone = 'ground' | 'art';

interface Ramp {
  clear: number;
  half: number;
  under: number;
  foot: number;
}

const RAMPS: Record<ArtFadeTone, Ramp> = {
  ground: { clear: 0, half: 0.4, under: 0.82, foot: 1 },
  art: { clear: 0, half: 0.38, under: 0.74, foot: 0.9 },
};

function rampColors(scope: StyleScope, tone: ArtFadeTone) {
  const paint = tone === 'art' ? shade : (alpha: number) => groundAt(scope, alpha);
  const ramp = RAMPS[tone];
  return {
    lead: [paint(ramp.clear), paint(ramp.half), paint(ramp.under)] as const,
    body: [paint(ramp.under), paint(ramp.foot)] as const,
  };
}

export interface ArtFadeProps {
  lead: number;
  tone?: ArtFadeTone;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** What stands on artwork, with the artwork darkening under it: a fade `lead`
 *  points tall above the children, then a near-opaque ground behind them that is
 *  whole at their foot. `ground` fades into the page; `art` into the dark, for
 *  white type on a card whatever the theme. */
export function ArtFade({ lead, tone = 'ground', style, children }: Readonly<ArtFadeProps>) {
  const scope = useStyleScope();
  useThemeVersion();

  const colors = rampColors(scope, tone);

  return (
    <Box pointerEvents="box-none" style={style}>
      <LinearGradient pointerEvents="none" colors={colors.lead} style={{ height: lead }} />
      <Box pointerEvents="box-none">
        <LinearGradient pointerEvents="none" colors={colors.body} style={StyleSheet.absoluteFill} />
        {children}
      </Box>
    </Box>
  );
}
