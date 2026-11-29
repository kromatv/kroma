import { useT } from '@kromatv/ui';
import { Box, Chip } from '@kromatv/ui/kit';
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

interface SearchScopeSwitchProps {
  scope: SearchScope;
  counts: ScopeCounts | null;
  onScopeChange: (next: SearchScope) => void;
}

/** Narrows a search to the titles the library holds or the ones it could
 * request, each part counting what it would show once `counts` is known. */
export function SearchScopeSwitch({
  scope,
  counts,
  onScopeChange,
}: Readonly<SearchScopeSwitchProps>) {
  const t = useT();
  return (
    <Box row wrap gap={8} role="group" aria-label={t('discover.scope')}>
      {SCOPES.map(({ value, labelKey }) => (
        <Chip
          key={value}
          variant="subtle"
          active={value === scope}
          label={t(labelKey)}
          count={value === 'all' ? undefined : counts?.[value]}
          onPress={() => onScopeChange(value)}
        />
      ))}
    </Box>
  );
}
