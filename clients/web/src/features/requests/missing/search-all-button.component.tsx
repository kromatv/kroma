import { useT } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';
import type { SearchAllState } from '#web/features/requests/missing/use-search-all.hook';

interface SearchAllButtonProps {
  state: SearchAllState;
  count: number;
  onPress: () => void;
}

export function SearchAllButton({ state, count, onPress }: Readonly<SearchAllButtonProps>) {
  const t = useT();
  if (state === 'started') {
    return <Button size="sm" icon="check" label={t('requests.searchStarted')} disabled />;
  }
  return (
    <Button
      size="sm"
      icon="search"
      label={t('requests.searchMissingCount', { count })}
      onPress={onPress}
      loading={state === 'busy'}
    />
  );
}
