import { ModuleFailed, ModuleLoading, usePoll, useT } from '@kromatv/module-sdk';
import { EmptyState, Section, Select } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useVpnApi } from './api.hook';
import { BandwidthChart } from './bandwidth-chart.component';
import type { BandwidthDirection } from './bandwidth-points';
import { VpnBandwidthRange, type VpnBandwidthView } from './schemas';
import { SealBanner } from './seal-banner.component';

const POLL_MS = 60000;

const RANGE_LABEL = {
  '12h': 'admin.range12h',
  '24h': 'admin.range24h',
  '7d': 'admin.range7d',
  '30d': 'admin.range30d',
  '90d': 'admin.range90d',
  '1y': 'admin.range1y',
  all: 'admin.rangeAll',
} as const satisfies Record<VpnBandwidthRange, string>;

const DIRECTIONS = ['down', 'up'] as const satisfies readonly BandwidthDirection[];

const DIRECTION_LABEL = {
  down: 'vpnBandwidth.down',
  up: 'vpnBandwidth.up',
} as const satisfies Record<BandwidthDirection, string>;

export function VpnBandwidthSection() {
  const t = useT();
  const [range, setRange] = useState<VpnBandwidthRange>('24h');
  const [direction, setDirection] = useState<BandwidthDirection>('down');
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('vpnBandwidth.title')}</Section.Title>
        <Section.Actions>
          <Picker
            label={t('vpnBandwidth.direction')}
            value={direction}
            options={DIRECTIONS}
            labelFor={(one) => t(DIRECTION_LABEL[one])}
            onChange={setDirection}
          />
          <Picker
            label={t('vpnBandwidth.window')}
            value={range}
            options={VpnBandwidthRange.options}
            labelFor={(one) => t(RANGE_LABEL[one])}
            onChange={setRange}
          />
        </Section.Actions>
      </Section.Header>
      <Traffic range={range} direction={direction} />
    </Section.Root>
  );
}

function Traffic({
  range,
  direction,
}: Readonly<{ range: VpnBandwidthRange; direction: BandwidthDirection }>) {
  const vpn = useVpnApi();
  const { data, loading, failed, reload } = usePoll(
    ['admin', 'vpn', 'bandwidth', range],
    () => vpn.bandwidth(range),
    POLL_MS,
  );
  if (loading) {
    return <ModuleLoading panels={1} />;
  }
  if (failed && !data) {
    return <ModuleFailed retry={reload} />;
  }
  if (!data?.series.sealedDown.length) {
    return <NoTraffic view={data} />;
  }
  return (
    <>
      <SealBanner view={data} />
      <BandwidthChart view={data} direction={direction} />
    </>
  );
}

function NoTraffic({ view }: Readonly<{ view: VpnBandwidthView | null }>) {
  const t = useT();
  return (
    <EmptyState.Root size="sm" icon="chart-line">
      <EmptyState.Title>
        {t(view ? 'vpnBandwidth.empty' : 'vpnBandwidth.noEngine')}
      </EmptyState.Title>
    </EmptyState.Root>
  );
}

function Picker<V extends string>({
  label,
  value,
  options,
  labelFor,
  onChange,
}: Readonly<{
  label: string;
  value: V;
  options: readonly V[];
  labelFor: (value: V) => string;
  onChange: (value: V) => void;
}>) {
  const pick = (next: string) => {
    const picked = options.find((one) => one === next);
    if (picked) {
      onChange(picked);
    }
  };
  return (
    <Select.Root label={label} value={value} onValueChange={pick}>
      <Select.Trigger size="sm" />
      {options.map((one) => (
        <Select.Item key={one} value={one} label={labelFor(one)} />
      ))}
    </Select.Root>
  );
}
