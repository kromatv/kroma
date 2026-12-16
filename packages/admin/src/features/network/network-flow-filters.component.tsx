import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, SegmentGroup } from '@kromatv/ui/kit';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import { ConsoleToolbar } from '#admin/shared/console/console-toolbar.component';
import { ChoiceSelect } from '#admin/features/network/network-choice-select.component';
import type { FlowFilters, VerdictFilter } from '#admin/shared/network/network-flows';
import { type PageAction, PageActions } from '#admin/shared/console/page-actions.component';
import { ConsoleSearch } from '#admin/shared/console/table-console';

const VERDICTS: readonly { value: VerdictFilter; labelKey: MessageKey }[] = [
  { value: 'all', labelKey: 'network.verdictAll' },
  { value: 'allowed', labelKey: 'network.verdictAllowed' },
  { value: 'blocked', labelKey: 'network.verdictBlocked' },
];

interface FlowFiltersBarProps {
  filters: FlowFilters;
  onFiltersChange: (next: FlowFilters) => void;
  callers: readonly string[];
  purposes: readonly string[];
  callerName: (caller: string) => string;
  live: boolean;
  onLiveChange: (live: boolean) => void;
}

type NarrowProps = Omit<FlowFiltersBarProps, 'live' | 'onLiveChange'>;

function narrowed(filters: FlowFilters): number {
  return (
    Number(filters.caller !== null) +
    Number(filters.purpose !== null) +
    Number(filters.verdict !== 'all')
  );
}

function VerdictSegments({ filters, onFiltersChange }: Readonly<NarrowProps>) {
  const t = useT();
  return (
    <SegmentGroup.Root<VerdictFilter>
      label={t('network.verdictLabel')}
      value={filters.verdict}
      onValueChange={(verdict) => onFiltersChange({ ...filters, verdict })}
    >
      {VERDICTS.map((verdict) => (
        <SegmentGroup.Item key={verdict.value} value={verdict.value}>
          <SegmentGroup.Label>{t(verdict.labelKey)}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

function FlowNarrowing(props: Readonly<NarrowProps>) {
  const t = useT();
  const { filters, onFiltersChange: change } = props;
  const reset = () => change({ ...filters, caller: null, purpose: null, verdict: 'all' });
  return (
    <ConsoleFilters.Root active={narrowed(filters)} onReset={reset} inlineFrom="lg">
      <ConsoleFilters.Item label={t('network.colCaller')}>
        <ChoiceSelect
          label={t('network.colCaller')}
          anyLabel={t('network.anyCaller')}
          value={filters.caller}
          choices={props.callers}
          nameOf={props.callerName}
          onValueChange={(caller) => change({ ...filters, caller, purpose: null })}
        />
      </ConsoleFilters.Item>
      <ConsoleFilters.Item label={t('network.colPurpose')}>
        <ChoiceSelect
          label={t('network.colPurpose')}
          anyLabel={t('network.anyPurpose')}
          value={filters.purpose}
          choices={props.purposes}
          onValueChange={(purpose) => change({ ...filters, purpose })}
        />
      </ConsoleFilters.Item>
      <ConsoleFilters.Item label={t('network.verdictLabel')}>
        <VerdictSegments {...props} />
      </ConsoleFilters.Item>
    </ConsoleFilters.Root>
  );
}

export function FlowFiltersBar({ live, onLiveChange, ...narrow }: Readonly<FlowFiltersBarProps>) {
  const t = useT();
  const { filters, onFiltersChange } = narrow;
  const pause: PageAction = {
    label: live ? t('network.pause') : t('network.resume'),
    icon: live ? 'player-pause' : 'player-play',
    onPress: () => onLiveChange(!live),
  };
  return (
    <Box mb={16}>
      <ConsoleToolbar
        oneLine
        search={
          <ConsoleSearch
            value={filters.host}
            onChange={(host) => onFiltersChange({ ...filters, host })}
            placeholder={t('network.searchHost')}
          />
        }
        filters={<FlowNarrowing {...narrow} />}
        actions={<PageActions more={[pause]} />}
      />
    </Box>
  );
}
