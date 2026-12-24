import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Grid, StatCard, type StatCardValueProps, Text, useBreakpoint } from '@kromatv/ui/kit';
import { type SizeClass, statColumns } from '#admin/shared/stats/stat-columns';

/** One figure of a `StatGrid`: its label, its value, and what follows the
 *  value in smaller type. */
export interface Stat {
  labelKey: MessageKey;
  value: string | number;
  unit?: string;
  color?: StatCardValueProps['color'];
}

const DESK_GAP = 16;
const PHONE_GAP = 10;
const TIGHT_PAD = 12;

type Fit = 'roomy' | 'phone' | 'tight';

function FigureValue({ stat, fit }: Readonly<{ stat: Stat; fit: Fit }>) {
  const ink = stat.color ?? 'text';
  if (fit === 'tight') {
    return (
      <Text variant="cardTitle" color={ink} lines={2}>
        {stat.value}
      </Text>
    );
  }
  return (
    <StatCard.Value unit={fit === 'roomy' ? stat.unit : undefined} color={ink}>
      {stat.value}
    </StatCard.Value>
  );
}

function Figure({ stat, fit }: Readonly<{ stat: Stat; fit: Fit }>) {
  const t = useT();
  return (
    <StatCard.Root grow={1} p={fit === 'tight' ? TIGHT_PAD : undefined}>
      <StatCard.Label>{t(stat.labelKey)}</StatCard.Label>
      <FigureValue stat={stat} fit={fit} />
      {fit !== 'roomy' && stat.unit ? (
        <Text variant="meta" color="textDim" lines={1}>
          {stat.unit}
        </Text>
      ) : null}
    </StatCard.Root>
  );
}

function fitOf(size: SizeClass, columns: number): Fit {
  if (size === 'regular') {
    return 'roomy';
  }
  return columns > 2 ? 'tight' : 'phone';
}

/** The figures above a console page, in balanced lines so no tile is left
 *  alone on the last one: up to six to a line where there is room, and two or
 *  three on a phone, where three take a tighter tile. */
export function StatGrid({ stats }: Readonly<{ stats: readonly Stat[] }>) {
  const size: SizeClass = useBreakpoint() === 'base' ? 'compact' : 'regular';
  const columns = statColumns(stats.length, size);
  return (
    <Grid columns={columns} gap={size === 'compact' ? PHONE_GAP : DESK_GAP}>
      {stats.map((stat) => (
        <Figure key={stat.labelKey} stat={stat} fit={fitOf(size, columns)} />
      ))}
    </Grid>
  );
}
