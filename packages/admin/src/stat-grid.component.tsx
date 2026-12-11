import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Grid, StatCard, type StatCardValueProps } from '@kromatv/ui/kit';

/** One figure of a `StatGrid`: its label, its value, and what follows the
 *  value in smaller type. */
export interface Stat {
  labelKey: MessageKey;
  value: string | number;
  unit?: string;
  color?: StatCardValueProps['color'];
}

/** A row of figures above a console page, as many to a line as the width
 *  holds, one under the other on a phone. */
export function StatGrid({ stats }: Readonly<{ stats: readonly Stat[] }>) {
  const t = useT();
  return (
    <Grid min={180} gap={16}>
      {stats.map((stat) => (
        <StatCard.Root key={stat.labelKey}>
          <StatCard.Label>{t(stat.labelKey)}</StatCard.Label>
          <StatCard.Value unit={stat.unit} color={stat.color ?? 'text'}>
            {stat.value}
          </StatCard.Value>
        </StatCard.Root>
      ))}
    </Grid>
  );
}
