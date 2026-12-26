import { activeTheme, groundShade, sharedStyle, type StyleScope, useStyleScope } from '#ui/core';
import { motion } from '#ui/core/tokens';
import { useDirection } from '#ui/lib/language/direction';
import { ease } from '#ui/lib/motion/ease';
import { GlideView } from '#ui/lib/motion/glide-view.component';
import { gradient } from '#ui/lib/style/css';
import { easedStops } from './eased';
import type { RowFade } from './row-fade';

type Side = 'start' | 'end';

interface Cover extends Pick<RowFade, 'reach' | 'ramp'> {
  side: Side;
  towards: 'left' | 'right';
}

function coverStyle({ side, towards, reach, ramp }: Cover, scope: StyleScope) {
  const width = reach + ramp;
  const theme = activeTheme(scope.theme);
  const stops = easedStops(reach, width).map(({ y, left }) => `${groundShade(left, theme)} ${y}px`);
  const css = `linear-gradient(to ${towards}, ${stops.join(', ')})`;
  return sharedStyle(
    `row-cover:${side}:${reach}:${css}`,
    {
      absolute: true,
      top: 0,
      bottom: 0,
      [side]: -reach,
      w: width,
      z: 2,
      pointerEvents: 'none',
      ...gradient(css),
    },
    scope,
  );
}

/** The ground colour over the ends of a row that fade, where a row cannot mask itself. Nothing on the browser targets, which do. */
export function RowCover({ reach, ramp, ...shown }: Readonly<RowFade>) {
  const scope = useStyleScope();
  const [forth, back] =
    useDirection() === 'ltr' ? (['right', 'left'] as const) : (['left', 'right'] as const);
  const cover = (side: Side, towards: Cover['towards']) => (
    <GlideView
      opacity={shown[side] ? 1 : 0}
      ms={motion.duration.fast}
      easing={ease.out}
      style={coverStyle({ side, towards, reach, ramp }, scope)}
    />
  );
  return (
    <>
      {cover('start', forth)}
      {cover('end', back)}
    </>
  );
}
