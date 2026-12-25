import { radius as cornerRadius } from '#ui/core/tokens';

import { Box } from '#ui/components/atoms/box';
import { colors, styles } from '#ui/core';
import { CHART_FRAMES } from '#ui/lib/perf/perf';

const BUDGET_MS = 1000 / 60;

const CEILING_MS = BUDGET_MS * 4;
const HEIGHT = 34;

function barColor(ms: number): string {
  if (ms > BUDGET_MS * 2) {
    return colors.danger;
  }
  if (ms > BUDGET_MS) {
    return colors.accent;
  }
  return colors.success;
}

/** The last frames as a bar chart, newest at the right. */
function PerfChart({ frames }: Readonly<{ frames: readonly number[] }>) {
  const shown = frames.slice(-CHART_FRAMES);
  return (
    <Box style={s.chart}>
      <Box style={[s.rule, s.budget]} />
      <Box style={[s.rule, s.budgetTwice]} />
      <Box row style={s.bars}>
        {shown.map((ms, i) => (
          <Box
            // oxlint-disable-next-line react/no-array-index-key -- the position is the identity here
            key={i}
            style={[
              s.bar,
              {
                height: Math.max(1, Math.min(ms / CEILING_MS, 1) * HEIGHT),
                backgroundColor: barColor(ms),
              },
            ]}
          />
        ))}
      </Box>
    </Box>
  );
}

const s = styles({
  budget: { bottom: (BUDGET_MS / CEILING_MS) * HEIGHT },
  budgetTwice: { bottom: ((BUDGET_MS * 2) / CEILING_MS) * HEIGHT },
  chart: { h: HEIGHT, justify: 'flex-end', mt: 6 },
  bars: { h: HEIGHT, align: 'flex-end', gap: 1 },
  bar: { w: 3, radius: cornerRadius.hairline },
  rule: { absolute: true, start: 0, end: 0, h: 1, bg: 'border' },
});

export { PerfChart };
