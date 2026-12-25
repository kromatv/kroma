import { useT } from '@kromatv/module-sdk';
import { Box, Button, Dialog, Text } from '@kromatv/ui/kit';
import type { IndexerView } from './api.gen';
import type { IndexerActions } from './indexer-actions.hook';

type ActionsProps = Readonly<{
  indexer: IndexerView | null;
  actions: IndexerActions;
  submit: () => void;
  ready: boolean;
}>;

/** The foot of an indexer's form: the last failure, cancel, save once `ready`, and delete
 *  when it edits an indexer. */
export function IndexerFormActions({ indexer, actions, submit, ready }: ActionsProps) {
  const t = useT();
  return (
    <Box gap={12}>
      {actions.error ? (
        <Text variant="meta" color="dangerHover">
          {actions.error}
        </Text>
      ) : null}
      <Dialog.Actions
        onCancel={actions.cancel}
        cancelLabel={t('common.cancel')}
        onConfirm={submit}
        confirmLabel={actions.busy ? t('common.saving') : t('common.save')}
        busy={actions.busy}
        disabled={!ready}
      >
        {indexer ? <DeleteButton indexer={indexer} actions={actions} /> : null}
      </Dialog.Actions>
    </Box>
  );
}

function DeleteButton({
  indexer,
  actions,
}: Readonly<{ indexer: IndexerView; actions: IndexerActions }>) {
  const t = useT();
  return (
    <Button
      variant="dangerGhost"
      size="sm"
      label={t('indexers.delete')}
      onPress={() => void actions.remove(indexer.id)}
      disabled={actions.busy}
    />
  );
}
