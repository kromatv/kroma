import { useFormat, useLocale, useT } from '@kromatv/module-sdk';
import { Box, Chart } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { type BandwidthDirection, bandwidthPoints, bandwidthScale } from './bandwidth-points';
import { MetaLine } from './meta-line.component';
import type { VpnBandwidthView } from './schemas';

const FRAME = { x: 'at', height: 208 } as const;
const SEALED_TOTAL = { down: 'sealedDownBytes', up: 'sealedUpBytes' } as const;

const BANDS = [
  { series: 'sealed', label: 'vpnBandwidth.inTunnel', color: 'success', stack: false },
  { series: 'unsealed', label: 'vpnBandwidth.outsideTunnel', color: 'danger', stack: true },
  { series: 'bypass', label: 'vpnBandwidth.otherClient', color: 'glyphDim', stack: true },
] as const;

export function BandwidthChart({
  view,
  direction,
}: Readonly<{ view: VpnBandwidthView; direction: BandwidthDirection }>) {
  const t = useT();
  const fmt = useFormat();
  const { points, max, ticks } = useBars(view, direction);
  const sealed = fmt.bytes(view.totals[SEALED_TOTAL[direction]]);
  return (
    <Box mt={12} gap={10}>
      <Chart.Root
        {...FRAME}
        data={points}
        max={max}
        format={fmt.bytes}
        label={t('vpnBandwidth.title')}
      >
        <Chart.Grid ticks={ticks} />
        {BANDS.map(({ label, ...band }) => (
          <Chart.Bar key={band.series} {...band} label={t(label)} />
        ))}
        <Chart.Axis edge="left" ticks={ticks} />
        <Chart.Axis edge="bottom" />
        <Chart.Tooltip />
        <Chart.Legend />
      </Chart.Root>
      <MetaLine text={t('vpnBandwidth.throughTunnel', { total: sealed })} />
    </Box>
  );
}

function useBars(view: VpnBandwidthView, direction: BandwidthDirection) {
  const nameAt = useBucketName();
  return useMemo(() => {
    const points = bandwidthPoints(view, direction, nameAt);
    return { points, ...bandwidthScale(points) };
  }, [view, direction, nameAt]);
}

function useBucketName(): (atSec: number) => string {
  const locale = useLocale();
  return useMemo(() => {
    const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
    const day = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' });
    return (atSec: number) => {
      const at = new Date(atSec * 1000);
      return `${day.format(at)} ${clock.format(at)}`;
    };
  }, [locale]);
}
