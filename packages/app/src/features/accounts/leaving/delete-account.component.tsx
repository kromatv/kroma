import { useT } from '@kromatv/ui';
import { ListRow } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  DeleteAccountDialog,
  type DeleteAccountDialogProps,
} from './delete-account-dialog.component';

export type DeleteAccountProps = Pick<DeleteAccountDialogProps, 'onDeleted'>;

/** The row that deletes the account signed in, on a card of its own at the end
 *  of the security settings. It asks first. */
export function DeleteAccount({ onDeleted }: Readonly<DeleteAccountProps>) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <ListRow.Group>
        <ListRow.Root icon="trash" tone="danger" chevron={false} onPress={() => setAsking(true)}>
          <ListRow.Label>{t('account.delete')}</ListRow.Label>
          <ListRow.Hint>{t('account.deleteSub')}</ListRow.Hint>
        </ListRow.Root>
      </ListRow.Group>
      {asking ? (
        <DeleteAccountDialog onDeleted={onDeleted} onClose={() => setAsking(false)} />
      ) : null}
    </>
  );
}
