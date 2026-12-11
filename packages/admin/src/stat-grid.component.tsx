import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Grid, StatCard, type StatCardValueProps, Text, useBreakpoint } from '@kromatv/ui/kit';

/** One figure of a `StatGrid`: its label, its value, and what follows the
 *  value in smaller type. */
export interface Stat {
  labelKey: MessageKey;
  value: string | number;
  unit?: string;
  color?: StatCardValueProps['color'];
}

const DESK_MIN = 180;
const DESK_GAP = 16;
const PHONE_MIN = 140;
const PHONE_GAP = 12;

/** A row of figures above a console page, as many to a line as the width
 *  holds: two to a line on a phone, each with its unit under the number. */
export function StatGrid({ stats }: Readonly<{ stats: readonly Stat[] }>) {
  const t = useT();
  const phone = useBreakpoint() === 'base';
  return (
    <Grid min={phone ? PHONE_MIN : DESK_MIN} gap={phone ? PHONE_GAP : DESK_GAP}>
      {stats.map((stat) => (
        <StatCard.Root key={stat.labelKey}>
          <StatCard.Label>{t(stat.labelKey)}</StatCard.Label>
          <StatCard.Value unit={phone ? undefined : stat.unit} color={stat.color ?? 'text'}>
            {stat.value}
          </StatCard.Value>
          {phone && stat.unit ? (
            <Text variant="meta" color="textDim">
              {stat.unit}
            </Text>
          ) : null}
        </StatCard.Root>
      ))}
    </Grid>
  );
}
