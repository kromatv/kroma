import { KitProvider } from '#ui/configure';
import { type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';

// Android TV reports 960x540 dp at density 2: unscaled, the design renders at double size.

import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { CANVAS } from '#ui/core/tokens';
import { fitStage, type StageFit } from '#ui/lib/layout/fit-stage';

interface TvStageProps {
  children: ReactNode;
}

const canvasOf = ({ scale, width, height }: StageFit, scope: StyleScope) =>
  sharedStyle(
    `tv-stage:canvas:${width}x${height}:${scale}`,
    { width, height, transform: [{ scale }] },
    scope,
  );
function TvStage({ children }: Readonly<TvStageProps>) {
  const scope = useStyleScope();

  const { width, height } = useWindowDimensions();
  // Contain, never cover: a cropped stage loses its overscan-safe margins.
  const fit = fitStage(width, height);

  return (
    <KitProvider config={STAGE_CONFIG}>
      <View style={[s.viewport, s.ground]}>
        <View style={[s.canvas, canvasOf(fit, scope)]}>{children}</View>
      </View>
    </KitProvider>
  );
}

const STAGE_CONFIG = Object.freeze({ designWidth: CANVAS.width });

const s = styles({
  viewport: { flex: true, center: true, overflow: 'hidden' },
  ground: { bg: 'bg' },
  canvas: { bg: 'bg', overflow: 'hidden' },
});

export type { TvStageProps };
export { TvStage };
