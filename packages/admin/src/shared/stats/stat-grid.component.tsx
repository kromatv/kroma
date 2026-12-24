import type { MessageKey } from '@kromatv/i18n';
import { SettingLine, TABULAR } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Grid,
  ListRow,
  StatCard,
  type StatCardValueProps,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
import { statColumns } from '#admin/shared/stats/stat-columns';

/** One figure of a `StatGrid`: its label, its value, and what follows the
 *  value in smaller type. */
export interface Stat {
  labelKey: MessageKey;
  value: string | number;
  unit?: string;
  color?: StatCardValueProps['color'];
}

const GAP = 16;

function Figure({ stat }: Readonly<{ stat: Stat }>) {
  const t = useT();
  return (
    <StatCard.Root grow={1}>
      <StatCard.Label>{t(stat.labelKey)}</StatCard.Label>
      <StatCard.Value unit={stat.unit} color={stat.color ?? 'text'}>
        {stat.value}
      </StatCard.Value>
    </StatCard.Root>
  );
}

function FigureLine({ stat }: Readonly<{ stat: Stat }>) {
  const t = useT();
  return (
    <SettingLine label={t(stat.labelKey)} hint={stat.unit}>
      <Text variant="label" color={stat.color ?? 'text'} style={TABULAR}>
        {stat.value}
      </Text>
    </SettingLine>
  );
}

/** The figures above a console page: in balanced lines of tiles, so none is
 *  left alone on the last one, and on a phone a line each in one group, the
 *  number at its end and what goes with it below. */
export function StatGrid({ stats }: Readonly<{ stats: readonly Stat[] }>) {
  if (useBreakpoint() === 'base') {
    return (
      <ListRow.Group>
        {stats.map((stat) => (
          <FigureLine key={stat.labelKey} stat={stat} />
        ))}
      </ListRow.Group>
    );
  }
  return (
    <Grid columns={statColumns(stats.length)} gap={GAP}>
      {stats.map((stat) => (
        <Figure key={stat.labelKey} stat={stat} />
      ))}
    </Grid>
  );
}
