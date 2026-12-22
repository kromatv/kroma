import { useT } from '@kromatv/ui';
import { Button, IconButton, Row } from '@kromatv/ui/kit';
import type { MissingActions } from '#web/features/requests/missing/use-missing-actions.hook';

const SELECTION_KEY = {
  search: 'requests.searchSelectedCount',
  follow: 'requests.followSelectedCount',
  request: 'requests.askSelectedCount',
  none: 'requests.applySelectedCount',
  mixed: 'requests.applySelectedCount',
} as const;

/** What to do with the rows picked, drawn once there is one. */
export function SelectionActions({ actions }: Readonly<{ actions: MissingActions }>) {
  const t = useT();
  const { selectedAction, selectedCount: count } = actions;
  if (count === 0) {
    return null;
  }
  return (
    <Row justify="flex-end" mb={16}>
      <Row wrap gap={8}>
        <Button
          variant="outline"
          active
          size="sm"
          icon={selectedAction === 'search' ? 'search' : 'check'}
          onPress={actions.runSelected}
          label={t(SELECTION_KEY[selectedAction], { count })}
        />
        <IconButton
          variant="ghost"
          control="sm"
          icon="x"
          label={t('common.clear')}
          onPress={actions.clearSelection}
        />
      </Row>
    </Row>
  );
}
