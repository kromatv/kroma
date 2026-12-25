import type { PerfFlag, PerfSegmentName } from '@kromatv/client/performance';
import type { MessageKey } from '@kromatv/i18n';
import { TABULAR } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Drawer, Focusable, Grid, ListRow, Row, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { PerfFlags } from '#admin/features/performance/performance-flags.component';
import { shortLabel } from '#admin/features/performance/performance-format';
import { PerfLink } from '#admin/features/performance/performance-link.component';

/** One figure of a drawer's summary, named by a message or by words already
 *  translated. */
export type PerfStat = { value: string } & ({ labelKey: MessageKey } | { label: string });

/** The top of every Performance drawer: what it is, then its name. */
export function PerfDrawerHead({ eyebrow, title }: Readonly<{ eyebrow: string; title: string }>) {
  return (
    <>
      <Row between mb={12}>
        <Text variant="overline" color="textDim">
          {eyebrow}
        </Text>
        <Drawer.Close />
      </Row>
      <Text variant="label" font="mono" selectable>
        {title}
      </Text>
    </>
  );
}

/** A drawer's figures, two to a row. */
export function PerfStats({ stats }: Readonly<{ stats: readonly PerfStat[] }>) {
  const t = useT();
  return (
    <Box mb={20}>
      <Grid columns={2} gap={10}>
        {stats.map((stat) => {
          const label = 'labelKey' in stat ? t(stat.labelKey) : stat.label;
          return (
            <Box key={label} px={14} py={10} radius="lg" bg="surface1" border="tint/7">
              <Text variant="meta" color="textDim">
                {label}
              </Text>
              <Text variant="label" style={TABULAR}>
                {stat.value}
              </Text>
            </Box>
          );
        })}
      </Grid>
    </Box>
  );
}

/** A titled run of lines inside a drawer. */
export function PerfSection({
  titleKey,
  children,
}: Readonly<{ titleKey: MessageKey; children: ReactNode }>) {
  const t = useT();
  return (
    <Box mb={20}>
      <Text variant="overline" color="textDim" mb={8}>
        {t(titleKey)}
      </Text>
      {children}
    </Box>
  );
}

/** A drawer's signals, drawn only when there is one. */
export function PerfFlagSection({ flags }: Readonly<{ flags: readonly PerfFlag[] }>) {
  if (flags.length === 0) {
    return null;
  }
  return (
    <PerfSection titleKey="perf.colFlags">
      <PerfFlags flags={flags} />
    </PerfSection>
  );
}

/** One segment a drawer names, and its figure on the right. */
export interface PerfSegmentFigure {
  segment: PerfSegmentName;
  figure: string;
}

function SegmentLine({ segment, figure }: Readonly<PerfSegmentFigure>) {
  return (
    <PerfLink open={{ segment: segment.key }}>
      <Focusable label={shortLabel(segment.label)}>
        <Row gap={12} px={14} py={10} align="flex-start">
          <Box flex={1} minW={0}>
            <Text variant="meta" font="mono" lines={3}>
              {shortLabel(segment.label)}
            </Text>
            <Text variant="meta" color="textDim" lines={1}>
              {segment.origin ?? segment.kind}
            </Text>
          </Box>
          <Text variant="meta" style={TABULAR}>
            {figure}
          </Text>
        </Row>
      </Focusable>
    </PerfLink>
  );
}

/** A drawer's segments in one group, each a link to its own drawer; drawn only
 *  when there is one. */
export function PerfSegments({
  titleKey,
  lines,
}: Readonly<{ titleKey: MessageKey; lines: readonly PerfSegmentFigure[] }>) {
  if (lines.length === 0) {
    return null;
  }
  return (
    <PerfSection titleKey={titleKey}>
      <ListRow.Group divider={14}>
        {lines.map((line) => (
          <SegmentLine key={line.segment.key} {...line} />
        ))}
      </ListRow.Group>
    </PerfSection>
  );
}
