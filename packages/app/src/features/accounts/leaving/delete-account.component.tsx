import { useT } from '@kromatv/ui';
import { Box, Button } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  DeleteAccountDialog,
  type DeleteAccountDialogProps,
} from './delete-account-dialog.component';

export type DeleteAccountProps = Pick<DeleteAccountDialogProps, 'onDeleted'>;

/** The button that deletes the account signed in, on a line of its own at the
 *  end of its page. It asks first. */
export function DeleteAccount({ onDeleted }: Readonly<DeleteAccountProps>) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  return (
    <Box align={{ base: 'stretch', md: 'flex-start' }}>
      <Button
        variant="dangerGhost"
        icon="trash"
        label={t('account.delete')}
        onPress={() => setAsking(true)}
      />
      {asking ? (
        <DeleteAccountDialog onDeleted={onDeleted} onClose={() => setAsking(false)} />
      ) : null}
    </Box>
  );
}
