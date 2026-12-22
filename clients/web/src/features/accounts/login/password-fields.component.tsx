import { useT } from '@kromatv/ui';
import { Box, Button, Field, Text } from '@kromatv/ui/kit';
import type { useLoginForm } from '#web/features/accounts/login/use-login-form.hook';

type Entry = Readonly<{ form: ReturnType<typeof useLoginForm> }>;

function WhoField({ form }: Entry) {
  const t = useT();
  return (
    <Field.Root w="100%" size="md" label={t('auth.emailOrUsername')} hideLabel>
      <Field.Input
        icon="user"
        placeholder={t('auth.emailOrUsername')}
        value={form.identifier}
        onValueChange={form.setIdentifier}
        autoComplete="username"
        autoFocus={form.focused}
      />
    </Field.Root>
  );
}

function PasswordField({ form, named }: Entry & Readonly<{ named: boolean }>) {
  const t = useT();
  return (
    <Field.Root w="100%" size="md" label={t('auth.password')} hideLabel>
      <Field.Input
        type="password"
        icon="lock"
        placeholder={t('auth.password')}
        value={form.password}
        onValueChange={form.setPassword}
        autoFocus={form.focused && named}
      />
    </Field.Root>
  );
}

interface PasswordActionsProps {
  busy: boolean;
  onForgot?: (identifier: string) => void;
}

function PasswordActions({ form, busy, onForgot }: Entry & Readonly<PasswordActionsProps>) {
  const t = useT();
  return (
    <Box mt={4} gap={6}>
      <Button
        block
        size="md"
        variant={form.leads ? 'primary' : 'glass'}
        label={busy ? t('auth.loggingIn') : t('auth.login')}
        loading={busy}
        disabled={busy || !form.password}
        onPress={form.submit}
      />
      {onForgot ? (
        <Box align="center">
          <Button
            variant="ghost"
            size="sm"
            label={t('auth.forgotPassword')}
            onPress={() => onForgot(form.who)}
            disabled={busy}
          />
        </Box>
      ) : null}
    </Box>
  );
}

/** The password form: who, the password, and its submit. A profile picked
 * before is `named`, and is asked for its password alone. */
export function PasswordFields({
  form,
  named,
  busy,
  onForgot,
}: Entry & Readonly<PasswordActionsProps & { named: boolean }>) {
  const t = useT();
  return (
    <Box w="100%" gap={12}>
      {named ? null : <WhoField form={form} />}
      <PasswordField form={form} named={named} />
      {form.restricted ? (
        <Text variant="meta" color="textMuted" textAlign="center">
          {t('auth.passwordOffHint')}
        </Text>
      ) : null}
      <PasswordActions form={form} busy={busy} onForgot={onForgot} />
    </Box>
  );
}
