import { useT } from '@kromatv/module-sdk';
import { Button, Field, Row, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type RokuView, useSavePassword } from './api.gen';
import { Card } from './card.component';
import { Refusal } from './refusal.component';

function usePasswordForm() {
  const { run, error } = useSavePassword();
  const [password, setPassword] = useState('');
  const [saved, setSaved] = useState(false);
  const save = async () => {
    setSaved(false);
    if (await run({ password })) {
      setPassword('');
      setSaved(true);
    }
  };
  return { password, setPassword, save, saved, error };
}

export function PasswordCard({ view }: Readonly<{ view: RokuView }>) {
  const t = useT();
  const form = usePasswordForm();
  return (
    <Card mt={24}>
      <Text variant="meta" color="textDim" mb={16}>
        {view.serverUrl ? t('roku.serverUrl', { url: view.serverUrl }) : t('roku.noLanAddress')}
      </Text>
      <Field.Root
        label={t('roku.password')}
        value={form.password}
        onValueChange={form.setPassword}
        mb={12}
      >
        <Field.Input
          type="password"
          placeholder={view.hasPassword ? t('roku.passwordKeep') : 'rokudev'}
        />
        <Field.Hint>{t('roku.passwordHint')}</Field.Hint>
      </Field.Root>
      <SavePassword form={form} />
    </Card>
  );
}

function SavePassword({ form }: Readonly<{ form: ReturnType<typeof usePasswordForm> }>) {
  const t = useT();
  return (
    <Row wrap gap={12}>
      <Button
        label={t('roku.save')}
        icon="device-floppy"
        variant="glass"
        size="sm"
        onPress={() => void form.save()}
        disabled={form.password.trim() === ''}
      />
      {form.saved ? (
        <Text variant="meta" color="success">
          {t('roku.saved')}
        </Text>
      ) : null}
      <Refusal reason={form.error} />
    </Row>
  );
}
