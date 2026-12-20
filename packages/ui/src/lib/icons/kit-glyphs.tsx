import { Path, Svg } from '#ui/lib/host/svg.component';
import { STROKE_PROP } from './stroke-prop';

const AIRPLAY_SCREEN =
  'M7 16h-3a1 1 0 0 1 -1 -1v-10a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-3';
const AIRPLAY_TRIANGLE = 'M12 15l5 6h-10z';

interface DrawnProps {
  size?: number;
  color?: string;
  style?: object;
  className?: string;
  stroke?: number;
  strokeWidth?: number;
}

function IconAirplay({
  size = 24,
  color = 'currentColor',
  style,
  className,
  ...weight
}: Readonly<DrawnProps>) {
  const host = { style, className };
  const paint = {
    fill: 'none',
    stroke: color,
    strokeWidth: weight[STROKE_PROP] ?? 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...host} {...paint}>
      <Path d={AIRPLAY_SCREEN} {...paint} />
      <Path d={AIRPLAY_TRIANGLE} {...paint} />
    </Svg>
  );
}

/** Marks Tabler does not draw, in its outline style and under its export
 *  spelling, so `<Icon name="airplay" />` reads like any other glyph. */
export const KIT_GLYPHS = { IconAirplay };
