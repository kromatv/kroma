import { memo } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { useChromeText } from '#ui/components/organisms/player/hooks/use-chrome-text.hook';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { COLUMN_GAP } from './stats-layout';
import type { StatGroup } from './stats-rows';

const sDefinition = styles({
  headline: { font: 'ui', fontWeight: '700', color: 'text' },
  pair: { font: 'ui', fontWeight: '500' },
  topRule: { borderTopWidth: 1, borderTopColor: 'tint/8', pt: 16 },
  // flexBasis is kept under a third of the inner width (724px): at exactly a
  // third, sub-pixel rounding tips the third column onto its own line.
  column: { flexBasis: 200, grow: 1, shrink: 1, minW: 180 },
  blockTitle: {
    font: 'ui',
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  label: { font: 'ui', fontWeight: '500' },
  value: {
    font: 'ui',
    fontWeight: '500',
    textAlign: 'end',
    fontVariant: ['tabular-nums'],
  },
});

// Compared by content: every array below is freshly allocated on each poll, so a
// default memo would never hit.
const sameContent = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

interface StatsSummaryProps {
  headline?: string;
  pairs: string[];
}

/** What the stream is, in one title and a line of short facts. */
export const StatsSummary = memo(function StatsSummary(props: Readonly<StatsSummaryProps>) {
  const { headline, pairs } = props;
  const s = useStyles(sDefinition);
  const sized = useChromeText();
  const fact = [s.pair, sized('fact')];
  if (!headline && pairs.length === 0) {
    return null;
  }
  return (
    <Box gap={8}>
      {headline ? <Text style={[s.headline, sized('headline')]}>{headline}</Text> : null}
      {pairs.length > 0 ? (
        <Box row wrap gap={14} align="center">
          {pairs.map((pair) => (
            <Text key={pair} style={fact} color="textMuted">
              {pair}
            </Text>
          ))}
        </Box>
      ) : null}
    </Box>
  );
}, sameContent);

/** The titled blocks of rows, in as many columns as the panel has room for. */
export const StatsGroups = memo(function StatsGroups({
  groups,
}: Readonly<{ groups: StatGroup[] }>) {
  const s = useStyles(sDefinition);
  if (groups.length === 0) {
    return null;
  }
  return (
    <Box row wrap gap={COLUMN_GAP} align="flex-start" style={s.topRule}>
      {groups.map((group) => (
        <StatBlock key={group.title} {...group} />
      ))}
    </Box>
  );
}, sameContent);

function StatBlock({ title, rows }: Readonly<StatGroup>) {
  const s = useStyles(sDefinition);
  const sized = useChromeText();
  const figure = sized('figure');
  const labelStyle = [s.label, figure];
  const valueStyle = [s.value, figure];
  return (
    <Box gap={8} style={s.column}>
      <Text style={[s.blockTitle, sized('figureTitle')]} color="text/38">
        {title}
      </Text>
      {rows.map(({ label, value }) => (
        <Box key={label} row between gap={16}>
          <Text style={labelStyle} color="text/50">
            {label}
          </Text>
          <Text style={valueStyle} color="text/82">
            {value}
          </Text>
        </Box>
      ))}
    </Box>
  );
}
