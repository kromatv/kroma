import { useT } from '@kromatv/ui';
import { Box, Field, Progress, Row, Text } from '@kromatv/ui/kit';
import { passwordStrength } from '#web/features/accounts/account/ui';

interface NewPasswordProps {
  value: string;
  onValueChange: (value: string) => void;
}

/** The field a new password is typed in, with how strong it is under it. */
export function NewPassword({ value, onValueChange }: Readonly<NewPasswordProps>) {
  const t = useT();
  return (
    <Box gap={10}>
      <Field.Root label={t('account.newPassword')}>
        <Field.Input
          type="password"
          icon="key"
          value={value}
          onValueChange={onValueChange}
          autoComplete="new-password"
        />
      </Field.Root>
      <Strength password={value} />
    </Box>
  );
}

function Strength({ password }: Readonly<{ password: string }>) {
  const t = useT();
  const strength = passwordStrength(password);
  return (
    <Row gap={10}>
      <Box flex aria-hidden>
        <Progress
          value={strength.value}
          color={strength.color}
          trackColor="tint/10"
          thickness={5}
          rounded
        />
      </Box>
      {strength.labelKey ? (
        <Text variant="meta" color={strength.color} minW={54} textAlign="end">
          {t(strength.labelKey)}
        </Text>
      ) : null}
    </Row>
  );
}
