import { useT } from '@kromatv/ui';
import { SegmentGroup } from '@kromatv/ui/kit';
import type { SearchScope } from '#web/features/requests/discover-search';

const SCOPES: {
  value: SearchScope;
  labelKey: 'discover.scopeAll' | 'discover.sectionLibrary' | 'discover.sectionDiscover';
}[] = [
  { value: 'all', labelKey: 'discover.scopeAll' },
  { value: 'library', labelKey: 'discover.sectionLibrary' },
  { value: 'discover', labelKey: 'discover.sectionDiscover' },
];

export interface ScopeCounts {
  library: number;
  discover: number;
}

function tallyOf(counts: Readonly<ScopeCounts>): Record<SearchScope, number> {
  return { all: counts.library + counts.discover, ...counts };
}

interface SearchScopeSwitchProps {
  scope: SearchScope;
  counts: ScopeCounts;
  onScopeChange: (next: SearchScope) => void;
}

/** Narrows a search to the titles the library holds or the ones it could
 * request, each segment counting what it would show. */
export function SearchScopeSwitch({
  scope,
  counts,
  onScopeChange,
}: Readonly<SearchScopeSwitchProps>) {
  const t = useT();
  const tally = tallyOf(counts);

  return (
    <SegmentGroup.Root
      size="sm"
      label={t('discover.scope')}
      value={scope}
      onValueChange={onScopeChange}
    >
      {SCOPES.map(({ value, labelKey }) => (
        <SegmentGroup.Item
          key={value}
          value={value}
          label={t('discover.scopeOption', { scope: t(labelKey), count: tally[value] })}
        >
          <SegmentGroup.Label>{t(labelKey)}</SegmentGroup.Label>
          <SegmentGroup.Hint>{tally[value]}</SegmentGroup.Hint>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}
