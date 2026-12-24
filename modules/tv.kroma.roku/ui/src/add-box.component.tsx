import { useT } from '@kromatv/module-sdk';
import { Button, Field, Row } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { useAdd } from './api.gen';
import { Card } from './card.component';
import { Refusal } from './refusal.component';

interface AddBoxProps {
  add: ReturnType<typeof useAdd>;
  busy: boolean;
}

export function AddBox({ add, busy }: Readonly<AddBoxProps>) {
  const t = useT();
  const [address, setAddress] = useState('');
  const addByHand = async () => {
    if (await add.run({ ip: address })) {
      setAddress('');
    }
  };
  return (
    <Card mb={12}>
      <Field.Root label={t('roku.address')} value={address} onValueChange={setAddress} mb={12}>
        <Field.Input placeholder={t('roku.addressPlaceholder')} />
        <Field.Hint>{t('roku.addressHint')}</Field.Hint>
      </Field.Root>
      <Row wrap gap={12}>
        <Button
          label={t('roku.add')}
          icon="plus"
          variant="glass"
          size="sm"
          onPress={() => void addByHand()}
          disabled={busy || address.trim() === ''}
        />
        <Refusal reason={add.error ? t('roku.addFailed') : null} />
      </Row>
    </Card>
  );
}
