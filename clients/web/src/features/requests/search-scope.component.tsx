import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { SegmentGroup, useBreakpoint } from '@kromatv/ui/kit';
import type { SearchScope } from '#web/features/requests/discover-search';

interface ScopeOption {
  value: SearchScope;
  labelKey: 'discover.scopeAll' | 'discover.scopeLibrary' | 'discover.sectionDiscover';
}

const SCOPES: ScopeOption[] = [
  { value: 'all', labelKey: 'discover.scopeAll' },
  { value: 'library', labelKey: 'discover.scopeLibrary' },
  { value: 'discover', labelKey: 'discover.sectionDiscover' },
];

export interface ScopeCounts {
  library: number;
  discover: number;
}

function tallyOf(counts: Readonly<ScopeCounts> | null): Record<SearchScope, number> | null {
  return counts && { all: counts.library + counts.discover, ...counts };
}

function scopeItem(t: Translate, { value, labelKey }: ScopeOption, count: number | undefined) {
  const name = t(labelKey);
  const counted = count !== undefined;
  return (
    <SegmentGroup.Item
      key={value}
      value={value}
      label={counted ? t('discover.scopeOption', { scope: name, count }) : undefined}
    >
      <SegmentGroup.Label>{name}</SegmentGroup.Label>
      {counted ? <SegmentGroup.Hint>{count}</SegmentGroup.Hint> : null}
    </SegmentGroup.Item>
  );
}

interface SearchScopeSwitchProps {
  scope: SearchScope;
  counts: ScopeCounts | null;
  onScopeChange: (next: SearchScope) => void;
}

/** Narrows a search to the titles the library holds or the ones it could
 * request, each segment counting what it would show once `counts` is known. */
export function SearchScopeSwitch({
  scope,
  counts,
  onScopeChange,
}: Readonly<SearchScopeSwitchProps>) {
  const t = useT();
  const tally = tallyOf(counts);
  const phone = useBreakpoint() === 'base';

  return (
    <SegmentGroup.Root
      stretch={!phone}
      size={phone ? 'sm' : 'md'}
      label={t('discover.scope')}
      value={scope}
      onValueChange={onScopeChange}
    >
      {SCOPES.map((option) => scopeItem(t, option, tally?.[option.value]))}
    </SegmentGroup.Root>
  );
}
