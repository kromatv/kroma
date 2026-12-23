import { color as tokenColor } from '#ui/core/color';
import { Circle, Line, Path, Svg } from '#ui/lib/host/svg.component';
import { type ChartSeries, type ChartTrace, drawChart } from './chart-drawing';

// Tall enough for a trend to have shape, short enough that two charts and
// twenty text rows still clear a 1080p frame.
const PLOT_HEIGHT = 44;
const PAD_Y = 6;
// So the end dot and its ring are never half-drawn at the edge.
const DOT_ROOM = 7;

// The panel's own background, so a dot stays legible over a trace it crosses.
const SURFACE = '#0C0C0E';

interface ChartPlotProps {
  series: readonly ChartSeries[];
  /** Fills the gap between the first two series. */
  band?: boolean;
  /** A level drawn across the plot, under every trace. */
  reference?: number;
  width: number;
}

/** The traces of one chart. SVG rather than canvas or Skia: a native canvas
 * module would cost Tizen and webOS their renderer. */
export function ChartPlot({ series, band, reference, width }: Readonly<ChartPlotProps>) {
  const box = { width: Math.max(1, width - DOT_ROOM), height: PLOT_HEIGHT, padY: PAD_Y };
  const full = box.width + DOT_ROOM;
  const drawn = drawChart(series, box, { band, reference });
  const y = drawn.referenceY;
  const wash = { fill: series[0]?.color, stroke: 'none' };
  return (
    <Svg width={full} height={PLOT_HEIGHT}>
      {y == null ? null : (
        <Line x1={0} y1={y} x2={full} y2={y} stroke={tokenColor('text/18')} strokeWidth={1} />
      )}
      {drawn.band ? <Path {...wash} d={drawn.band} fillOpacity={0.14} /> : null}
      {drawn.area ? <Path {...wash} d={drawn.area} fillOpacity={0.1} /> : null}
      {drawn.traces.map((trace) => (
        <TraceLine key={trace.key} trace={trace} />
      ))}
      {drawn.traces.map((trace) => (
        <TraceDot key={trace.key} trace={trace} />
      ))}
    </Svg>
  );
}

function TraceLine({ trace }: Readonly<{ trace: ChartTrace }>) {
  return (
    <Path
      d={trace.line}
      fill="none"
      stroke={trace.color}
      strokeWidth={2}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  );
}

function TraceDot({ trace: { dot, color } }: Readonly<{ trace: ChartTrace }>) {
  if (!dot) {
    return null;
  }
  return <Circle cx={dot.x} cy={dot.y} r={4} fill={color} stroke={SURFACE} strokeWidth={2} />;
}
