import { useT } from '@kromatv/module-sdk';
import { Button, Row, Text } from '@kromatv/ui/kit';
import { useState } from 'react';

interface SaveRowProps {
  isBusy: boolean;
  /** Resolves to nothing when the server refused. */
  onSave: () => Promise<unknown>;
}

export function SaveRow({ isBusy, onSave }: Readonly<SaveRowProps>) {
  const t = useT();
  const [isSaved, setIsSaved] = useState(false);
  const save = async () => {
    setIsSaved(false);
    setIsSaved(Boolean(await onSave()));
  };
  return (
    <Row wrap gap={12} mt={4}>
      <Button
        label={isBusy ? t('admin.aiSaving') : t('common.save')}
        icon="device-floppy"
        variant="primary"
        size="sm"
        onPress={() => void save()}
        disabled={isBusy}
      />
      {isSaved ? (
        <Text variant="meta" color="success">
          {t('admin.remoteSaved')}
        </Text>
      ) : null}
    </Row>
  );
}
