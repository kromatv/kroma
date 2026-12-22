import { useT } from '@kromatv/ui';
import { Box, Button, Callout, classes, Field, styles, Text, useStyles } from '@kromatv/ui/kit';
import { type SyntheticEvent, useState } from 'react';

const sDefinition = styles({ form: { width: '100%' } });

const COLUMN = 380;

function ResetAsked() {
  const t = useT();
  return (
    <Box w="100%">
      <Callout.Root tone="accent" size="md" icon="circle-check">
        <Callout.Title>{t('auth.forgotSentTitle')}</Callout.Title>
        <Callout.Detail>{t('auth.forgotSentHint')}</Callout.Detail>
      </Callout.Root>
    </Box>
  );
}

interface ResetFieldsProps {
  identifier: string;
  busy: boolean;
  onIdentifier: (value: string) => void;
  onSend: () => void;
}

function ResetFields({ identifier, busy, onIdentifier, onSend }: Readonly<ResetFieldsProps>) {
  const t = useT();
  return (
    <>
      <Text variant="meta" color="textDim" textAlign="center">
        {t('auth.forgotHint')}
      </Text>
      <Field.Root w="100%" size="md" label={t('auth.emailOrUsername')} hideLabel>
        <Field.Input
          icon="user"
          placeholder={t('auth.emailOrUsername')}
          value={identifier}
          onValueChange={onIdentifier}
          autoComplete="username"
          autoFocus
        />
      </Field.Root>
      <input type="submit" hidden />
      <Button
        block
        size="md"
        label={busy ? t('common.loading') : t('auth.forgotSubmit')}
        loading={busy}
        disabled={busy || !identifier.trim()}
        onPress={onSend}
      />
    </>
  );
}

interface ForgotFormProps {
  initialIdentifier: string;
  busy: boolean;
  sent: boolean;
  onBack: () => void;
  onSubmit: (identifier: string) => void;
}

function useResetForm({ initialIdentifier, onSubmit }: ForgotFormProps) {
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const send = () => {
    if (identifier.trim()) {
      onSubmit(identifier.trim());
    }
  };
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    send();
  };
  return { fields: { identifier, onIdentifier: setIdentifier, onSend: send }, submit };
}

/** The "forgot password" road: no self-service reset exists (the owner mints
 * one by hand, code read aloud), so this only notifies the owner. The answer is
 * the same whether or not the identifier names an account. */
export function ForgotForm(props: Readonly<ForgotFormProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { fields, submit } = useResetForm(props);
  return (
    <form onSubmit={submit} className={classes(s.form)}>
      <Box w="100%" maxW={COLUMN} mx="auto" align="center" gap={20}>
        <Text variant="subheading" accessibilityRole="header">
          {t('auth.forgotTitle')}
        </Text>
        {props.sent ? <ResetAsked /> : <ResetFields busy={props.busy} {...fields} />}
        <Button
          variant="ghost"
          size="sm"
          icon="chevron-left"
          label={t('common.back')}
          onPress={props.onBack}
        />
      </Box>
    </form>
  );
}
