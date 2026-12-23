import { memo } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { typeSpec as textRoles, fontSizes as textSizes } from '#ui/core/tokens';
import { COLUMN_GAP } from './stats-layout';
import type { StatGroup } from './stats-rows';

const sDefinition = styles({
  headline: { font: 'ui', fontSize: textRoles.cardTitle.size, fontWeight: '700', color: 'text' },
  pair: { font: 'ui', fontSize: textSizes.caption, fontWeight: '500' },
  topRule: { borderTopWidth: 1, borderTopColor: 'tint/8', pt: 16 },
  // flexBasis is kept under a third of the inner width (724px): at exactly a
  // third, sub-pixel rounding tips the third column onto its own line.
  column: { flexBasis: 200, grow: 1, shrink: 1, minW: 180 },
  blockTitle: {
    font: 'ui',
    fontSize: textSizes.micro,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  label: { font: 'ui', fontSize: textRoles.meta.size, fontWeight: '500' },
  value: {
    font: 'ui',
    fontSize: textRoles.meta.size,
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
  if (!headline && pairs.length === 0) {
    return null;
  }
  return (
    <Box gap={8}>
      {headline ? <Text style={s.headline}>{headline}</Text> : null}
      {pairs.length > 0 ? (
        <Box row wrap gap={14} align="center">
          {pairs.map((pair) => (
            <Text key={pair} style={s.pair} color="textMuted">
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
  return (
    <Box gap={8} style={s.column}>
      <Text style={s.blockTitle} color="text/38">
        {title}
      </Text>
      {rows.map(({ label, value }) => (
        <Box key={label} row between gap={16}>
          <Text style={s.label} color="text/50">
            {label}
          </Text>
          <Text style={s.value} color="text/82">
            {value}
          </Text>
        </Box>
      ))}
    </Box>
  );
}
